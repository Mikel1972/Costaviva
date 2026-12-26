"""Reel ES «¿De qué color, la jibionera?» (2026-12-26, idea de Mikel). Sin IA.

Dibujos animados con voz. Dos pescadores en un espigón del Cantábrico al
anochecer: uno saca txipirones y el otro nada («¿Por qué tú sacas y yo no?» /
«Mira el color de tu jibionera»). Entra el narrador: el color que va mejor
depende de cómo esté el mar, y lo vemos bajo el agua en tres escenas (de
noche, con agua turbia y con agua clara y sol). Cierra invitando a mirar el
índice del calamar y el agua de su spot en costaviva.org.

Datos, SOLO lo que el cliente ve en la web:
- Colores: ficha «Jibionera (egi)» de Aprende (assets/datos/formacion.json,
  `colores`): luminiscente de noche, con poca luz o con agua turbia; UV y
  colores naturales con agua clara y sol; no hay regla fija, lleva varios.
- «Con agua turbia, nuestro índice del calamar baja»: `reglas.turbidez.
  preferencia` del calamar en especies.json (turbia −0,3, muy turbia −1).
- Temporada en el Cantábrico de mayo a diciembre (`presencia.cantabrico`,
  Gobierno Vasco). Nada de luces para atraer (RD 347/2011, art. 6): la farola
  del puerto es la del puerto.
Lo comprueba test/reel-calamar-colores.test.js.

Voces: Piper (TTS local, sin API) con voces de licencia libre:
  narrador  es_ES-davefx-medium   (conjunto CC0)
  pescador que no saca  es_ES-carlfm-medium (dominio público, LibriVox)
  pescador que saca     es_ES-sharvard-medium, voz M (Sharvard Corpus, CC BY 3.0)
Los modelos no van en el repo: VOCES_DIR=<carpeta con los .onnx y .onnx.json>
(se bajan de huggingface.co/rhasspy/piper-voices). `pip install piper-tts`.
Música: la sintetizada de musica.py bajo la voz (o la de ACE-Step si hay).

Uso: VOCES_DIR=... python calamar_colores.py SALIDA_DIR
     → SALIDA_DIR/calamar-colores.mp4 y calamar-colores-hoja.jpg
     SOLO=0,5,12 → solo esos fotogramas en PNG (usa las voces si las hay).
"""
import array
import json
import math
import os
import random
import subprocess
import sys
import wave

from PIL import Image, ImageDraw, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 30
K = 2  # se dibuja al doble y se reduce: bordes suaves
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
L = comun.letras()
SR = 22050

VOCES = {
    "narrador": ("es_ES-davefx-medium", None),
    "a": ("es_ES-carlfm-medium", None),       # el que no saca
    "b": ("es_ES-sharvard-medium", 0),        # el que saca
}

# (quién, texto que se dice, texto en pantalla, escena)
GUION = [
    ("a", "¿Pero por qué tú sacas txipirones y yo nada?", "¿Por qué tú sacas txipirones y yo nada?", "muelle"),
    ("b", "Mira el color de tu jibionera.", "Mira el color de tu jibionera", "muelle"),
    ("narrador", "El color de la jibionera importa. Y el que va mejor depende de cómo esté el mar.",
     "El color importa. Y depende de cómo esté el mar", "colores"),
    ("narrador", "De noche o con poca luz: luminiscente.", "De noche o con poca luz: LUMINISCENTE", "noche"),
    ("narrador", "Con el agua turbia, también luminiscente. Pero ojo: con agua turbia, nuestro índice del calamar baja.",
     "Agua turbia: LUMINISCENTE. Y el índice del calamar baja", "turbia"),
    ("narrador", "Con agua clara y sol: colores naturales o UV.", "Agua clara y sol: NATURALES o UV", "clara"),
    ("narrador", "No hay regla fija: lleva varios colores y cambia si no entran.",
     "No hay regla fija: lleva varios y cambia si no entran", "colores"),
    ("narrador", "¿Cómo está hoy el agua en tu spot? Míralo en el índice del calamar de Costaviva.",
     "¿Cómo está hoy el agua en tu spot?", "movil"),
]
HUECO = 0.3        # silencio entre frases (s)
INICIO = 0.15
CIERRE = 2.2       # tarjeta final «Enlace en la bio»
COMPARTIR = (3.2, 6.4)
CREDITO = "Voces: Piper (davefx CC0 · carlfm dominio público · Sharvard Corpus CC BY 3.0)"

