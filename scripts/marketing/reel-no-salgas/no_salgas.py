"""Reel ES «NO SALGAS A CIEGAS» (2026-12-27, guion de Mikel). Sin IA en el montaje.

Mezcla de ~70 % vídeo real (Coverr, licencia libre comercial), ~25 % web real
(costaviva.org capturada con capturar-web.cjs: página pública de un spot) y ~5 %
animaciones (viento, oleaje y corrientes encima del vídeo real).

Escenas (tiempos base; se estiran a la duración real de cada frase de la voz):
  1  0-4    Ola rompiendo junto a un pescador en las rocas. «¿ESTÁS ELIGIENDO MAL EL MOMENTO?»
  2  4-8    Mar real (Nazaré y una rompiente desde dron) con flechas de viento,
            ondas del oleaje y líneas de corriente.
  3  8-12   Un hombre con el móvil en un barco → el móvil con costaviva.org.
  4  12-20  Demostración real: condiciones de hoy (índice, ola, viento, marea,
            agua), mareas y mejor hora, con zooms suaves y destacados.
  5  20-25  Pescador lanzando → pantalla final con el logo, «NO SALGAS A CIEGAS»,
            «Consulta Costaviva antes de salir», COSTAVIVA.ORG.

Voces: las genera Mikel aparte (VOCES_AUDIO=<carpeta con voz1.mp3…voz5.mp3>);
sin ellas, voz de prueba de Piper (VOCES_DIR) solo para ver el ritmo.
Subtítulos: palabra a palabra con Whisper (faster-whisper) si está instalado; si
no, repartidos por igual.
Música: MUSICA_WAV (ACE-Step con musica-reel.yml) o la sintetizada.
Ambiente: olas y viento sintetizados (sin licencias de terceros).

Uso: node grabar-app.mjs APP_DIR   (graba el mapa y la tabla con los datos de ese momento)
     APP=APP_DIR python no_salgas.py SALIDA_DIR
     (clips, voz y música, por defecto los de medios/; STOCK, VOCES_AUDIO, MUSICA_WAV y
     MUSICA_RETRASO los cambian)
     SOLO=1,5,13 → solo esos fotogramas en PNG.
"""
import array
import json
import math
import os
import subprocess
import sys
import wave

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 30
NAVY, OCRE, CREMA = comun.NAVY, comun.OCRE, comun.CREMA
BLANCO = (255, 255, 255)
L = comun.letras()
LOGO = os.path.join(RAIZ, "assets", "iconos", "icono-512.png")
MEDIOS = os.path.join(AQUI, "medios")  # clips de Coverr recortados, voz de Mikel (Speechma) y música de ACE-Step

FRASES = [
    "¿Y si el problema no es dónde pescas… sino cuándo vas?",
    "El mar cambia. El viento cambia. Y las condiciones, también.",
    "Antes de salir, consulta tu zona…",
    "Revisa el estado del mar, descubre qué condiciones te esperan… y prepara mejor cada jornada de pesca con Costaviva.",
    "No salgas a ciegas. Entra en costaviva.org.",
]
# Entrada base de cada frase (s) y hueco mínimo detrás.
ENTRADAS = [0.3, 4.5, 8.5, 12.0, 20.8]
FINAL = 1.6  # tras la última frase

# Clips de Coverr: fichero, segundo de inicio, centro del recorte vertical (0-1), créditos.
CLIPS = {
    # recortes de 9 s guardados en medios/ (el inicio original: 3,6 / 1,0 / 3,0 / 1,5 s)
    "ola": ("coverr-waves-crashing-on-the-rocks-at-sea-160", 0.0, 0.58),
    "nazare": ("coverr-large-waves-crashing-on-the-rocky-shore-8765", 0.0, 0.62),
    "movil": ("coverr-man-texting-on-a-boat-4654", 0.0, 0.62),
    "lanza": ("coverr-a-fisherman-casting-his-hook-into-the-sea-4386", 0.0, 0.56),
}


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], max(1, int(tam)))


def suave(k):
    k = min(1.0, max(0.0, k))
    return k * k * (3 - 2 * k)


