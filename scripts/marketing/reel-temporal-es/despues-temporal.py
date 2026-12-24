"""Reel ES «Después de un temporal: dónde buscar los peces» (2026-12-24, @costavivaapp). Sin IA.

Perenne (sin fechas ni días de la semana): se publica a mano después de
cualquier temporal. Fórmula del reel de la lubina (#1005: 26k reproducciones,
364 compartidos): la promesa entera en el fotograma 0 sobre vídeo propio del
temporal, «Mándaselo a quien pesca contigo» de 2 a 5 s, tres puntos que entran
de uno en uno y cierre corto. 15,5 s; lo mínimo que deja la regla de lectura
(0,3 s por palabra). Algo se mueve en TODOS los fotogramas: los clips van a
velocidad real (un fotograma del original por fotograma del reel, nunca
estirados) con un acercamiento lento encima, y el cierre va con un velo
sobre el clip, que sigue corriendo.

Lo que dice cada punto, SOLO de las reglas del índice de Costaviva
(assets/datos/especies.json; test en test/reels-datos.test.js):
1. Agua turbia en las desembocaduras → lubina: hábitat de la ficha
   («puertos, desembocaduras y rompientes») y regla experta
   `rio_crecido_lubina_desembocadura` («río crecido cerca: trae comida y la
   lubina se arrima a la desembocadura»).
2. Cuando el mar baja, roca con espuma → sargo: reglas `orilla_roca_espuma`
   («orilla de roca … mejor con algo de espuma», sargo en su ámbito) y
   `mar_movida_depredadores_costa` (ola de 1 a 2,5 m, @depredadores_costeros,
   que incluye al sargo).
3. Con agua algo turbia («turbia» del índice): lubina +1 y sargo +0,6 frente
   a «no turbia» (−0,3 y 0) → suben; caballa 0 frente a +0,5 → baja; la
   dorada no tiene regla de turbidez → igual.
Nada de clorofila ni satélite (no dicen dónde están los peces), ni sello de
«previsión» o «datos reales» (es una cuenta de Costaviva, no una medida).

Vídeos propios de Mikel del temporal (autorizados, sin metadatos ni personas):
Plentzia y Armintza (reels-datos/temporal/clips/) y la foto de Bakio hecha
clip de 3,2 s. Rotulados solo con el lugar.
Música: pista propia de ACE-Step (ánimo «temporal») o, si no puede, la sintetizada.

Uso: python despues-temporal.py SALIDA_DIR → SALIDA_DIR/despues-temporal.mp4 y -hoja.jpg.
     SOLO=0,2.5,… para sacar fotogramas sueltos en PNG.
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 30
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
VERDE = (96, 206, 140)
CORAL = (244, 120, 104)
GRIS = (176, 186, 200)
L = comun.letras()

GANCHO = ("Después de un temporal:", "dónde buscar los peces")
COMPARTIR = (2.0, 5.0)
# (aparece, número, condición, especie, detalle). Ver la cabecera.
PUNTOS = [
    (2.9, "1", "Agua turbia en las desembocaduras", "LUBINA", "el río crecido le trae comida"),
    (6.0, "2", "Cuando el mar baja: roca con espuma", "SARGO", "mejor con 1 a 2,5 m de ola"),
]
T_INDICE = 9.8
INDICE = "Con agua algo turbia, nuestro índice:"
FICHAS = [("Lubina", "sube"), ("Sargo", "sube"), ("Dorada", "igual"), ("Caballa", "baja")]
LETRA_PEQUENA = "Índice de pesca de Costaviva: no es una garantía de captura"
T_CIERRE = 13.7
DUR = 15.5

# Panel del vídeo (dentro del recorte 3:4 de la cuadrícula: y 240-1680).
PANEL_Y, PANEL_H = 590, 560
CARTAS_Y = 1168
PASTILLA_Y = 494  # bajo el gancho, dentro de la banda: no tapa el vídeo ni los carteles (zona 3:4: y 240-1680)
CLIPS_DIR = os.path.join(RAIZ, "scripts", "marketing", "reels-datos", "temporal", "clips")
# (desde, hasta, fichero, lugar, inicio en el original, centro vertical del recorte 0-1)
CLIPS = [
    (0.0, 3.9, "plentzia-2026-12-20.mp4", "Plentzia", 0.3, 0.5),
    (3.9, 7.1, "bakio-2026-12-20.mp4", "Bakio", 0.0, 0.42),
    (7.1, DUR, "armintza-2026-12-20.mp4", "Armintza", 0.0, 0.5),
]
MARGEN = 1.08  # el clip se decodifica un 8 % más grande para el acercamiento


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], tam)


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def rebote(p):
    p = min(1.0, max(0.0, p))
    return 1 - math.cos(p * math.pi * 2.2) * math.exp(-4.5 * p) if p < 1 else 1.0


ENTRADA = 0.4  # s: cada carta y cada ficha entra grande (1,6x) y se encoge con rebote suave


def escala_entrada(t, t0):
    """1,6 → 1 en ENTRADA s con un rebote suave (baja un poco de 1 y vuelve)."""
    p = (t - t0) / ENTRADA
    if p >= 1:
        return 1.0
    p = max(0.0, p)
    return 1 + 0.6 * math.cos(p * math.pi * 1.5) * math.exp(-5 * p)


def pegar_escalado(dest, capa, cx, cy, esc, alfa=1.0):
    """Pega `capa` centrada en (cx, cy) a escala `esc` (Image RGBA de destino o de fondo)."""
    if esc != 1.0:
        capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    dest.paste(capa, (int(cx - capa.width / 2), int(cy - capa.height / 2)), capa)


def centrado(d, y, texto, f, color):
    d.text((W / 2, y), texto, font=f, fill=color, anchor="mt")
    return y + f.size * 1.08


def flecha(d, x, y, tam, direccion, color):
    """Flecha dibujada (las fuentes no traen ▲▼→)."""
    s = tam
    if direccion == "derecha":
        d.line([(x, y), (x + s * 0.7, y)], fill=color, width=max(4, int(s * 0.16)))
        d.polygon([(x + s * 0.55, y - s * 0.3), (x + s, y), (x + s * 0.55, y + s * 0.3)], fill=color)
    elif direccion == "sube":
        d.polygon([(x, y + s * 0.35), (x + s * 0.5, y - s * 0.4), (x + s, y + s * 0.35)], fill=color)
    elif direccion == "baja":
        d.polygon([(x, y - s * 0.35), (x + s * 0.5, y + s * 0.4), (x + s, y - s * 0.35)], fill=color)
    else:  # igual
        w = max(5, int(s * 0.16))
        d.line([(x + s * 0.1, y - s * 0.18), (x + s * 0.9, y - s * 0.18)], fill=color, width=w)
        d.line([(x + s * 0.1, y + s * 0.18), (x + s * 0.9, y + s * 0.18)], fill=color, width=w)


def pastilla(im, y, texto, alfa=1.0):
    """«Mándaselo a quien pesca contigo» con un móvil dibujado (como video.py)."""
    if alfa <= 0:
        return
    f = fuente("negrita", 42)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ancho, alto = int(44 + m.textlength(texto, font=f) + 60), 80
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=40, fill=NAVY + (240,), outline=CREMA + (255,), width=3)
    x0, y0 = 26, 18
    d.rounded_rectangle([x0, y0, x0 + 24, y0 + 44], radius=5, outline=OCRE, width=4)
    d.line([x0 + 30, y0 + 22, x0 + 44, y0 + 22], fill=OCRE, width=4)
    d.polygon([(x0 + 44, y0 + 14), (x0 + 52, y0 + 22), (x0 + 44, y0 + 30)], fill=OCRE)
    d.text((26 + 44 + 18, alto / 2), texto, font=f, fill=CREMA, anchor="lm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    im.paste(capa, (int((W - capa.width) / 2), int(y)), capa)


class Clip:
    """Lee los fotogramas del original en orden (un fotograma del original por
    fotograma del reel: velocidad real), ya escalados para cubrir el panel."""

    def __init__(self, fichero, inicio, centro):
        ruta = os.path.join(CLIPS_DIR, fichero)
        w0, h0 = map(int, subprocess.run(
            ["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "stream=width,height", "-of", "csv=p=0", ruta],
            check=True, capture_output=True, text=True).stdout.strip().split(","))
        esc = max(W / w0, PANEL_H / h0) * MARGEN
        self.w, self.h = int(w0 * esc) // 2 * 2, int(h0 * esc) // 2 * 2
        self.cw, self.ch = int(W * MARGEN) // 2 * 2, int(PANEL_H * MARGEN) // 2 * 2
        cy = int(min(max(0, centro * self.h - self.ch / 2), self.h - self.ch))
        self.p = subprocess.Popen(
            ["ffmpeg", "-v", "error", "-ss", str(inicio), "-i", ruta, "-vf",
             f"scale={self.w}:{self.h}:flags=bicubic,crop={self.cw}:{self.ch}:{(self.w - self.cw) // 2}:{cy}",
             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
        self.n, self.ultimo = -1, None

    def fotograma(self, k):
        while self.n < k:
            b = self.p.stdout.read(self.cw * self.ch * 3)
            if len(b) < self.cw * self.ch * 3:
                raise RuntimeError(f"el clip se acaba en el fotograma {self.n}: no se estira, acorta el tramo")
            self.ultimo = Image.frombytes("RGB", (self.cw, self.ch), b)
            self.n += 1
        return self.ultimo


class Reel:
    def __init__(self):
        self.clips = [Clip(f, ini, c) for (_, _, f, _, ini, c) in CLIPS]

    def cerrar(self):
        for c in self.clips:
            c.p.kill()
            c.p.wait()

    def tramo(self, t):
        for i, c in enumerate(CLIPS):
            if c[0] <= t < c[1] or i == len(CLIPS) - 1:
                return i, c

    def fondo(self, im, t):
        i, (t0, t1, _, lugar, _, _) = self.tramo(t)
        k = int(round((t - t0) * FPS))
        f = self.clips[i].fotograma(k)
        # Fondo de toda la pantalla: el mismo clip desenfocado y oscuro.
        bw = max(1, int(f.width / 14))
        peq = f.resize((bw, max(1, int(bw * H / W * 0.6))), Image.BILINEAR)
        fondo = peq.resize((W, H), Image.BILINEAR).filter(ImageFilter.GaussianBlur(6))
        im.paste(Image.blend(fondo, Image.new("RGB", (W, H), NAVY), 0.55))
        # Panel nítido con acercamiento lento continuo (nunca quieto).
        u = (t - t0) / max(0.1, t1 - t0)
        z = 1.0 + (MARGEN - 1.0) * u
        cw, ch = min(f.width, W * MARGEN / z), min(f.height, PANEL_H * MARGEN / z)
        ox, oy = (f.width - cw) / 2, (f.height - ch) / 2
        panel = f.resize((W, PANEL_H), Image.BICUBIC, box=(ox, oy, ox + cw, oy + ch))
        im.paste(panel, (0, PANEL_Y))
        d = ImageDraw.Draw(im, "RGBA")
        fl = fuente("negrita", 32)
        ancho = d.textlength(lugar, font=fl)
        d.rounded_rectangle([24, PANEL_Y + PANEL_H - 64, 24 + ancho + 40, PANEL_Y + PANEL_H - 16], radius=24, fill=NAVY + (200,))
        d.text((44, PANEL_Y + PANEL_H - 40), lugar, font=fl, fill=CREMA, anchor="lm")

    def gancho(self, im):
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 0, W, PANEL_Y], fill=NAVY + (215,))
        y = centrado(d, 300, GANCHO[0], fuente("titulo", 78), BLANCO)
        centrado(d, y + 4, GANCHO[1], fuente("titulo", 78), OCRE)

    def carta(self, im, t, y, alto, num, t0):
        """Carta que entra grande y se encoge con rebote a su tamaño; luego flota un poco."""
        dy = 3 * math.sin((t - t0) * 2.4)
        capa = Image.new("RGBA", (W - 60, alto), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        d.rounded_rectangle([0, 0, W - 61, alto - 1], radius=26, fill=NAVY + (232,), outline=OCRE + (255,), width=3)
        d.ellipse([22, 22, 82, 82], fill=OCRE)
        d.text((52, 52), num, font=fuente("titulo", 40), fill=NAVY, anchor="mm")
        alfa = min(1.0, max(0.0, (t - t0) / 0.15))
        return capa, (W / 2, y + dy + alto / 2, escala_entrada(t, t0), alfa)

    def punto(self, im, t, y, datos):
        t0, num, cond, especie, detalle = datos
        capa, pos = self.carta(im, t, y, 136, num, t0)
        d = ImageDraw.Draw(capa, "RGBA")
        d.text((104, 40), cond, font=fuente("negrita", 40), fill=BLANCO, anchor="lm")
        fl = fuente("titulo", 50)
        flecha(d, 104, 96, 40, "derecha", OCRE)
        d.text((158, 96), especie, font=fl, fill=OCRE, anchor="lm")
        x = 158 + d.textlength(especie, font=fl) + 20
        d.text((x, 98), detalle, font=fuente("normal", 32), fill=CREMA, anchor="lm")
        pegar_escalado(im, capa, *pos)

    def indice(self, im, t, y):
        capa, pos = self.carta(im, t, y, 196, "3", T_INDICE)
        d = ImageDraw.Draw(capa, "RGBA")
        d.text((104, 46), INDICE, font=fuente("negrita", 40), fill=BLANCO, anchor="lm")
        # Fichas de una en una (0,3 s), cada una con su flecha dibujada.
        x = 30
        fn = fuente("titulo", 38)
        tarde = []
        for j, (nombre, dir_) in enumerate(FICHAS):
            tj = T_INDICE + 0.5 + 0.3 * j
            col = {"sube": VERDE, "baja": CORAL, "igual": GRIS}[dir_]
            ancho = int(d.textlength(nombre, font=fn)) + 84
            if t >= tj:
                ficha = Image.new("RGBA", (ancho + 2, 66), (0, 0, 0, 0))
                df = ImageDraw.Draw(ficha, "RGBA")
                df.rounded_rectangle([0, 0, ancho, 64], radius=32, fill=col + (60,), outline=col + (255,), width=3)
                df.text((20, 32), nombre, font=fn, fill=BLANCO, anchor="lm")
                flecha(df, ancho - 52, 32, 34, dir_, col)
                # Sobre la carta (que no recorta): cada ficha entra a 1,6x y se encoge con rebote.
                tarde.append((ficha, x + ancho / 2, 136, escala_entrada(t, tj), min(1.0, (t - tj) / 0.15)))
            x += ancho + 14
        cx, cy, esc, alfa = pos
        pegar_escalado(im, capa, *pos)
        x0, y0 = cx - capa.width / 2, cy - capa.height / 2
        for ficha, fx, fy, e, a in tarde:
            pegar_escalado(im, ficha, x0 + fx, y0 + fy, e * esc, a * alfa)
        a = int(255 * suave((t - T_INDICE - 1.2) / 0.4))
        if a:
            dd = ImageDraw.Draw(im, "RGBA")
            dd.text((W / 2, y + 222), LETRA_PEQUENA, font=fuente("normal", 28), fill=CREMA + (a,), anchor="mm")

    def cierre(self, im, t):
        p = suave((t - T_CIERRE) / 0.25)
        velo = Image.new("RGBA", (W, H), COBALTO + (int(236 * p),))
        im.paste(velo, (0, 0), velo)
        d = ImageDraw.Draw(im, "RGBA")
        a = int(255 * p)
        y0 = 560 + 30 * (1 - p)
        y = centrado(d, y0, "Guárdalo para el", fuente("titulo", 86), BLANCO + (a,))
        centrado(d, y, "próximo temporal", fuente("titulo", 86), OCRE + (a,))
        esc = 1 + 0.03 * math.sin((t - T_CIERRE) * 6)
        bw, bh = 660 * esc, 110 * esc
        d.rounded_rectangle([W / 2 - bw / 2, 860 - bh / 2 + 55, W / 2 + bw / 2, 860 + bh / 2 + 55], radius=55, fill=OCRE + (a,))
        d.text((W / 2, 915), "Enlace en la bio", font=fuente("titulo", 62), fill=NAVY + (a,), anchor="mm")
        d.text((W / 2, 1030), "costaviva.org", font=fuente("negrita", 44), fill=CREMA + (a,), anchor="mm")

    def fotograma(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        self.fondo(im, t)
        self.gancho(im)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        pastilla(im, PASTILLA_Y, "Mándaselo a quien pesca contigo", k)
        for j, pt in enumerate(PUNTOS):
            if t >= pt[0]:
                self.punto(im, t, CARTAS_Y + j * 148, pt)
        if t >= T_INDICE:
            self.indice(im, t, CARTAS_Y + 2 * 148)
        if t >= T_CIERRE:
            self.cierre(im, t)
        return im


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    reel = Reel()
    if os.environ.get("SOLO"):
        for t in sorted(map(float, os.environ["SOLO"].split(","))):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        reel.cerrar()
        return
    wav = os.path.join(sal, "musica.wav")
    # ACE-Step: una pista propia (ánimo «temporal»); si no puede, la sintetizada «pesca».
    info = musica.guardar(wav, DUR, 7, "pesca", reel=os.environ.get("REEL_ID", "reel-temporal-es-despues"), animo="temporal",
                          cierre=DUR - T_CIERRE)
    print("musica:", info, file=sys.stderr)
    mp4 = os.path.join(sal, "despues-temporal.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-map_metadata", "-1", "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    reel.cerrar()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=8x4",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "despues-temporal-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
