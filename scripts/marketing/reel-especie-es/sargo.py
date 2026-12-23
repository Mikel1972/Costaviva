"""Reel ES «SARGO: algunos machos acaban siendo hembras» (2026-12-23, @costavivaapp). Sin IA.

Curiosidad de especie (el formato que más funciona en los Shorts de pesca:
dato sorprendente con el nombre en mayúsculas) y, después, cómo lo busca
nuestro índice en el norte y en el Mediterráneo, LOS DOS A LA VEZ sobre un
mapa de España (Mikel: denso a propósito, «eso puede generar necesidad de
verlo dos veces»). 18 s. Perenne: sin fechas ni días de la semana.

Datos (verificados, CLAUDE.md «Reel del sargo en invierno»):
- Hermafroditismo: Mouine et al. (2007), «The reproductive biology of
  Diplodus sargus sargus in the Gulf of Tunis», Scientia Marina 71(3):
  461-469 (CSIC), doi 10.3989/scimar.2007.71n3461: «rudimentary hermaphrodite
  with partial protandry»; «transformation of some protandrous males into
  secondary postmature females»; «the females dominate the larger size
  classes». Es el sargo del Mediterráneo (D. s. sargus): el reel lo dice.
- Norte / Mediterráneo: SOLO las reglas del índice. De la ficha `sargo` de
  assets/datos/especies.json (iguales en las dos costas): sustrato roca;
  oleaje óptimo 0,5-1,5 m («come en la rompiente removida»); turbidez
  «turbia» +0,6 y «muy turbia» −0,5; luz alba +1. De reglas_por_defecto:
  marea subiendo +1, escalada con el rango local frente a 2,5 m e ignorada
  por debajo del 25 % (el Mediterráneo): es la única diferencia por región
  que tiene el índice, y el mapa no afirma ninguna otra.
Costa: assets/datos/tierra/es.geojson (© OpenStreetMap contributors, ODbL).
Foto: Diego Delso, CC BY-SA 4.0, Wikimedia Commons (datos/especies-fotos.json).
Música propia (musica.py, «pesca»).

Uso: python sargo.py SALIDA_DIR  → SALIDA_DIR/sargo.mp4 y sargo-hoja.jpg (2 fps).
"""
import json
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

W, H, FPS = 1080, 1920, 30
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
TURQUESA = (64, 200, 214)
L = comun.letras()

# Tiempos (s)
T_LINEA1, T_LINEA2 = 0.9, 2.3   # las dos líneas del hermafroditismo
COMPARTIR = (1.0, 4.8)          # pastilla «Mándaselo…»
T_MAPA = 5.0                    # mapa de España con norte y Mediterráneo
T_NORTE, T_MED = 5.4, 5.6       # los dos rótulos, casi a la vez (≤ 0,3 s)
T_CIERRE = 16.2                 # tarjeta quieta (≤ 2 s)
DUR = 18.0

CREDITO_FOTO = "Foto: Diego Delso, CC BY-SA 4.0, Wikimedia Commons"
CREDITO_DATO = "Estudio: Mouine et al. 2007, Scientia Marina (CSIC) · golfo de Túnez"
# Rótulos del mapa: solo reglas del índice (ver la cabecera).
NORTE = ("NORTE", "Cantábrico y Atlántico",
         ["Amanecer + marea subiendo", "Roca y espuma, ola de 0,5 a 1,5 m", "Agua algo turbia"])
MED = ("MEDITERRÁNEO", "",
       ["Amanecer + algo de mar (0,5–1,5 m)", "Roca y agua algo turbia", "La marea no cuenta"])
# Cebos de la ficha `sargo` (campo cebos, modalidad costa; gusana, lapa y
# cangrejo con fuente del Gobierno Vasco, mejillón heurística experta). La ficha
# no los separa por región: una sola línea para las dos costas.
CEBOS = "Cebo: gusana · lapa · mejillón · cangrejo"
# Encuadre del mapa (península y Baleares).
LON0, LON1, LAT0, LAT1 = -10.2, 4.6, 35.6, 44.2
MAPA_Y0, MAPA_H = 612, 820


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], tam)


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def aparece(t, t0, dur=0.35):
    return suave((t - t0) / dur)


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


