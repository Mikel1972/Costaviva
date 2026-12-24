"""Reel ES «Con agua turbia, ¿qué especies entran?» (2026-12-24, @costavivaapp). Sin IA.

Evergreen de «dónde/cómo buscar»: lo que hace NUESTRO índice de pesca con la
turbidez del agua, especie por especie, desde costa. 15 s. Sin fechas ni días.

- 0-4,6 s, ALGO TURBIA (la respuesta, ya en el fotograma 0): suben lubina y
  sargo; bajan sepia y calamar; jurel y caballa, igual.
- 4,6-8,4 s, AGUA CLARA: suben los que cazan a vista (jurel, caballa, sepia
  y calamar); la lubina baja; el sargo, igual.
- 8,4-12,2 s, MUY TURBIA: bajan todas.
Un medidor de turbidez con su marcador se desliza entre los tres estados y las
fichas de las seis especies cambian de flecha; cada ficha que cambia entra
grande (1,6x) y se encoge con un rebote suave en 0,4 s (Mikel, 24/12). Detrás,
todo el rato, un banco de lubinas nadando (algo se mueve en cada fotograma).

Datos: SOLO `reglas.turbidez.preferencia` de las fichas de assets/datos/
especies.json (las seis especies de España que la tienen; el resto no puntúa
la turbidez: `reglas_por_defecto.turbidez.peso_lo` = 0). Flecha = signo de la
preferencia (> 0 sube, 0 igual, < 0 baja). Son heurísticas expertas
(«caza a vista», «agua algo tomada la ayuda a cazar sin ser vista»). Desde
costa: en embarcación la turbidez no cuenta (`reglas_por_modalidad`). La
turbidez la calcula la app con las cámaras de cada spot frente a su propio
histórico (`reglas_por_defecto.turbidez.criterio`). Lo comprueba
test/reel-agua-turbia.test.js.
Vídeo: «Zeebaars in grote scholen bij elkaar», Peter van Rodijnen / Stichting
Natuurbeelden, CC BY-SA 3.0 NL, Wikimedia Commons (otro plano del mismo vídeo
que el reel de la lubina; clips/especies/commons-lubina-zeelandbrug-banco.licencia.json).
Música: pista propia de ACE-Step (musica-ace/ace.py) o, si no puede, la sintetizada «pesca».

Uso: python agua_turbia.py SALIDA_DIR → SALIDA_DIR/agua-turbia.mp4 y agua-turbia-hoja.jpg (2 fps).
SOLO=0,5,9 → solo esos fotogramas en PNG.
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 25  # 25: la del vídeo original (velocidad real, ningún fotograma repetido)
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
VERDE = (88, 204, 120)
GRIS = (170, 178, 196)
CORAL = (240, 112, 92)
L = comun.letras()

CLIP = os.path.join(RAIZ, "scripts", "marketing", "clips", "especies", "commons-lubina-zeelandbrug-banco.mp4")
CREDITO_VIDEO = "Vídeo: Peter van Rodijnen / Stichting Natuurbeelden, CC BY-SA 3.0 NL, Wikimedia Commons"
PIE = "Índice de pesca desde costa (heurística) · Turbidez: cámaras de cada spot"

# Estados y tiempos (s).
ESTADOS = [
    # (desde, clave de especies.json, rótulo, frase, posición en el medidor 0-1)
    (0.0, "turbia", "ALGO TURBIA", "Suben lubina y sargo; bajan sepia y calamar", 0.5),
    (4.6, "no turbia", "AGUA CLARA", "Suben los que cazan a vista; la lubina baja", 0.08),
    (8.4, "muy turbia", "MUY TURBIA", "Bajan todas", 0.92),
]
COMPARTIR = (2.0, 5.0)
T_PREGUNTA = 11.0
T_CIERRE = 13.0
DUR = 15.0
PORTADA_S = 1.0

# Signo de reglas.turbidez.preferencia de cada ficha (lo comprueba el test).
ESPECIES = ["lubina", "sargo", "jurel", "caballa", "sepia", "calamar"]
NOMBRES = {"lubina": "Lubina", "sargo": "Sargo", "jurel": "Jurel", "caballa": "Caballa", "sepia": "Sepia", "calamar": "Calamar"}
FLECHAS = {
    "turbia": {"lubina": 1, "sargo": 1, "jurel": 0, "caballa": 0, "sepia": -1, "calamar": -1},
    "no turbia": {"lubina": -1, "sargo": 0, "jurel": 1, "caballa": 1, "sepia": 1, "calamar": 1},
    "muy turbia": {"lubina": -1, "sargo": -1, "jurel": -1, "caballa": -1, "sepia": -1, "calamar": -1},
}


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], max(1, int(tam)))


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def entrada(t, t0, dur=0.4, grande=1.6):
    """Escala de un cartel al entrar: grande (1,6x) y se encoge con un rebote suave (Mikel, 24/12)."""
    p = (t - t0) / dur
    if p >= 1 or p < 0:
        return 1.0
    return 1 + (grande - 1) * math.exp(-4.5 * p) * math.cos(2.5 * math.pi * p)


def centrado(d, y, texto, f, color, ancho=W - 100, inter=1.1):
    lineas, linea = [], ""
    for p in texto.split(" "):
        prueba = (linea + " " + p).strip()
        if d.textlength(prueba, font=f) <= ancho:
            linea = prueba
        else:
            lineas.append(linea)
            linea = p
    lineas.append(linea)
    a = f.size * inter
    for i, ln in enumerate(lineas):
        d.text((W / 2, y + i * a), ln, font=f, fill=color, anchor="mt")
    return y + len(lineas) * a


def estado(t):
    i = max(k for k, e in enumerate(ESTADOS) if t >= e[0])
    return i, ESTADOS[i]


def pastilla(im, y, texto, alfa=1.0):
    """Pastilla navy, solo texto, abajo en la banda navy: no tapa el vídeo ni las fichas."""
    if alfa <= 0:
        return
    f = fuente("negrita", 44)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ancho, alto = int(m.textlength(texto, font=f) + 80), 84
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=42, fill=NAVY + (242,), outline=OCRE + (255,), width=4)
    d.text((ancho / 2, alto / 2), texto, font=f, fill=CREMA, anchor="mm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    im.paste(capa, (int((W - capa.width) / 2), int(y)), capa)


def flecha(d, cx, cy, signo, color, tam=34):
    if signo > 0:
        d.polygon([(cx, cy - tam), (cx - tam * 0.8, cy + tam * 0.1), (cx + tam * 0.8, cy + tam * 0.1)], fill=color)
        d.rectangle([cx - tam * 0.3, cy, cx + tam * 0.3, cy + tam * 0.9], fill=color)
    elif signo < 0:
        d.polygon([(cx, cy + tam), (cx - tam * 0.8, cy - tam * 0.1), (cx + tam * 0.8, cy - tam * 0.1)], fill=color)
        d.rectangle([cx - tam * 0.3, cy - tam * 0.9, cx + tam * 0.3, cy], fill=color)
    else:
        d.rectangle([cx - tam * 0.8, cy - tam * 0.42, cx + tam * 0.8, cy - tam * 0.12], fill=color)
        d.rectangle([cx - tam * 0.8, cy + tam * 0.12, cx + tam * 0.8, cy + tam * 0.42], fill=color)


class Reel:
    def __init__(self):
        crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", CLIP, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                               check=True, capture_output=True).stdout
        n = W * 590 * 3
        self.clip = [crudo[k:k + n] for k in range(0, len(crudo) - n + 1, n)]
        if len(self.clip) < int(DUR * FPS):
            raise SystemExit(f"clip corto: {len(self.clip)} fotogramas, hacen falta {int(DUR * FPS)}")

    def video(self, im, t, y0=470, alto=590):
        k = min(len(self.clip) - 1, int(round(t * FPS)))
        f = Image.frombytes("RGB", (W, alto), self.clip[k])
        z = 1.0 + 0.12 * t / DUR
        fw, fh = int(W * z), int(alto * z)
        f = f.resize((fw, fh), Image.BICUBIC)
        im.paste(f.crop((int((fw - W) / 2), int((fh - alto) / 2), int((fw - W) / 2) + W, int((fh - alto) / 2) + alto)), (0, y0))
        d = ImageDraw.Draw(im, "RGBA")
        f22 = fuente("normal", 24)
        w = d.textlength(CREDITO_VIDEO, font=f22)
        d.rectangle([W - w - 28, y0 + alto - 38, W, y0 + alto], fill=(0, 0, 0, 150))
        d.text((W - 14, y0 + alto - 19), CREDITO_VIDEO, font=f22, fill=CREMA, anchor="rm")

    def banda(self, im):
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, 470], fill=NAVY)
        d.text((W / 2, 150), "Lo que dice nuestro índice de pesca", font=fuente("negrita", 40), fill=OCRE, anchor="mt")
        centrado(d, 250, "Con agua turbia, ¿qué especies entran?", fuente("titulo", 86), BLANCO, inter=1.02)

    def medidor(self, im, t):
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 1060, W, H], fill=NAVY)
        x0, x1, y = 90, W - 90, 1082
        # Del azul (clara) al marrón (muy turbia).
        for i in range(x1 - x0):
            u = i / (x1 - x0)
            c = tuple(int(a + (b - a) * u) for a, b in zip((70, 150, 220), (150, 110, 60)))
            d.line([(x0 + i, y), (x0 + i, y + 26)], fill=c)
        fl = fuente("negrita", 28)
        d.text((x0, y + 36), "clara", font=fl, fill=CREMA, anchor="lt")
        d.text((W / 2, y + 36), "algo turbia", font=fl, fill=CREMA, anchor="mt")
        d.text((x1, y + 36), "muy turbia", font=fl, fill=CREMA, anchor="rt")
        # Marcador: se desliza de un estado al siguiente en 0,5 s y late.
        i, e = estado(t)
        pos = e[4]
        if i > 0 and t < e[0] + 0.5:
            pos = ESTADOS[i - 1][4] + (e[4] - ESTADOS[i - 1][4]) * suave((t - e[0]) / 0.5)
        mx = x0 + pos * (x1 - x0)
        r = 22 + 3 * math.sin(t * 7)
        d.ellipse([mx - r, y + 13 - r, mx + r, y + 13 + r], fill=BLANCO, outline=NAVY, width=5)
        # Rótulo del estado (entra a 1,6x) y la frase.
        esc = entrada(t, e[0]) if i > 0 else 1.0
        d.text((W / 2, 1218), e[2], font=fuente("titulo", 70 * esc + 2 * math.sin(t * 3.2)), fill=OCRE, anchor="ms")
        centrado(d, 1236, e[3], fuente("negrita", 44), BLANCO)

    def fichas(self, im, t):
        i, e = estado(t)
        antes = FLECHAS[ESTADOS[i - 1][1]] if i > 0 else None
        ancho, alto, gx, gy, y0 = 310, 180, 25, 22, 1316
        x0 = (W - 3 * ancho - 2 * gx) / 2
        for k, esp in enumerate(ESPECIES):
            s = FLECHAS[e[1]][esp]
            col = VERDE if s > 0 else CORAL if s < 0 else GRIS
            palabra = "sube" if s > 0 else "baja" if s < 0 else "igual"
            cambia = antes is not None and antes[esp] != s
            esc = entrada(t, e[0] + 0.07 * k) if cambia else 1.0
            capa = Image.new("RGBA", (ancho, alto), (0, 0, 0, 0))
            dc = ImageDraw.Draw(capa, "RGBA")
            dc.rounded_rectangle([0, 0, ancho - 1, alto - 1], radius=26, fill=(20, 44, 100, 250), outline=col + (255,), width=5)
            dc.text((ancho / 2, 26), NOMBRES[esp], font=fuente("titulo", 50), fill=BLANCO, anchor="mt")
            flecha(dc, 100, 128, s, col)
            dc.text((150, 128), palabra, font=fuente("titulo", 46), fill=col, anchor="lm")
            if esc != 1.0:
                capa = capa.resize((max(1, int(ancho * esc)), max(1, int(alto * esc))), Image.BICUBIC)
            cx = x0 + (k % 3) * (ancho + gx) + ancho / 2
            cy = y0 + (k // 3) * (alto + gy) + alto / 2 + 4 * math.sin(t * 3 + k)  # flotan un poco: nunca quietas
            im.paste(capa, (int(cx - capa.width / 2), int(cy - capa.height / 2)), capa)
        d = ImageDraw.Draw(im)
        d.text((W / 2, 1724), PIE, font=fuente("normal", 26), fill=CREMA, anchor="mt")

    def fotograma(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        self.video(im, t)
        self.banda(im)
        self.medidor(im, t)
        self.fichas(im, t)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        pastilla(im, 1790, "Mándaselo a quien pesca contigo", k)
        if t >= T_PREGUNTA:
            pastilla(im, 1790, "¿Con qué agua te pica más? Dínoslo abajo", min(1.0, (t - T_PREGUNTA) / 0.35))
        if t >= T_CIERRE:
            self.cierre(im, t)
        return im

    def cierre(self, im, t):
        """Velo encima: las lubinas siguen nadando detrás (ningún fotograma quieto)."""
        a = min(1.0, (t - T_CIERRE) / 0.25)
        velo = Image.new("RGBA", (W, H), COBALTO + (int(196 * a),))
        im.paste(velo, (0, 0), velo)
        d = ImageDraw.Draw(im, "RGBA")
        al = int(255 * a)
        tam = 84 + 3 * math.sin((t - T_CIERRE) * 4)
        centrado(d, 600, "Guárdalo para cuando", fuente("titulo", tam), BLANCO + (al,))
        centrado(d, 700, "el agua salga turbia", fuente("titulo", tam), OCRE + (al,))
        d.rounded_rectangle([200, 900, W - 200, 1012], radius=56, fill=OCRE + (al,))
        d.text((W / 2, 956), "Enlace en la bio", font=fuente("titulo", 64), fill=NAVY + (al,), anchor="mm")
        centrado(d, 1060, "costaviva.org", fuente("negrita", 44), CREMA + (al,))


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    reel = Reel()
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    # ACE-Step: una pista propia (id «reel-especie-es-agua-turbia»); si no puede, la sintetizada «pesca».
    musica.guardar(wav, DUR, 31, "pesca", reel=os.environ.get("REEL_ID", "reel-especie-es-agua-turbia"), animo="base", cierre=DUR - T_CIERRE)
    mp4 = os.path.join(sal, "agua-turbia.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=6x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "agua-turbia-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
