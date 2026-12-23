"""Reel ES «SARGO: algunos machos acaban siendo hembras» (2026-12-23, @costavivaapp). Sin IA.

Curiosidad de especie (el formato que más funciona en los Shorts de pesca:
dato sorprendente con el nombre en mayúsculas) y, después, cómo lo busca
nuestro índice. Perenne: sin fechas ni días de la semana.

Datos (verificados, CLAUDE.md «Reel del sargo en invierno»):
- Hermafroditismo: Mouine et al. (2007), «The reproductive biology of
  Diplodus sargus sargus in the Gulf of Tunis», Scientia Marina 71(3):
  461-469 (CSIC), doi 10.3989/scimar.2007.71n3461: «rudimentary hermaphrodite
  with partial protandry»; «transformation of some protandrous males into
  secondary postmature females»; «the females dominate the larger size
  classes»; «Spawning occurs in spring (March to May), as the water
  temperature rises from 15 to 18 °C, just after the winter minimum».
  Es el sargo del Mediterráneo (D. s. sargus); en el Atlántico norte
  (D. s. cadenati) el mismo artículo lo explica de otra forma: el reel dice
  «en el Mediterráneo».
- Cómo lo busca el índice: reglas de la ficha `sargo` de
  assets/datos/especies.json (sustrato roca; oleaje óptimo 0,5-1,5 m;
  turbidez «turbia» +0,6 y «muy turbia» −0,5; luz alba +1) y la marea de
  reglas_por_defecto (subiendo +1; no cuenta en el Mediterráneo).
Foto: Diego Delso, CC BY-SA 4.0, Wikimedia Commons (datos/especies-fotos.json).
Fondo de rocas y espuma dibujado aquí (sin IA). Música propia (musica.py, «pesca»).

Uso: python sargo.py SALIDA_DIR  → SALIDA_DIR/sargo.mp4 y sargo-hoja.jpg (2 fps).
"""
import math
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 30
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
L = comun.letras()

# Tiempos (s)
T_FREZA = 7.2      # segundo dato: la freza tras el invierno
T_INDICE = 10.8    # «En invierno, búscalo…» según nuestro índice
T_CIERRE = 18.9    # tarjeta quieta (≤ 2 s)
DUR = 20.7
COMPARTIR = (1.4, 5.6)

CREDITO_FOTO = "Foto: Diego Delso, CC BY-SA 4.0, Wikimedia Commons"
CREDITO_DATO = "Mouine et al. 2007, Scientia Marina (CSIC)"
FILAS = [  # (cuándo aparece, título, detalle) — reglas de la ficha `sargo`
    (11.6, "Fondo de roca", "Si el fondo del spot no es roca, el índice lo baja"),
    (12.9, "Algo de ola: 0,5 – 1,5 m", "Come en la rompiente removida"),
    (14.2, "Agua algo turbia, con espuma", "Le sube la nota · muy turbia, se la baja"),
    (15.5, "Al amanecer", "Su mejor franja de luz"),
    (16.8, "Marea subiendo", "En el Cantábrico y el Atlántico (no en el Mediterráneo)"),
]


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], tam)


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def centrado(d, y, texto, f, color, ancho=W - 100, inter=1.12):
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