# ---------------------------------------------------------------- voz
def voces(sal):
    clips = []
    if os.environ.get("VOCES_AUDIO"):
        d = os.environ["VOCES_AUDIO"]
        for i in range(len(FRASES)):
            orig = next((os.path.join(d, f"voz{i + 1}.{e}") for e in ("mp3", "wav", "m4a")
                         if os.path.exists(os.path.join(d, f"voz{i + 1}.{e}"))), None) or sys.exit(f"Falta voz{i + 1}.mp3")
            ruta = os.path.join(sal, f"voz{i}.wav")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", orig, "-ac", "1", "-ar", "44100", "-af",
                            "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                            "silenceremove=start_periods=1:start_threshold=-45dB,areverse", ruta], check=True)
            clips.append(ruta)
    else:
        voces_dir = os.environ.get("VOCES_DIR") or sys.exit("Falta VOCES_AUDIO (o VOCES_DIR para la voz de prueba).")
        for i, f in enumerate(FRASES):
            ruta = os.path.join(sal, f"voz{i}.wav")
            tmp = ruta + ".22k.wav"
            subprocess.run([sys.executable, "-m", "piper", "-m", os.path.join(voces_dir, "es_ES-davefx-medium.onnx"),
                            "-f", tmp, "--length-scale", "1.0"], input=f.replace("costaviva.org", "costaviva punto org").encode(),
                           check=True, capture_output=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tmp, "-ar", "44100", ruta], check=True)
            clips.append(ruta)
    durs = []
    for r in clips:
        w = wave.open(r)
        durs.append(w.getnframes() / w.getframerate())
    return clips, durs


def plan(durs):
    """Cada frase entra en su tiempo base o, si la anterior se alarga, tras un hueco de 0,4 s."""
    t, tiempos = 0.0, []
    for base, d in zip(ENTRADAS, durs):
        t0 = max(base, t)
        tiempos.append((t0, t0 + d))
        t = t0 + d + 0.4
    return tiempos, tiempos[-1][1] + FINAL


def palabras(clips, tiempos):
    """Momento de cada palabra (Whisper si está; si no, repartidas por igual)."""
    out = []
    try:
        from faster_whisper import WhisperModel
        m = WhisperModel("small", device="cpu", compute_type="int8")
    except Exception:  # noqa: BLE001
        m = None
    for (r, (t0, t1)), frase in zip(zip(clips, tiempos), FRASES):
        ws = frase.split()
        hechas = None
        if m:
            try:
                w = wave.open(r)
                a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
                a16 = np.interp(np.arange(0, len(a), 44100 / 16000), np.arange(len(a)), a).astype(np.float32)
                segs, _ = m.transcribe(a16, language="es", word_timestamps=True)
                tw = [x for s in segs for x in s.words]
                if len(tw) >= len(ws) * 0.6:
                    # las palabras del guion, con los tiempos de Whisper en orden (lo escrito manda)
                    k = len(tw) / len(ws)
                    hechas = [(ws[i], t0 + tw[min(len(tw) - 1, int(i * k))].start) for i in range(len(ws))]
            except Exception:  # noqa: BLE001
                hechas = None
        if not hechas:
            n = len(ws)
            hechas = [(ws[i], t0 + (t1 - t0) * i / n) for i in range(n)]
        out.append(hechas)
    return out


# ---------------------------------------------------------------- vídeo real
class Clip:
    """Lee un clip de Coverr ya recortado en vertical, algo más grande que el reel (para mover la cámara)."""

    def __init__(self, stock, clave, dur):
        f, ini, cx = CLIPS[clave]
        self.ruta = os.path.join(stock, f + ".mp4")
        self.w, self.h = 1188, 2112
        self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(ini), "-t", f"{dur + 0.5:.2f}", "-i", self.ruta,
                                   "-vf", f"crop=w='trunc(ih*9/16/2)*2':h=ih:x='min(iw-ow,max(0,iw*{cx}-ow/2))':y=0,scale={self.w}:{self.h}:flags=lanczos,fps={FPS},eq=contrast=1.06:saturation=1.08",
                                   "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        self.ult = None

    def siguiente(self):
        b = self.p.stdout.read(self.w * self.h * 3)
        if len(b) == self.w * self.h * 3:
            self.ult = Image.frombuffer("RGB", (self.w, self.h), b)
        return self.ult

    def fotograma(self, k, zoom0=1.0, zoom1=1.08, dx=0.0, dy=0.0):
        """k = 0..1 en el plano; acercamiento lento y suave (box con decimales: sin saltos)."""
        im = self.siguiente()
        z = zoom0 + (zoom1 - zoom0) * k
        bw, bh = self.w / z / 1.1, self.h / z / 1.1
        cx = self.w / 2 + dx * self.w * k
        cy = self.h / 2 + dy * self.h * k
        return im.resize((W, H), Image.BICUBIC, box=(cx - bw / 2, cy - bh / 2, cx + bw / 2, cy + bh / 2))