JIBIONERAS = {
    "glow": {"cuerpo": (214, 255, 196), "raya": (150, 230, 140), "brillo": (190, 255, 170), "nombre": "Luminiscente"},
    "natural": {"cuerpo": (214, 118, 48), "raya": (120, 62, 28), "brillo": None, "nombre": "Natural"},
    "uv": {"cuerpo": (232, 96, 170), "raya": (150, 60, 160), "brillo": (200, 140, 255), "nombre": "UV"},
}
AGUA = {
    "noche": [(4, 10, 30), (10, 24, 60)],
    "turbia": [(86, 66, 38), (128, 100, 62)],
    "clara": [(14, 92, 168), (60, 170, 220)],
}


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], max(1, int(tam * K)))


def s(v):
    return v * K


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def entrada(t, t0, dur=0.45, grande=1.6):
    p = (t - t0) / dur
    if p < 0:
        return 0.0
    if p >= 1:
        return 1.0
    return 1 + (grande - 1) * math.exp(-4.5 * p) * math.cos(2.5 * math.pi * p)


def mezcla(a, b, k):
    return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))


# --- voz ---------------------------------------------------------------------
def sintetizar(dir_voces, tmp):
    """Un WAV por frase con Piper; devuelve [(muestras, sr)]."""
    clips = []
    for i, (quien, texto, _, _) in enumerate(GUION):
        modelo, hablante = VOCES[quien]
        ruta = os.path.join(tmp, f"voz{i}.wav")
        if not os.path.exists(ruta):
            args = [sys.executable, "-m", "piper", "-m", os.path.join(dir_voces, modelo + ".onnx"), "-f", ruta,
                    "--length-scale", "0.92"]
            if hablante is not None:
                args += ["-s", str(hablante)]
            subprocess.run(args, input=texto.encode(), check=True, capture_output=True)
        w = wave.open(ruta)
        a = array.array("h", w.readframes(w.getnframes()))
        clips.append((a, w.getframerate()))
    return clips


def plan(clips):
    """Tiempos de cada frase y duración total."""
    t, tiempos = INICIO, []
    for a, sr in clips:
        d = len(a) / sr
        tiempos.append((t, t + d))
        t += d + HUECO
    return tiempos, t - HUECO + 0.4 + CIERRE


def envolventes(clips):
    """Volumen de cada frase cada 1/FPS s (para mover la boca)."""
    env = []
    for a, sr in clips:
        n = sr // FPS
        e = [max((abs(x) for x in a[i:i + n]), default=0) / 32767 for i in range(0, len(a), n)]
        env.append(e)
    return env


def pista_voz(clips, tiempos, dur):
    n = int(dur * SR)
    out = array.array("h", [0]) * n
    for (a, sr), (t0, _) in zip(clips, tiempos):
        i0 = int(t0 * SR)
        for j, x in enumerate(a):
            if i0 + j < n:
                out[i0 + j] = x
    return out