def pastilla(im, y, texto, alfa=1.0):
    """«Mándaselo a quien pesca contigo» con un móvil dibujado (como video.py)."""
    if alfa <= 0:
        return
    f = fuente("negrita", 42)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ic = 44
    ancho, alto = int(ic + m.textlength(texto, font=f) + 60), 80
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=40, fill=NAVY + (240,), outline=CREMA + (255,), width=3)
    x0, y0 = 26, 18
    d.rounded_rectangle([x0, y0, x0 + 24, y0 + 44], radius=5, outline=OCRE, width=4)
    d.line([x0 + 30, y0 + 22, x0 + 44, y0 + 22], fill=OCRE, width=4)
    d.polygon([(x0 + 44, y0 + 14), (x0 + 52, y0 + 22), (x0 + 44, y0 + 30)], fill=OCRE)
    d.text((26 + ic + 18, alto / 2), texto, font=f, fill=CREMA, anchor="lm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    im.paste(capa, (int((W - capa.width) / 2), int(y)), capa)


def aparece(t, t0, dur=0.35):
    return suave((t - t0) / dur)


class Escena:
    """Rocas y espuma dibujadas (sin IA): la rompiente donde come el sargo."""

    def __init__(self):
        rng = np.random.default_rng(7)
        self.rocas = []
        for cx, cy, r in ((120, 1710, 260), (420, 1790, 210), (760, 1730, 280), (1010, 1820, 220),
                          (300, 1600, 150), (880, 1590, 140)):
            n = 11
            pts = []
            for k in range(n):
                a = math.pi * (1 + k / (n - 1))  # media luna hacia arriba
                rr = r * (0.75 + 0.35 * rng.random())
                pts.append((cx + rr * math.cos(a), cy + rr * 0.8 * math.sin(a)))
            pts += [(cx + r, H + 10), (cx - r, H + 10)]
            self.rocas.append(pts)
        self.espuma = [(rng.random() * W, 1380 + rng.random() * 260, 6 + rng.random() * 18, rng.random() * 6.28)
                       for _ in range(140)]
        g = np.linspace(0, 1, H)[:, None]
        fondo = (np.array(NAVY, np.float32) * (1 - g * 0.5) + np.array((22, 70, 110), np.float32) * g * 0.5)
        self.fondo = Image.fromarray(np.repeat(fondo[:, None, :], W, 1).squeeze().astype(np.uint8))

    def render(self, t):
        im = self.fondo.copy()
        d = ImageDraw.Draw(im, "RGBA")
        # Olas que avanzan hacia las rocas.
        for k in range(7):
            y = 1300 + k * 55 + 18 * math.sin(t * 1.6 + k)
            pts = [(x, y + 14 * math.sin(x / 90 + t * 2.2 + k * 0.7)) for x in range(-20, W + 40, 30)]
            d.line(pts, fill=(170, 205, 225, 60 + k * 18), width=5)
        # Espuma que sube y baja en la rompiente.
        for x, y, r, f in self.espuma:
            yy = y + 30 * math.sin(t * 2.0 + f)
            rr = r * (0.7 + 0.3 * math.sin(t * 3 + f))
            d.ellipse([x - rr, yy - rr * 0.6, x + rr, yy + rr * 0.6], fill=(240, 246, 250, 150))
        for pts in self.rocas:
            d.polygon(pts, fill=(38, 44, 52, 255))
            d.line(pts[: len(pts) - 2], fill=(92, 100, 110, 255), width=6)
        return im.filter(ImageFilter.GaussianBlur(0.6))


class Reel:
    def __init__(self, foto):
        self.foto = foto
        self.escena = Escena()

    def banda(self, im, titulo, sub, alto=430, tam=92):
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, alto], fill=NAVY)
        y = centrado(d, 70, titulo, fuente("titulo", tam), BLANCO, inter=1.04)
        centrado(d, y + 18, sub, fuente("negrita", 42), OCRE)

    def pez(self, im, t, y0=430, alto=760):
        # Foto con zoom lento desde el fotograma 0.
        esc = (alto / self.foto.height) * (1.02 + 0.012 * t)
        fw, fh = int(self.foto.width * esc), int(self.foto.height * esc)
        f = self.foto.resize((fw, fh), Image.LANCZOS)
        cx = fw * (0.52 - 0.004 * t)
        cx = min(max(cx, W / 2), fw - W / 2)
        cy = fh / 2
        im.paste(f.crop((int(cx - W / 2), int(cy - alto / 2), int(cx + W / 2), int(cy + alto / 2))), (0, y0))
        d = ImageDraw.Draw(im, "RGBA")
        f24 = fuente("normal", 26)
        w = d.textlength(CREDITO_FOTO, font=f24)
        d.rectangle([W - w - 36, y0 + alto - 44, W, y0 + alto], fill=(0, 0, 0, 140))
        d.text((W - 18, y0 + alto - 22), CREDITO_FOTO, font=f24, fill=CREMA, anchor="rm")

    def fotograma(self, t):
        if t >= T_CIERRE:
            return self.cierre()
        im = Image.new("RGB", (W, H), NAVY)
        if t < T_INDICE:
            self.pez(im, t)
            d = ImageDraw.Draw(im, "RGBA")
            if t < T_FREZA:
                self.banda(im, "SARGO: algunos machos acaban siendo hembras", "Diplodus sargus · Mediterráneo")
                y = 1250
                if t > 2.0:
                    a = int(255 * aparece(t, 2.0))
                    y = centrado(d, y, "Es hermafrodita: parte de los machos se transforman en hembras al crecer.", fuente("titulo", 64),
                                 BLANCO + (a,), ancho=W - 130)
                if t > 3.8:
                    a = int(255 * aparece(t, 3.8))
                    centrado(d, y + 30, "Por eso, entre los sargos grandes dominan las hembras.",
                             fuente("negrita", 52), OCRE + (a,), ancho=W - 150)
                k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
                pastilla(im, 452, "Mándaselo a quien pesca contigo", k)
            else:
                self.banda(im, "En invierno ya se prepara", "para frezar en primavera")
                y = 1250
                a = int(255 * aparece(t, T_FREZA + 0.2))
                y = centrado(d, y, "Freza cuando el agua sube de 15 a 18 °C, justo después del mínimo del invierno.",
                             fuente("titulo", 60), BLANCO + (a,), ancho=W - 130)
                if t > T_FREZA + 1.4:
                    a = int(255 * aparece(t, T_FREZA + 1.4))
                    centrado(d, y + 26, "Madura con unos 21 cm, hacia los 4 años", fuente("negrita", 50), OCRE + (a,),
                             ancho=W - 150)
            d.text((W / 2, H - 150), "Estudio: " + CREDITO_DATO + " · golfo de Túnez", font=fuente("normal", 30),
                   fill=CREMA, anchor="mm")
            return im
        return self.indice(t)

    def indice(self, t):
        im = self.escena.render(t)
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 0, W, 400], fill=NAVY)
        k = aparece(t, T_INDICE, 0.3)
        y = centrado(d, 70 - 20 * (1 - k), "En invierno, búscalo así:", fuente("titulo", 84), BLANCO, inter=1.04)
        centrado(d, y + 14, "según nuestro índice para el sargo", fuente("negrita", 46), OCRE)
        y = 440
        for t0, tit, det in FILAS:
            if t < t0:
                break
            a = aparece(t, t0)
            dx = int(60 * (1 - a))
            d.rounded_rectangle([60 + dx, y, W - 60 + dx, y + 168], radius=26, fill=NAVY + (int(228 * a),),
                                outline=OCRE + (int(255 * a),), width=3)
            # marca ✓ dibujada
            cx, cy = 128 + dx, y + 84
            d.ellipse([cx - 34, cy - 34, cx + 34, cy + 34], fill=OCRE + (int(255 * a),))
            d.line([(cx - 16, cy + 2), (cx - 4, cy + 15), (cx + 18, cy - 13)], fill=NAVY + (int(255 * a),), width=8)
            d.text((190 + dx, y + 56), tit, font=fuente("titulo", 54), fill=BLANCO + (int(255 * a),), anchor="lm")
            d.text((190 + dx, y + 120), det, font=fuente("normal", 33), fill=CREMA + (int(255 * a),), anchor="lm")
            y += 186
        d.text((W / 2, H - 70), "Reglas de la ficha del sargo en Costaviva", font=fuente("normal", 28),
               fill=CREMA, anchor="mm")
        return im

    def cierre(self):
        im = Image.new("RGB", (W, H), COBALTO)
        d = ImageDraw.Draw(im)
        centrado(d, 560, "Guárdalo para tu", fuente("titulo", 86), BLANCO)
        centrado(d, 660, "próxima salida", fuente("titulo", 86), OCRE)
        d.rounded_rectangle([210, 860, W - 210, 970], radius=55, fill=OCRE)
        d.text((W / 2, 915), "Enlace en la bio", font=fuente("titulo", 62), fill=NAVY, anchor="mm")
        centrado(d, 1020, "costaviva.org · 14 días gratis, sin tarjeta", fuente("negrita", 42), CREMA)
        pastilla(im, 1130, "Mándaselo a quien pesca contigo")
        return im


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    foto = Image.open(os.path.join(RAIZ, "assets", "img", "especies", "sargo.webp")).convert("RGB")
    reel = Reel(foto)
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    musica.guardar(wav, DUR, 11, "pesca")
    mp4 = os.path.join(sal, "sargo.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    cierre = None
    for i in range(int(round(DUR * FPS))):
        t = i / FPS
        if t >= T_CIERRE:
            cierre = cierre or reel.cierre().tobytes()
            p.stdin.write(cierre)
        else:
            p.stdin.write(reel.fotograma(t).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=8x6",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "sargo-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