# ---------------------------------------------------------------- web real
class Web:
    def __init__(self, web=None):
        self.marco = self.hacer_marco()
        if web:
            self.im = Image.open(os.path.join(web, "web-spot.png")).convert("RGB")
            self.meta = json.load(open(os.path.join(web, "web-spot.json")))
            self.es = self.meta["escala"]

    def hacer_marco(self):
        """Móvil sencillo y realista (bisel oscuro con brillo)."""
        ancho, alto = 700, 1450
        m = Image.new("RGBA", (ancho + 40, alto + 40), (0, 0, 0, 0))
        d = ImageDraw.Draw(m)
        d.rounded_rectangle([20, 20, ancho + 20, alto + 20], radius=92, fill=(18, 18, 22, 255))
        d.rounded_rectangle([24, 24, ancho + 16, alto + 16], radius=88, outline=(90, 90, 100, 255), width=3)
        sombra = Image.new("RGBA", m.size, (0, 0, 0, 0))
        ImageDraw.Draw(sombra).rounded_rectangle([20, 40, ancho + 20, alto + 40], radius=92, fill=(0, 0, 0, 140))
        sombra = sombra.filter(ImageFilter.GaussianBlur(18))
        sombra.alpha_composite(m)
        return sombra

    def pantalla(self, y_css, ancho_px=652, alto_px=1402):
        """Recorte de la página real a partir de y (px CSS), al tamaño de la pantalla del móvil."""
        es = self.es
        alto_css = 390 * alto_px / ancho_px
        y = max(0, min(self.im.height / es - alto_css, y_css))
        return self.im.resize((ancho_px, alto_px), Image.LANCZOS, box=(0, y * es, 390 * es, (y + alto_css) * es))

    def movil(self, y_css, destaca=None):
        m = self.marco.copy()
        scr = self.pantalla(y_css)
        mask = Image.new("L", scr.size, 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, scr.width - 1, scr.height - 1], radius=70, fill=255)
        m.paste(scr, (44, 44), mask)
        if destaca:  # recuadro ocre sobre un bloque de la página (px CSS)
            top, alto, k = destaca
            f = 652 / 390
            y0, y1 = 44 + (top - y_css) * f, 44 + (top + alto - y_css) * f
            d = ImageDraw.Draw(m, "RGBA")
            a = int(255 * k)
            ya, yb = max(44, y0 - 6), min(1446, y1 + 6)
            if yb - ya > 60 and a > 0:
                d.rounded_rectangle([50, ya, 690, yb], radius=26, outline=OCRE + (a,), width=7)
        ImageDraw.Draw(m).rounded_rectangle([300, 62, 440, 92], radius=15, fill=(10, 10, 12, 255))  # isla
        return m


# ---------------------------------------------------------------- app grabada (grabar-app.mjs)
class Grabacion:
    """Fotogramas del screencast con su hora; da el más cercano a un instante de la grabación."""

    def __init__(self, carpeta):
        j = json.load(open(os.path.join(carpeta, "frames.json")))
        self.dir = carpeta
        t0 = j["frames"][0]["t"]
        self.ts = [f["t"] - t0 for f in j["frames"]]
        self.fs = [f["f"] for f in j["frames"]]
        self.marcas = {m["nombre"]: m["t"] - t0 for m in j["marcas"]}
        self.cache = {}

    def en(self, tr):
        import bisect
        i = max(0, bisect.bisect_right(self.ts, tr) - 1)
        f = self.fs[i]
        if f not in self.cache:
            self.cache = {f: Image.open(os.path.join(self.dir, f)).convert("RGB")}
        return self.cache[f]


def movil_con(marco, pantalla):
    m = marco.copy()
    scr = pantalla.resize((652, 1402), Image.LANCZOS)
    mask = Image.new("L", scr.size, 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, scr.width - 1, scr.height - 1], radius=70, fill=255)
    m.paste(scr, (44, 44), mask)
    ImageDraw.Draw(m).rounded_rectangle([300, 62, 440, 92], radius=15, fill=(10, 10, 12, 255))
    return m