def es_norte(lon, lat):
    """Costa atlántica (marea que cuenta) o mediterránea, por el Estrecho."""
    return lon < -5.6 or lat > 42.9


class Mapa:
    def __init__(self):
        g = json.load(open(os.path.join(RAIZ, "assets", "datos", "tierra", "es.geojson")))
        self.anillos = []
        for f in g["features"]:
            geo = f["geometry"]
            polis = geo["coordinates"] if geo["type"] == "MultiPolygon" else [geo["coordinates"]]
            for poli in polis:
                r = poli[0]
                if any(LON0 < x < LON1 and LAT0 < y < LAT1 for x, y in r):
                    # África (llega muy al sur) se dibuja, pero su costa no se colorea.
                    self.anillos.append((r, min(y for _, y in r) > 35.0))

    def px(self, lon, lat, esc=1.0):
        # Equirectangular con cos(40°), centrado en el hueco del mapa.
        k = math.cos(math.radians(40))
        ancho = (LON1 - LON0) * k
        alto = LAT1 - LAT0
        s = min(W / ancho, MAPA_H / alto) * esc
        cx, cy = (LON0 + LON1) / 2, (LAT0 + LAT1) / 2
        return W / 2 + (lon - cx) * k * s, MAPA_Y0 + MAPA_H / 2 - (lat - cy) * s

    def render(self, im, t):
        capa = Image.new("RGB", (W, MAPA_H), im.getpixel((0, MAPA_Y0)))
        self._dibujar(capa, t)
        im.paste(capa, (0, MAPA_Y0))

    def _dibujar(self, im, t):
        d = ImageDraw.Draw(im, "RGBA")
        esc = 1.0 + 0.03 * suave((t - T_MAPA) / (T_CIERRE - T_MAPA))
        k = aparece(t, T_MAPA + 0.1, 0.5)
        for r, _ in self.anillos:
            pts = [(a, b - MAPA_Y0) for a, b in (self.px(x, y, esc) for x, y in r)]
            if len(pts) > 2:
                d.polygon(pts, fill=CREMA)
        # Costa coloreada: ocre el norte (la marea cuenta), turquesa el Mediterráneo.
        for r, colorear in self.anillos:
            if not colorear:
                continue
            for (x0, y0), (x1, y1) in zip(r, r[1:]):
                if not (LON0 < x0 < LON1 and LAT0 < y0 < LAT1):
                    continue
                if not (-9.5 < x0 < 4.5 and 35.9 < y0 < 43.9):
                    continue
                if (-1.8 < x0 < 0 and y0 > 43.36) or (x0 > 3.1 and y0 > 42.45):
                    continue  # costa de Francia
                c = OCRE if es_norte(x0, y0) else TURQUESA
                (a0, b0), (a1, b1) = self.px(x0, y0, esc), self.px(x1, y1, esc)
                d.line([(a0, b0 - MAPA_Y0), (a1, b1 - MAPA_Y0)], fill=c + (int(255 * k),), width=7)
        return esc


def rotulo(im, caja, titulo, sub, lineas, color, a):
    if a <= 0:
        return
    d = ImageDraw.Draw(im, "RGBA")
    x0, y0, x1, y1 = caja
    d.rounded_rectangle(caja, radius=26, fill=NAVY + (int(238 * a),), outline=color + (int(255 * a),), width=5)
    al = int(255 * a)
    y = y0 + 22
    ft = fuente("titulo", 54)
    d.text((x0 + 30, y), titulo, font=ft, fill=color + (al,), anchor="lt")
    if sub:
        d.text((x0 + 48 + d.textlength(titulo, font=ft), y + 18), sub, font=fuente("negrita", 34),
               fill=CREMA + (al,), anchor="lt")
    y += 76
    for ln in lineas:
        d.text((x0 + 30, y), ln, font=fuente("negrita", 44), fill=BLANCO + (al,), anchor="lt")
        y += 56