# --- reel --------------------------------------------------------------------
class Reel:
    def __init__(self, tiempos, dur, env):
        self.tiempos, self.dur, self.env = tiempos, dur, env
        self.t_cierre = dur - CIERRE
        random.seed(7)
        self.particulas = [(random.random(), random.random(), random.uniform(0.3, 1.0)) for _ in range(70)]
        self.estrellas = [(random.random(), random.random() * 0.4, random.random()) for _ in range(40)]

    def frase(self, t):
        """Índice de la frase que suena (o la última que sonó)."""
        k = 0
        for i, (t0, _) in enumerate(self.tiempos):
            if t >= t0 - 0.05:
                k = i
        return k

    def boca(self, quien, t):
        for i, (t0, t1) in enumerate(self.tiempos):
            if GUION[i][0] == quien and t0 <= t <= t1:
                e = self.env[i]
                j = int((t - t0) * FPS)
                return min(1.0, (e[j] if j < len(e) else 0) * 3.0)
        return 0.0

    def escena(self, t):
        if t >= self.t_cierre:
            return "movil"
        return GUION[self.frase(t)][3]

    # ---- fondos
    def cielo(self, im, t):
        d = ImageDraw.Draw(im)
        for y in range(0, s(900), 4):
            k = y / s(900)
            d.rectangle([0, y, s(W), y + 4], fill=mezcla((18, 28, 78), (236, 132, 70), k ** 1.6))
        for x, y, f in self.estrellas:
            a = 0.5 + 0.5 * math.sin(t * 3 + f * 9)
            r = s(2)
            c = mezcla((40, 50, 100), BLANCO, a * (1 - y * 2))
            d.ellipse([s(x * W) - r, s(y * 900) - r, s(x * W) + r, s(y * 900) + r], fill=c)
        d.ellipse([s(820), s(170), s(900), s(250)], fill=(250, 240, 210))  # luna
        # mar
        for y in range(s(900), s(1240), 4):
            k = (y - s(900)) / s(340)
            d.rectangle([0, y, s(W), y + 4], fill=mezcla((60, 70, 120), (16, 38, 86), k))
        for j in range(7):
            yy = 930 + j * 45
            pts = [(s(x), s(yy + 5 * math.sin(x / 70 + t * 2 + j))) for x in range(0, W + 20, 20)]
            d.line(pts, fill=(120, 130, 180) if j < 2 else (50, 80, 140), width=s(3))
        # reflejo de la luna
        for j in range(6):
            yy = 940 + j * 40
            ww = 40 + 10 * math.sin(t * 3 + j)
            d.rounded_rectangle([s(860 - ww), s(yy), s(860 + ww), s(yy + 8)], radius=s(4), fill=(200, 190, 170))

    def muelle(self, im, t):
        d = ImageDraw.Draw(im)
        d.rectangle([0, s(1240), s(W), s(H)], fill=(96, 92, 88))
        for i in range(9):
            x0 = i * 130 - 30
            d.rounded_rectangle([s(x0), s(1240), s(x0 + 124), s(1330)], radius=s(10), fill=(122, 116, 108))
            d.rounded_rectangle([s(x0 + 60), s(1336), s(x0 + 184), s(1430)], radius=s(10), fill=(110, 104, 98))
        # cubos: el de B con txipirones, el de A vacío
        for cx, lleno in ((150, False), (930, True)):
            d.polygon([(s(cx - 70), s(1360)), (s(cx + 70), s(1360)), (s(cx + 55), s(1500)), (s(cx - 55), s(1500))],
                      fill=(70, 140, 190) if lleno else (150, 150, 160))
            d.ellipse([s(cx - 70), s(1340), s(cx + 70), s(1380)], fill=(40, 60, 90))
            if lleno:
                for k in range(4):
                    bx = cx - 40 + 26 * k
                    pts = [(s(bx + 8 * math.sin(t * 5 + k + u)), s(1356 - u * 22)) for u in (0, 1, 2)]
                    d.line(pts, fill=(236, 150, 160), width=s(8), joint="curve")

    def pescador(self, im, x, t, quien, saca, z=1.55):
        d = ImageDraw.Draw(im)
        pie = 1330
        bob = 4 * math.sin(t * 2.2 + x)

        def P(dx, dy):
            return (s(x + dx * z), s(pie + dy * z + bob))

        def caja(dx0, dy0, dx1, dy1):
            return [*P(dx0, dy0), *P(dx1, dy1)]

        cuerpo = (40, 90, 160) if quien == "a" else (200, 60, 50)
        gorro = OCRE if quien == "a" else NAVY
        d.rounded_rectangle(caja(-40, -120, -10, 0), radius=s(10 * z), fill=(40, 40, 50))
        d.rounded_rectangle(caja(10, -120, 40, 0), radius=s(10 * z), fill=(40, 40, 50))
        d.rounded_rectangle(caja(-62, -290, 62, -110), radius=s(40 * z), fill=cuerpo)
        cy = -350
        d.ellipse(caja(-52, cy - 55, 52, cy + 55), fill=(244, 200, 164))
        d.chord(caja(-58, cy - 80, 58, cy + 10), 180, 360, fill=gorro)
        d.rectangle(caja(-58, cy - 38, 58, cy - 30), fill=gorro)
        mira = 1 if quien == "a" else -1  # se miran
        for ox in (-18, 18):
            d.ellipse(caja(ox + 6 * mira - 7, cy - 10, ox + 6 * mira + 7, cy + 4), fill=(30, 30, 40))
        abre = self.boca(quien, t)
        if quien == "a" and abre == 0:
            d.arc(caja(-18, cy + 20, 18, cy + 44), 200, 340, fill=(90, 40, 40), width=int(s(4 * z)))
        elif abre == 0:
            d.arc(caja(-20, cy + 6, 20, cy + 34), 20, 160, fill=(90, 40, 40), width=int(s(4 * z)))
        else:
            h = 6 + 22 * abre
            d.ellipse(caja(-14, cy + 24 - h / 2, 14, cy + 24 + h / 2), fill=(90, 30, 40))
        lado = -1 if quien == "a" else 1  # la caña hacia fuera
        hx, hy = 50 * lado, -200
        if saca:
            curva = 0.5 + 0.3 * math.sin(t * 5)
            px, py = hx + 120 * lado, hy - 270
            ctrl = (hx + 130 * lado, hy - 40 - 100 * curva)
            pts = [((1 - u) ** 2 * hx + 2 * (1 - u) * u * ctrl[0] + u * u * px,
                    (1 - u) ** 2 * hy + 2 * (1 - u) * u * ctrl[1] + u * u * py) for u in [i / 20 for i in range(21)]]
        else:
            px, py = hx + 80 * lado, hy - 300
            pts = [(hx, hy), (px, py)]
        d.line([P(a, b) for a, b in pts], fill=(50, 40, 30), width=int(s(7 * z)))
        d.ellipse(caja(hx - 22, hy - 22, hx + 22, hy + 22), fill=(244, 200, 164))
        tx, ty = P(px, py)
        if saca:
            sx, sy = tx / K + 10 * lado, 1000 + 40 * math.sin(t * 3)
            d.line([(tx, ty), (s(sx), s(sy))], fill=(235, 235, 235), width=s(2))
            if int(t * 2) % 3 == 0:  # salpica
                for k in range(5):
                    a = math.pi * (0.2 + 0.15 * k)
                    d.ellipse([s(sx + 60 * math.cos(a) - 6), s(sy + 120 - 60 * math.sin(a) - 6),
                               s(sx + 60 * math.cos(a) + 6), s(sy + 120 - 60 * math.sin(a) + 6)], fill=(200, 220, 255))
            self.calamar(im, sx, sy + 90, 1.0, t, mirando=0)
        else:
            sx, sy = tx / K - 10, 1150
            d.line([(tx, ty), (s(sx), s(sy))], fill=(235, 235, 235), width=s(2))
            for k in range(3):
                r = 20 + ((t * 30 + k * 25) % 75)
                d.ellipse([s(sx - r), s(sy - r * 0.25), s(sx + r), s(sy + r * 0.25)], outline=(140, 150, 190), width=s(2))

    def calamar(self, im, x, y, esc, t, mirando=0, color=(236, 150, 160)):
        """Calamar de dibujos: manto arriba, tentáculos abajo (mirando=0) o de lado (mirando=±1)."""
        d = ImageDraw.Draw(im)
        z = esc
        if mirando == 0:
            d.polygon([(s(x), s(y - 110 * z)), (s(x - 38 * z), s(y)), (s(x + 38 * z), s(y))], fill=color)
            d.polygon([(s(x - 55 * z), s(y - 70 * z)), (s(x - 20 * z), s(y - 95 * z)), (s(x - 25 * z), s(y - 45 * z))], fill=color)
            d.polygon([(s(x + 55 * z), s(y - 70 * z)), (s(x + 20 * z), s(y - 95 * z)), (s(x + 25 * z), s(y - 45 * z))], fill=color)
            d.ellipse([s(x - 40 * z), s(y - 20 * z), s(x + 40 * z), s(y + 30 * z)], fill=color)
            for ox in (-14, 14):
                d.ellipse([s(x + ox * z - 9 * z), s(y - 6 * z), s(x + ox * z + 9 * z), s(y + 12 * z)], fill=BLANCO)
                d.ellipse([s(x + ox * z - 4 * z), s(y - 1 * z), s(x + ox * z + 4 * z), s(y + 8 * z)], fill=(20, 20, 30))
            for k in range(6):
                bx = x + (-30 + 12 * k) * z
                pts = [(s(bx + 10 * z * math.sin(t * 6 + k + u)), s(y + 25 * z + u * 30 * z)) for u in [0, 0.5, 1, 1.5, 2]]
                d.line(pts, fill=color, width=int(s(7 * z)), joint="curve")
        else:
            m = mirando
            d.polygon([(s(x - 130 * z * m), s(y)), (s(x), s(y - 40 * z)), (s(x), s(y + 40 * z))], fill=color)
            d.polygon([(s(x - 150 * z * m), s(y)), (s(x - 95 * z * m), s(y - 40 * z)), (s(x - 95 * z * m), s(y + 40 * z))], fill=color)
            d.ellipse([s(x - 40 * z), s(y - 38 * z), s(x + 40 * z), s(y + 38 * z)], fill=color)
            d.ellipse([s(x + 6 * z * m - 10 * z), s(y - 20 * z), s(x + 6 * z * m + 10 * z), s(y)], fill=BLANCO)
            d.ellipse([s(x + 10 * z * m - 5 * z), s(y - 15 * z), s(x + 10 * z * m + 5 * z), s(y - 5 * z)], fill=(20, 20, 30))
            for k in range(6):
                by = y + (-24 + 10 * k) * z
                pts = [(s(x + m * (30 + u * 32) * z), s(by + 8 * z * math.sin(t * 7 + k + u))) for u in [0, 0.6, 1.2, 1.8, 2.4]]
                d.line(pts, fill=color, width=int(s(6 * z)), joint="curve")

    def jibionera(self, im, x, y, clave, esc, t, angulo=0.0):
        """Jibionera de dibujos (forma de gamba, corona de agujas en la cola), horizontal mirando a la izquierda."""
        c = JIBIONERAS[clave]
        if c["brillo"]:
            d = ImageDraw.Draw(im)
            p = 0.75 + 0.25 * math.sin(t * 4)
            for r in range(9, 0, -1):
                rr = (40 + 15 * r) * esc * p
                k = 0.10 * (10 - r) / 9
                fondo = im.getpixel((int(s(x)), int(s(y)))) if 0 <= s(x) < im.width and 0 <= s(y) < im.height else (0, 0, 0)
                d.ellipse([s(x - rr * 1.5), s(y - rr), s(x + rr * 1.5), s(y + rr)], fill=mezcla(fondo[:3], c["brillo"], k * 2.2))
        capa = Image.new("RGBA", (s(360), s(160)), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa)
        cx, cy = 180, 80
        d.ellipse([s(cx - 120), s(cy - 34), s(cx + 90), s(cy + 34)], fill=c["cuerpo"])
        d.polygon([(s(cx - 120), s(cy - 10)), (s(cx - 160), s(cy)), (s(cx - 120), s(cy + 12))], fill=c["cuerpo"])
        for k in range(4):
            xx = cx - 70 + 38 * k
            d.line([(s(xx), s(cy - 32)), (s(xx + 10), s(cy + 32))], fill=c["raya"], width=s(6))
        d.polygon([(s(cx - 40), s(cy + 26)), (s(cx - 10), s(cy + 60)), (s(cx + 10), s(cy + 28))], fill=c["raya"])
        d.polygon([(s(cx - 40), s(cy - 26)), (s(cx - 10), s(cy - 60)), (s(cx + 10), s(cy - 28))], fill=c["raya"])
        d.ellipse([s(cx - 108), s(cy - 16), s(cx - 88), s(cy + 4)], fill=(20, 20, 20))
        # corona de agujas
        d.rectangle([s(cx + 86), s(cy - 6), s(cx + 120), s(cy + 6)], fill=(200, 200, 210))
        for k in range(10):
            a = math.pi * (k / 9 - 0.5)
            d.line([(s(cx + 118), s(cy)), (s(cx + 118 + 34 * math.cos(a)), s(cy + 34 * math.sin(a)))], fill=(210, 210, 220), width=s(3))
        if clave == "uv":
            for k in range(5):
                a = (t * 2 + k * 1.3) % 6.28
                px, py = cx - 60 + 30 * k, cy - 20 + 12 * math.sin(a * 2)
                d.ellipse([s(px - 5), s(py - 5), s(px + 5), s(py + 5)], fill=(255, 230, 255, 220))
        if angulo:
            capa = capa.rotate(angulo, resample=Image.BICUBIC, expand=True)
        if esc != 1:
            capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
        im.paste(capa, (int(s(x) - capa.width / 2), int(s(y) - capa.height / 2)), capa)

    def agua(self, im, t, tipo, tipo_ant, k):
        d = ImageDraw.Draw(im)
        arr, ab = AGUA[tipo], AGUA[tipo_ant] if tipo_ant else AGUA[tipo]
        c0, c1 = mezcla(ab[0], arr[0], k), mezcla(ab[1], arr[1], k)
        for y in range(0, s(H), 8):
            d.rectangle([0, y, s(W), y + 8], fill=mezcla(c1, c0, y / s(H)))
        if tipo == "clara":
            for j in range(6):  # rayos de sol
                x0 = 100 + j * 180 + 40 * math.sin(t + j)
                d.polygon([(s(x0), 0), (s(x0 + 60), 0), (s(x0 + 220), s(H)), (s(x0 + 90), s(H))],
                          fill=mezcla(c1, (200, 240, 255), 0.18 * k))
        if tipo == "noche":
            d.ellipse([s(780), s(260), s(860), s(340)], fill=mezcla(c1, (220, 220, 200), 0.35 * k))
        for x, y, z in self.particulas:
            px = (x * W + 30 * math.sin(t * 0.7 + y * 9)) % W
            py = (y * H - t * 40 * z) % H
            col = {"turbia": (170, 140, 90), "noche": (60, 80, 130), "clara": (200, 235, 255)}[tipo]
            r = (5 if tipo == "turbia" else 3) * z
            d.ellipse([s(px - r), s(py - r), s(px + r), s(py + r)], fill=mezcla(c0, col, 0.8))
        if tipo == "turbia":  # velo de agua tomada
            velo = Image.new("RGBA", im.size, (130, 104, 66, int(70 * k)))
            im.paste(velo, (0, 0), velo)

    def bajo_agua(self, im, t, tipo, t0):
        ant = {"noche": None, "turbia": "noche", "clara": "turbia"}[tipo]
        k = suave((t - t0) / 0.6)
        self.agua(im, t, tipo, ant, k)
        clave = "natural" if tipo == "clara" else "glow"
        yj = (760 if tipo == "clara" else 820) + 30 * math.sin(t * 3)
        d = ImageDraw.Draw(im)
        d.line([(s(400), 0), (s(470), s(yj - 30))], fill=(220, 220, 220), width=s(2))
        e = entrada(t, t0 + 0.1)
        if e > 0:
            self.jibionera(im, 540, yj, clave, 1.5 * e, t, angulo=-12 + 6 * math.sin(t * 3))
            if tipo == "clara":
                self.jibionera(im, 470, yj + 230, "uv", 0.95 * entrada(t, t0 + 1.0), t, angulo=8)
        # el calamar se acerca, más despacio con el agua turbia
        vel = 0.45 if tipo == "turbia" else 1.0
        p = min(1.0, (t - t0) * 0.35 * vel)
        cx = 1250 - 480 * suave(p)
        col = (236, 150, 160) if tipo != "turbia" else (190, 140, 120)
        self.calamar(im, cx, yj + 40 + 20 * math.sin(t * 2), 1.0, t, mirando=-1, color=col)
        etiqueta = {"noche": "DE NOCHE", "turbia": "AGUA TURBIA", "clara": "AGUA CLARA Y SOL"}[tipo]
        self.etiqueta(im, 1180, etiqueta, t, t0)
        nombre = JIBIONERAS[clave]["nombre"] + (" o UV" if tipo == "clara" else "")
        self.etiqueta(im, 1290, nombre, t, t0 + 0.3, color=OCRE, grande=False)
        if tipo == "turbia":
            self.indice(im, t, t0 + 2.3)

    def etiqueta(self, im, y, texto, t, t0, color=BLANCO, grande=True):
        e = entrada(t, t0)
        if e <= 0:
            return
        f = fuente("titulo", (76 if grande else 60) * e)
        d = ImageDraw.Draw(im)
        d.text((s(W / 2) + s(3), s(y) + s(4)), texto, font=f, fill=(0, 0, 0), anchor="mm")
        d.text((s(W / 2), s(y)), texto, font=f, fill=color, anchor="mm")

    def indice(self, im, t, t0):
        """Barra del índice del calamar que baja (preferencia de turbidez negativa)."""
        e = entrada(t, t0)
        if e <= 0:
            return
        d = ImageDraw.Draw(im, "RGBA")
        x0, x1, y = 160, 920, 1520
        d.rounded_rectangle([s(x0 - 30), s(y - 110), s(x1 + 30), s(y + 70)], radius=s(30), fill=NAVY + (235,))
        d.text((s(W / 2), s(y - 70)), "Índice del calamar", font=fuente("negrita", 44), fill=CREMA, anchor="mm")
        d.rounded_rectangle([s(x0), s(y - 14), s(x1), s(y + 14)], radius=s(14), fill=(70, 80, 120))
        k = 0.7 - 0.5 * suave((t - t0 - 0.3) / 1.2)
        d.rounded_rectangle([s(x0), s(y - 14), s(x0 + (x1 - x0) * k), s(y + 14)], radius=s(14),
                            fill=mezcla((232, 96, 80), (90, 190, 110), k))
        xa = x0 + (x1 - x0) * k
        d.polygon([(s(xa), s(y + 22)), (s(xa - 18), s(y + 52)), (s(xa + 18), s(y + 52))], fill=OCRE)

    def colores(self, im, t, t0, tercera):
        self.agua(im, t, "noche", None, 1.0)
        velo = Image.new("RGBA", im.size, (14, 40, 100, 120))
        im.paste(velo, (0, 0), velo)
        for i, clave in enumerate(["glow", "natural", "uv"]):
            e = entrada(t, t0 + 0.25 * i)
            if e <= 0:
                continue
            y = 680 + i * 330 + 12 * math.sin(t * 3 + i)
            self.jibionera(im, 470, y, clave, 1.2 * e, t, angulo=6 * math.sin(t * 2 + i))
            d = ImageDraw.Draw(im)
            d.text((s(700), s(y)), JIBIONERAS[clave]["nombre"], font=fuente("titulo", 54 * min(1, e)), fill=BLANCO, anchor="lm")
            if tercera:
                d.text((s(700), s(y + 52)), "lleva una", font=fuente("negrita", 34), fill=OCRE, anchor="lm")

    def movil(self, im, t, t0):
        d = ImageDraw.Draw(im, "RGBA")
        for y in range(0, s(H), 8):
            d.rectangle([0, y, s(W), y + 8], fill=mezcla((18, 40, 110), NAVY, y / s(H)))
        e = entrada(t, t0, grande=1.25)
        if e <= 0:
            return
        x0, y0, x1, y1 = 250, 520, 830, 1560
        dy = (1 - min(1, e)) * 300 + 8 * math.sin(t * 2)
        d.rounded_rectangle([s(x0), s(y0 + dy), s(x1), s(y1 + dy)], radius=s(70), fill=(20, 20, 26))
        d.rounded_rectangle([s(x0 + 22), s(y0 + 24 + dy), s(x1 - 22), s(y1 - 24 + dy)], radius=s(52), fill=CREMA)
        d.text((s(W / 2), s(y0 + 90 + dy)), "Costaviva", font=fuente("titulo", 50), fill=COBALTO, anchor="mm")
        self.calamar(im, 400, y0 + 230 + dy, 0.55, t, mirando=0)
        d.text((s(470), s(y0 + 200 + dy)), "Índice del", font=fuente("negrita", 40), fill=NAVY, anchor="lm")
        d.text((s(470), s(y0 + 248 + dy)), "calamar · hoy", font=fuente("negrita", 40), fill=NAVY, anchor="lm")
        filas = [("Luz", "noche, día, atardecer"), ("Agua", "clara o turbia (cámara)"), ("Mar", "ola y viento")]
        for i, (a, b) in enumerate(filas):
            ef = entrada(t, t0 + 0.6 + 0.45 * i, grande=1.3)
            if ef <= 0:
                continue
            yy = y0 + 380 + i * 150 + dy
            d.rounded_rectangle([s(x0 + 60), s(yy), s(x1 - 60), s(yy + 120)], radius=s(26), fill=(255, 255, 255))
            d.text((s(x0 + 90), s(yy + 40)), a, font=fuente("titulo", 40 * min(1.2, ef)), fill=COBALTO, anchor="lm")
            d.text((s(x0 + 90), s(yy + 88)), b, font=fuente("normal", 30), fill=NAVY, anchor="lm")
        eb = entrada(t, t0 + 2.2, grande=1.3)
        if eb > 0:
            p = 1 + 0.04 * math.sin(t * 6)
            yb = y1 - 150 + dy
            d.rounded_rectangle([s(x0 + 60), s(yb), s(x1 - 60), s(yb + 96)], radius=s(48), fill=OCRE)
            d.text((s(W / 2), s(yb + 48)), "costaviva.org", font=fuente("titulo", 46 * p * min(1.2, eb)), fill=NAVY, anchor="mm")

    # ---- textos
    def banda(self, im, t):
        """Lo que se dice, arriba en la banda: se lee sin sonido."""
        i = self.frase(t)
        quien, _, texto, _ = GUION[i]
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 0, s(W), s(250)], fill=NAVY + (0,))
        e = min(1.0, entrada(t, self.tiempos[i][0] - 0.05, dur=0.35, grande=1.15)) if i else 1.0
        f = fuente("titulo", 64 if len(texto) < 40 else 56)
        lineas = partir(d, texto, f, s(W - 120))
        alto = len(lineas) * f.size * 1.12
        y0 = s(300)
        d.rounded_rectangle([s(40), y0 - s(30), s(W - 40), y0 + alto + s(30)], radius=s(36),
                            fill=(NAVY if quien == "narrador" else (255, 255, 255)) + (int(235 * e),))
        col = CREMA if quien == "narrador" else NAVY
        for j, ln in enumerate(lineas):
            partes = ln.split("LUMINISCENTE") if "LUMINISCENTE" in ln else None
            d.text((s(W / 2), y0 + j * f.size * 1.12), ln, font=f, fill=col + (int(255 * e),), anchor="ma")
        if quien != "narrador":  # pico del bocadillo hacia quien habla
            x = 330 if quien == "a" else 750
            d.polygon([(s(x - 30), y0 + alto + s(28)), (s(x + 30), y0 + alto + s(28)), (s(x), y0 + alto + s(90))],
                      fill=(255, 255, 255, int(235 * e)))

    def fotograma(self, t):
        im = Image.new("RGB", (s(W), s(H)), NAVY)
        esc = self.escena(t)
        i = self.frase(t)
        t0 = self.tiempos[i][0]
        if esc == "muelle":
            self.cielo(im, t)
            self.muelle(im, t)
            self.pescador(im, 330, t, "a", False)
            self.pescador(im, 750, t, "b", True)
        elif esc == "colores":
            self.colores(im, t, t0, i >= 6)
        elif esc in ("noche", "turbia", "clara"):
            self.bajo_agua(im, t, esc, t0)
        else:
            self.movil(im, t, self.tiempos[-1][0])
        if t < self.t_cierre:
            self.banda(im, t)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        if k > 0:
            pastilla(im, 1640, "Mándaselo a quien pesca contigo", k)
        if t >= self.t_cierre:
            self.cierre(im, t)
        return im.reduce(K)

    def cierre(self, im, t):
        a = min(1.0, (t - self.t_cierre) / 0.25)
        velo = Image.new("RGBA", im.size, NAVY + (int(255 * a),))
        im.paste(velo, (0, 0), velo)
        d = ImageDraw.Draw(im, "RGBA")
        al = int(255 * a)
        d.text((s(W / 2), s(560)), "¿De qué color, hoy?", font=fuente("titulo", 84), fill=BLANCO + (al,), anchor="mm")
        p = 1 + 0.05 * math.sin((t - self.t_cierre) * 6)
        d.rounded_rectangle([s(200), s(880), s(W - 200), s(1000)], radius=s(60), fill=OCRE + (al,))
        d.text((s(W / 2), s(940)), "Enlace en la bio", font=fuente("titulo", 66 * p), fill=NAVY + (al,), anchor="mm")
        d.text((s(W / 2), s(1080)), "costaviva.org · 14 días gratis, sin tarjeta", font=fuente("negrita", 38),
               fill=CREMA + (al,), anchor="mm")
        d.text((s(W / 2), s(1860)), CREDITO, font=fuente("normal", 22), fill=CREMA + (al,), anchor="mm")