def poner_movil(im, movil, esc, foco_y, cy, entra=1.0):
    """Pega el móvil escalado con el punto foco_y (px del móvil) en la altura cy de la pantalla."""
    mw, mh = int(movil.width * esc), int(movil.height * esc)
    mv = movil.resize((mw, mh), Image.BICUBIC)
    x = (W - mw) // 2
    y0 = int(cy - foco_y * esc + (1 - entra) * 1600)
    capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    capa.paste(mv, (x, y0), mv)
    mascara = Image.new("L", (W, H), 0)
    ImageDraw.Draw(mascara).rectangle([0, 270, W, 1490], fill=255)
    mascara = mascara.filter(ImageFilter.GaussianBlur(14))
    capa.putalpha(Image.fromarray(np.minimum(np.array(capa.getchannel("A")), np.array(mascara))))
    im.paste(capa, (0, 0), capa)


# ---------------------------------------------------------------- gráficos encima
def flechas_viento(im, t, k, alfa=1.0):
    """Ráfagas de viento: trazos con punta que cruzan la pantalla (dirección W→E con algo de diagonal)."""
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    rng = np.random.default_rng(5)
    for i in range(16):
        y0 = 380 + rng.random() * 1100
        vel = 520 + rng.random() * 380
        x = ((t * vel + rng.random() * 1600) % 1700) - 300
        largo = 140 + rng.random() * 120
        y = y0 + 0.12 * x
        a = int(200 * alfa * k * min(1, (x + 300) / 300) * min(1, (1400 - x) / 300))
        if a <= 0:
            continue
        pts = [(x - largo + j * largo / 8, y - 0.12 * largo + j * 0.12 * largo / 8 + 6 * math.sin(j + t * 6)) for j in range(9)]
        d.line(pts, fill=(255, 255, 255, a), width=5, joint="curve")
        hx, hy = pts[-1]
        d.polygon([(hx + 18, hy + 2), (hx - 6, hy - 12), (hx - 2, hy + 14)], fill=(255, 255, 255, a))
    im.paste(capa, (0, 0), capa)


def ondas_oleaje(im, t, k, cx=540, cy=1180):
    """Frentes de ola: arcos concéntricos que avanzan hacia la costa."""
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    for j in range(5):
        r = ((t * 220 + j * 170) % 850) + 60
        a = int(210 * k * (1 - r / 910))
        d.arc([cx - r * 1.6, cy - r * 0.55 - 500, cx + r * 1.6, cy + r * 0.55 - 500], 20, 160, fill=(130, 220, 255, a), width=6)
    im.paste(capa, (0, 0), capa)


def lineas_corriente(im, t, k):
    """Corriente: líneas de puntos que fluyen en curva."""
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    for j in range(4):
        base = 620 + j * 230
        for i in range(26):
            u = ((i / 26) + t * 0.18) % 1
            x = -60 + u * 1200
            y = base + 70 * math.sin(u * 5 + j)
            a = int(230 * k * math.sin(math.pi * u))
            d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=(242, 174, 0, a))
    im.paste(capa, (0, 0), capa)