class Reel:
    def __init__(self, foto):
        self.foto = foto
        self.mapa = Mapa()

    def banda(self, im, titulo, sub, alto=430, tam=92):
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, alto], fill=NAVY)
        y = centrado(d, 70, titulo, fuente("titulo", tam), BLANCO, inter=1.04)
        centrado(d, y + 18, sub, fuente("negrita", 42), OCRE)

    def pez(self, im, t, y0=430, alto=760):
        esc = (alto / self.foto.height) * (1.02 + 0.015 * t)
        fw, fh = int(self.foto.width * esc), int(self.foto.height * esc)
        f = self.foto.resize((fw, fh), Image.LANCZOS)
        cx = min(max(fw * (0.52 - 0.004 * t), W / 2), fw - W / 2)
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
        if t >= T_MAPA:
            return self.vista_mapa(t)
        im = Image.new("RGB", (W, H), NAVY)
        self.pez(im, t)
        d = ImageDraw.Draw(im, "RGBA")
        self.banda(im, "SARGO: algunos machos acaban siendo hembras", "Diplodus sargus · Mediterráneo")
        y = 1240
        if t > T_LINEA1:
            a = int(255 * aparece(t, T_LINEA1))
            y = centrado(d, y, "Es hermafrodita: parte de los machos se transforman en hembras al crecer.",
                         fuente("titulo", 64), BLANCO + (a,), ancho=W - 120)
        if t > T_LINEA2:
            a = int(255 * aparece(t, T_LINEA2))
            centrado(d, y + 30, "Por eso, entre los sargos grandes dominan las hembras.", fuente("negrita", 54),
                     OCRE + (a,), ancho=W - 140)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        pastilla(im, 452, "Mándaselo a quien pesca contigo", k)
        d.text((W / 2, H - 120), CREDITO_DATO, font=fuente("normal", 30), fill=CREMA, anchor="mm")
        return im

    def vista_mapa(self, t):
        im = Image.new("RGB", (W, H), (16, 44, 92))
        self.mapa.render(im, t)
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 0, W, 300], fill=NAVY)
        y = centrado(d, 46, "En invierno, búscalo así", fuente("titulo", 84), BLANCO, inter=1.04)
        centrado(d, y + 10, "según nuestro índice para el sargo", fuente("negrita", 44), OCRE)
        # Norte arriba (sobre el Cantábrico), Mediterráneo abajo (bajo la costa sur y este).
        rotulo(im, (40, 320, W - 40, 600), *NORTE, OCRE, aparece(t, T_NORTE))
        rotulo(im, (40, 1440, W - 40, 1720), *MED, TURQUESA, aparece(t, T_MED))
        # Líneas guía de cada rótulo a su costa.
        a = int(255 * aparece(t, T_MED))
        if a:
            xn, yn = self.mapa.px(-4.5, 43.45)
            d.line([(xn, 600), (xn, yn)], fill=OCRE + (a,), width=5)
            d.ellipse([xn - 12, yn - 12, xn + 12, yn + 12], fill=OCRE + (a,))
            xm, ym = self.mapa.px(-0.35, 39.4)
            d.line([(xm + 30, 1440), (xm + 30, ym), (xm, ym)], fill=TURQUESA + (a,), width=5)
            d.ellipse([xm - 12, ym - 12, xm + 12, ym + 12], fill=TURQUESA + (a,))
        a = int(255 * aparece(t, T_MED))
        if a:
            d.rounded_rectangle([40, 1740, W - 40, 1820], radius=40, fill=OCRE + (a,))
            d.text((W / 2, 1780), CEBOS, font=fuente("titulo", 46), fill=NAVY + (a,), anchor="mm")
        d.text((W / 2, H - 62), "Mismas reglas en las dos costas, salvo la marea · Costa: © OpenStreetMap",
               font=fuente("normal", 26), fill=CREMA, anchor="mm")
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
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=8x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "sargo-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