def partir(d, texto, f, ancho):
    lineas, linea = [], ""
    for p in texto.split(" "):
        prueba = (linea + " " + p).strip()
        if d.textlength(prueba, font=f) <= ancho:
            linea = prueba
        else:
            lineas.append(linea)
            linea = p
    lineas.append(linea)
    return lineas


def pastilla(im, y, texto, alfa=1.0):
    f = fuente("negrita", 42)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ancho, alto = int(m.textlength(texto, font=f) + s(70)), s(82)
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=s(41), fill=NAVY + (242,), outline=OCRE + (255,), width=s(4))
    d.text((ancho / 2, alto / 2), texto, font=f, fill=CREMA, anchor="mm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    im.paste(capa, (int((s(W) - capa.width) / 2), int(s(y))), capa)


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    voces = os.environ.get("VOCES_DIR")
    if not voces:
        sys.exit("Falta VOCES_DIR (carpeta con los modelos de Piper).")
    clips = sintetizar(voces, sal)
    tiempos, dur = plan(clips)
    reel = Reel(tiempos, dur, envolventes(clips))
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        print(json.dumps({"dur": dur, "tiempos": tiempos}))
        return
    # voz + música debajo
    vz = os.path.join(sal, "voz.wav")
    w = wave.open(vz, "wb")
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pista_voz(clips, tiempos, dur).tobytes())
    w.close()
    mus = os.path.join(sal, "musica.wav")
    musica.guardar(mus, dur, 26, "pesca", reel=os.environ.get("REEL_ID"), animo="base", cierre=CIERRE)
    mezcla_wav = os.path.join(sal, "audio.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", vz, "-i", mus, "-filter_complex",
                    "[0:a]aresample=44100,pan=stereo|c0=c0|c1=c0,volume=1.6[v];[1:a]aresample=44100,volume=0.22[m];"
                    "[v][m]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-15:TP=-1.5[o]",
                    "-map", "[o]", mezcla_wav], check=True)
    mp4 = os.path.join(sal, "calamar-colores.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", mezcla_wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(dur * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=1,scale=216:384,tile=8x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "calamar-colores-hoja.jpg")], check=True)
    print(json.dumps({"mp4": mp4, "dur": dur, "tiempos": tiempos}))


if __name__ == "__main__":
    main()