def chip(im, x, y, texto, k, color=BLANCO):
    if k <= 0:
        return
    f = fuente("negrita", 40)
    d0 = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    w = int(d0.textlength(texto, font=f)) + 60
    capa = Image.new("RGBA", (w, 76), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.rounded_rectangle([0, 0, w - 1, 75], radius=38, fill=(11, 30, 74, int(215 * k)), outline=OCRE + (int(255 * k),), width=3)
    d.text((w / 2, 38), texto, font=f, fill=color + (int(255 * k),), anchor="mm")
    im.paste(capa, (int(x - w / 2), int(y)), capa)


def texto_sombra(im, xy, txt, f, color, alfa=1.0, anchor="mm"):
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(capa)
    d.text((xy[0] + 3, xy[1] + 5), txt, font=f, fill=(0, 0, 0, int(160 * alfa)), anchor=anchor)
    capa = capa.filter(ImageFilter.GaussianBlur(4))
    d = ImageDraw.Draw(capa)
    d.text(xy, txt, font=f, fill=color + (int(255 * alfa),), anchor=anchor)
    im.paste(capa, (0, 0), capa)


def velo_vertical(im, arriba=0.55, abajo=0.55):
    """Oscurece arriba y abajo para que se lean los textos sin tapar la imagen."""
    g = np.zeros((H, 1), np.float32)
    y = np.arange(H) / H
    g[:, 0] = np.maximum(arriba * (1 - y / 0.33), 0) + np.maximum(abajo * ((y - 0.62) / 0.38), 0)
    a = (np.clip(g, 0, 0.8) * 255).astype(np.uint8)
    velo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    velo.putalpha(Image.fromarray(np.repeat(a, W, 1)))
    im.paste(Image.new("RGB", (W, H), (5, 12, 30)), (0, 0), velo)


# ---------------------------------------------------------------- reel
class Reel:
    def __init__(self, stock, web, tiempos, dur, pal):
        self.t, self.dur, self.pal = tiempos, dur, pal
        T = [a for a, _ in tiempos]
        # cortes de escena cosidos a la voz
        self.c2 = T[1] - 0.5          # empieza el mar
        self.c2b = (T[1] + tiempos[1][1]) / 2  # segundo plano del mar
        self.c3 = T[2] - 0.4          # móvil real
        self.c4 = T[2] + (tiempos[2][1] - T[2]) * 0.75 + 0.3  # entra la web
        self.c5 = tiempos[3][1] + 0.4  # vuelta a la costa
        self.cfin = tiempos[4][1] - 0.3  # pantalla final
        self.stock, self.web = stock, Web(web)
        app = os.environ.get("APP") or sys.exit("Falta APP (carpeta de grabar-app.mjs)")
        self.mapa, self.tabla = Grabacion(os.path.join(app, "mapa")), Grabacion(os.path.join(app, "tabla"))
        self.clips = {}
        self.logo = Image.open(LOGO).convert("RGBA").resize((210, 210), Image.LANCZOS)

    def clip(self, clave, t0, t1):
        if clave not in self.clips:
            self.clips[clave] = Clip(self.stock, clave, t1 - t0)
        return self.clips[clave]

    def subtitulos(self, im, t):
        """Grupos de 3 palabras, grandes, centrados bajo el centro."""
        for frase in self.pal:
            if not frase:
                continue
            fin = frase[-1][1] + 0.6
            if not (frase[0][1] - 0.05 <= t <= fin):
                continue
            idx = max(i for i, (_, ti) in enumerate(frase) if ti <= t + 0.05) if t >= frase[0][1] else 0
            g0 = (idx // 3) * 3
            grupo = frase[g0:g0 + 3]
            txt = " ".join(w for w, _ in grupo)
            f = fuente("titulo", 74)
            d = ImageDraw.Draw(im)
            ancho = d.textlength(txt, font=f)
            if ancho > W - 120:
                f = fuente("titulo", int(74 * (W - 120) / ancho))
            y = 1580 if (self.c4 <= t < self.c5 or self.c2 <= t < self.c3) else 1420
            d = ImageDraw.Draw(im, "RGBA")
            aw = d.textlength(txt, font=f)
            d.rounded_rectangle([W / 2 - aw / 2 - 34, y - f.size * 0.75, W / 2 + aw / 2 + 34, y + f.size * 0.62], radius=30,
                                fill=(5, 14, 36, 170))
            texto_sombra(im, (W / 2, y), txt, f, BLANCO)
            # palabra que suena, en ocre (subrayado)
            return

    def fotograma(self, t):
        T = self.t
        if t < self.c2:  # 1 · GANCHO
            k = t / self.c2
            im = self.clip("ola", 0, self.c2).fotograma(k, 1.0, 1.12, 0.0, -0.02)
            velo_vertical(im, 0.6, 0.5)
            e = suave(t / 0.25) if t > 0 else 1
            texto_sombra(im, (W / 2, 330), "¿ESTÁS ELIGIENDO", fuente("titulo", 92), BLANCO, 1)
            texto_sombra(im, (W / 2, 440), "MAL EL MOMENTO?", fuente("titulo", 92), OCRE, 1)
        elif t < self.c3:  # 2 · EL MAR CAMBIA: eliges tu spot y ves su ola, viento y marea
            im = self.escena_mapa(t)
        elif t < self.c5:  # 3 y 4 · MÓVIL Y WEB
            im = self.escena_web(t)
        elif t < self.cfin:  # 5 · LANZAMIENTO
            k = (t - self.c5) / (self.dur - self.c5)
            im = self.clip("lanza", self.c5, self.dur).fotograma(k, 1.0, 1.1, -0.02, 0)
            velo_vertical(im, 0.5, 0.5)
            a = suave((t - T[4][0]) / 0.3)
            if a > 0:
                texto_sombra(im, (W / 2, 380), "NO SALGAS", fuente("titulo", 120), BLANCO, a)
                texto_sombra(im, (W / 2, 515), "A CIEGAS", fuente("titulo", 120), OCRE, a)
        else:
            im = self.final(t)
        if t < self.cfin:
            self.subtitulos(im, t)
        return im

    def fondo_mar(self, clave, t, t0, t1):
        k = (t - t0) / max(0.01, t1 - t0)
        base = self.clip(clave, t0, t1).fotograma(k, 1.0, 1.06)
        base = base.filter(ImageFilter.GaussianBlur(16))
        return Image.blend(base, Image.new("RGB", (W, H), (6, 16, 42)), 0.5)

    def escena_mapa(self, t):
        im = self.fondo_mar("nazare", t, self.c2, self.c3)
        flechas_viento(im, t, 0.55, alfa=0.7)
        g = self.mapa
        toque = g.marcas.get("toque", 0.9) + 0.26
        r0, r1 = 0.2, g.marcas.get("baja", 4.4) - 0.05
        k = (t - self.c2) / (self.c3 - self.c2)
        tr = r0 + (r1 - r0) * k
        movil = movil_con(self.web.marco, g.en(tr))
        abierto = suave((tr - toque - 1.0) / 1.0)        # la ficha ya está abierta: zoom a las baldosas
        esc = 0.82 + 0.42 * abierto
        foco = movil.height / 2 + (790 - movil.height / 2) * abierto  # baldosas de ola, viento, marea y agua
        poner_movil(im, movil, esc, foco, 300 + 0.82 * movil.height / 2, suave((t - self.c2) / 0.45))
        chip(im, W / 2, 210, "ELIGE TU SPOT" if tr < toque + 0.8 else "OLA · VIENTO · MAREA · AGUA",
             suave((t - self.c2 - 0.15) / 0.3))
        return im

    def escena_web(self, t):
        if t < self.c4:  # el hombre del barco mira el móvil
            k = (t - self.c3) / (self.c4 - self.c3)
            im = self.clip("movil", self.c3, self.c4 + 0.6).fotograma(k, 1.0, 1.15, 0.03, 0.02)
            velo_vertical(im, 0.4, 0.45)
            chip(im, W / 2, 300, "ANTES DE SALIR", suave((t - self.c3 - 0.2) / 0.3))
            return im
        cl = self.clip("movil", self.c3, self.c4 + 0.6)
        fondo = cl.ult.resize((W, H)).filter(ImageFilter.GaussianBlur(24)) if cl.ult else Image.new("RGB", (W, H), NAVY)
        im = Image.blend(fondo, Image.new("RGB", (W, H), (6, 16, 42)), 0.55)
        g = self.tabla
        dur = self.c5 - self.c4
        lista = 2.1                               # la lista de sitios y el toque en uno
        tabla0 = g.marcas.get("tabla", 7.6) - 1.0  # la ficha ya cargada, antes de recorrer la tabla
        tabla1 = g.ts[-1]
        dt = t - self.c4
        if dt < lista:
            tr, fase = 0.2 + dt, "lista"
        else:
            tr, fase = tabla0 + (dt - lista) * (tabla1 - tabla0) / (dur - lista), "tabla"
        movil = movil_con(self.web.marco, g.en(tr))
        if fase == "lista":
            esc, foco = 0.82, movil.height / 2
            etiqueta = "TU ZONA"
        else:
            k = suave((dt - lista - 0.6) / 0.8)
            esc = 0.82 + 0.4 * k
            foco = movil.height / 2 + (430 - movil.height / 2) * k  # la tabla de horas
            etiqueta = "TABLA HORA A HORA" if dt - lista < 2.3 else "ÍNDICE DE PESCA · OLA · VIENTO · AGUA"
        poner_movil(im, movil, esc, foco, 300 + 0.82 * movil.height / 2, suave(dt / 0.45))
        chip(im, W / 2, 210, etiqueta, 1.0 if dt > 0.3 else suave(dt / 0.3))
        return im

    def toques(self):
        """Momentos (s del reel) de los toques, para el sonido."""
        g, m = self.mapa, self.tabla
        r0, r1 = 0.2, g.marcas.get("baja", 4.4) - 0.05
        t_mapa = self.c2 + (g.marcas.get("toque", 0.9) + 0.26 - r0) / (r1 - r0) * (self.c3 - self.c2)
        t_tabla = self.c4 + (m.marcas.get("toque", 0.7) + 0.26 - 0.2)
        return [t_mapa, t_tabla]

    def final(self, t):
        a = suave((t - self.cfin) / 0.35)
        cl = self.clips.get("lanza")
        base = cl.ult.resize((W, H)) if cl and cl.ult else Image.new("RGB", (W, H), NAVY)
        im = Image.blend(base.filter(ImageFilter.GaussianBlur(10 * a)), Image.new("RGB", (W, H), NAVY), 0.82 * a)
        p = 1 + 0.03 * math.sin((t - self.cfin) * 5)
        lg = self.logo.resize((int(210 * p), int(210 * p)), Image.LANCZOS)
        lg.putalpha(lg.getchannel("A").point(lambda v: int(v * a)))
        im.paste(lg, (int(W / 2 - lg.width / 2), int(520 - lg.height / 2)), lg)
        texto_sombra(im, (W / 2, 720), "Costaviva", fuente("titulo", 70), BLANCO, a)
        texto_sombra(im, (W / 2, 900), "NO SALGAS A CIEGAS", fuente("titulo", 84), OCRE, a)
        texto_sombra(im, (W / 2, 1010), "Consulta Costaviva antes de salir", fuente("negrita", 46), CREMA, a)
        d = ImageDraw.Draw(im, "RGBA")
        d.rounded_rectangle([230, 1110, W - 230, 1226], radius=58, fill=OCRE + (int(255 * a),))
        d.text((W / 2, 1168), "COSTAVIVA.ORG", font=fuente("titulo", 62 * p), fill=NAVY + (int(255 * a),), anchor="mm")
        return im


# ---------------------------------------------------------------- sonido
def ambiente(dur, cortes, toques=(), barridos=(), sr=44100):
    """Olas y viento costero sintetizados, y un golpe de ola al final del gancho."""
    rng = np.random.default_rng(9)
    n = int(dur * sr)
    t = np.arange(n) / sr

    def filtrar(x, lo, hi):
        f = np.fft.rfft(x)
        fr = np.fft.rfftfreq(len(x), 1 / sr)
        f[(fr < lo) | (fr > hi)] = 0
        return np.fft.irfft(f, len(x))

    olas = filtrar(rng.standard_normal(n), 80, 1800)
    olas *= 0.55 + 0.45 * np.clip(np.sin(2 * np.pi * t / 6.5) ** 3, 0, 1)
    viento = filtrar(rng.standard_normal(n), 300, 4000) * (0.4 + 0.3 * np.sin(2 * np.pi * t / 3.7 + 1) ** 2)
    x = olas / np.max(np.abs(olas)) * 0.5 + viento / np.max(np.abs(viento)) * 0.18
    golpe = filtrar(rng.standard_normal(int(1.4 * sr)), 60, 2500) * np.exp(-3 * np.arange(int(1.4 * sr)) / sr)
    i = int(max(0, cortes[0] - 0.6) * sr)
    x[i:i + len(golpe)] += 0.6 * golpe[: n - i] / np.max(np.abs(golpe))
    # transiciones: un soplo muy suave y corto
    for c in cortes[1:]:
        m = int(0.35 * sr)
        s = filtrar(rng.standard_normal(m), 500, 2500) * np.sin(np.pi * np.arange(m) / m) ** 2
        j = int(max(0, c - 0.2) * sr)
        x[j:j + m] += 0.12 * s[: n - j] / np.max(np.abs(s))
    for tq in toques:  # «tap» suave de interfaz
        m = int(0.07 * sr)
        tt = np.arange(m) / sr
        clic = np.sin(2 * np.pi * 1800 * tt) * np.exp(-tt * 70) + 0.5 * np.sin(2 * np.pi * 900 * tt) * np.exp(-tt * 50)
        j = int(tq * sr)
        x[j:j + m] += 0.22 * clic[: n - j]
    for b0, b1 in barridos:  # deslizar: un roce muy leve
        m = int((b1 - b0) * sr)
        roce = filtrar(rng.standard_normal(m), 2000, 6000) * np.sin(np.pi * np.arange(m) / m) ** 2
        j = int(b0 * sr)
        x[j:j + m] += 0.05 * roce[: n - j] / np.max(np.abs(roce))
    return np.stack([x, x], 1)


def main():
    sal = os.path.abspath(sys.argv[1])
    os.makedirs(sal, exist_ok=True)
    stock = os.environ.get("STOCK") or MEDIOS
    web = os.environ.get("WEB")
    os.environ.setdefault("VOCES_AUDIO", MEDIOS)
    os.environ.setdefault("MUSICA_WAV", os.path.join(MEDIOS, "musica-ace.mp3"))
    os.environ.setdefault("MUSICA_RETRASO", "2.6")
    clips, durs = voces(sal)
    tiempos, dur = plan(durs)
    pal = palabras(clips, tiempos)
    json.dump({"tiempos": tiempos, "dur": dur, "palabras": pal}, open(os.path.join(sal, "plan.json"), "w"), ensure_ascii=False)
    reel = Reel(stock, web, tiempos, dur, pal)
    if os.environ.get("SOLO"):
        objetivos = sorted(map(float, os.environ["SOLO"].split(",")))
        for i in range(int(dur * FPS)):
            t = i / FPS
            im = reel.fotograma(t)
            if any(abs(t - o) < 0.5 / FPS for o in objetivos):
                im.save(os.path.join(sal, f"f{t:05.2f}.png"))
            if t > objetivos[-1]:
                break
        print(json.dumps({"dur": dur, "tiempos": tiempos}))
        return
    # audio: voz + música (se aparta cuando hay voz) + ambiente
    vz = os.path.join(sal, "voz.wav")
    out = np.zeros(int(dur * 44100))
    for r, (t0, _) in zip(clips, tiempos):
        w = wave.open(r)
        a = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768
        if w.getnchannels() == 2:
            a = a.reshape(-1, 2).mean(1)
        i0 = int(t0 * 44100)
        out[i0:i0 + len(a)] += a[: len(out) - i0]
    w = wave.open(vz, "wb")
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(44100)
    w.writeframes((np.clip(out, -1, 1) * 32767).astype("<i2").tobytes())
    w.close()
    mus = os.path.join(sal, "musica.wav")
    if os.environ.get("MUSICA_WAV"):
        # MUSICA_RETRASO (s): la pista entra más tarde para que su subida caiga en «No salgas a ciegas».
        r = int(float(os.environ.get("MUSICA_RETRASO", "0")) * 1000)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.environ["MUSICA_WAV"], "-af",
                        f"adelay={r}|{r},apad,atrim=0:{dur:.2f},afade=t=out:st={dur - 0.5:.2f}:d=0.5", mus], check=True)
    else:
        musica.guardar(mus, dur, 8, "pesca")
    amb = os.path.join(sal, "ambiente.wav")
    barr = [(reel.c4 + 2.1 + 1.2, reel.c5 - 0.3)]
    x = (np.clip(ambiente(dur, [reel.c2, reel.c3, reel.c4, reel.c5, reel.cfin], reel.toques(), barr), -1, 1) * 32767).astype("<i2")
    w = wave.open(amb, "wb")
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(44100)
    w.writeframes(x.tobytes())
    w.close()
    audio = os.path.join(sal, "audio.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", vz, "-i", mus, "-i", amb, "-filter_complex",
                    "[0:a]pan=stereo|c0=c0|c1=c0,highpass=f=80,acompressor=threshold=-20dB:ratio=3,volume=1.8,asplit[v][vs];"
                    "[1:a]aresample=44100,volume=0.8[m];[m][vs]sidechaincompress=threshold=0.03:ratio=5:attack=20:release=400[md];"
                    "[2:a]volume=0.45[a];[v][md][a]amix=inputs=3:duration=longest:normalize=0,loudnorm=I=-15:TP=-1.5[o]",
                    "-map", "[o]", audio], check=True)
    mp4 = os.path.join(sal, "no-salgas-a-ciegas.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS),
                          "-i", "-", "-i", audio, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "19", "-preset", "medium",
                          "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(dur * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).convert("RGB").tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=1,scale=216:384,tile=7x4", "-frames:v", "1",
                    "-q:v", "3", os.path.join(sal, "no-salgas-a-ciegas-hoja.jpg")], check=True)
    print(json.dumps({"mp4": mp4, "dur": dur, "tiempos": tiempos}))


if __name__ == "__main__":
    main()
