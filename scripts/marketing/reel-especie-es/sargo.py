"""Reel ES «SARGO: algunos machos acaban siendo hembras» (2026-12-23, @costavivaapp). Sin IA.

Curiosidad de especie (el formato que más funciona en los Shorts de pesca:
dato sorprendente con el nombre en mayúsculas) y, después, cómo lo busca
nuestro índice en el norte y en el Mediterráneo, LOS DOS A LA VEZ sobre un
mapa de España (Mikel: denso a propósito, «eso puede generar necesidad de
verlo dos veces»). 13,4 s. Perenne: sin fechas ni días de la semana.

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
Vídeo: «Diplodus sargus.ogv», EsMynt (Cambrils Club Natació), CC BY-SA 4.0,
Wikimedia Commons (clips/especies/commons-sargo-el-cavet.licencia.json).
Música: pista propia de ACE-Step (musica-ace/ace.py) o, si no puede, la sintetizada «pesca».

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

# Tiempos (s). Lo mínimo que deja la regla de lectura (0,3 s por palabra):
# línea 1, 12 palabras, 4 s a la vista; línea 2, 9 palabras, 2,8 s. El mapa
# va denso a propósito (se vuelve a ver): todo aparece en ~3 s escalonado y
# queda 4,2 s junto antes del cierre (Mikel: «3 segundos más el mapa»). Siempre hay movimiento (Mikel: «parecía
# que se quedaba en pausa»).
T_LINEA1, T_LINEA2 = 0.4, 1.6   # las dos líneas del hermafroditismo
COMPARTIR = (0.6, 4.1)          # pastilla «Mándaselo…»
T_MAPA = 4.4                    # mapa de España con norte y Mediterráneo
T_NORTE = (4.6, 4.9, 5.2, 5.5)  # caja y sus tres líneas, una a una
T_MED = (5.8, 6.1, 6.4, 6.7)
T_CEBO = 7.0
T_PREGUNTA = 7.5                # «¿Qué cebo os va mejor?» para los comentarios
T_CIERRE = 11.6                 # tarjeta quieta (≤ 1,8 s); mapa 3 s más (Mikel)
DUR = 13.4

CLIP = os.path.join(RAIZ, "scripts", "marketing", "clips", "especies", "commons-sargo-el-cavet.mp4")
CREDITO_FOTO = "Vídeo: EsMynt (Cambrils Club Natació), CC BY-SA 4.0, Wikimedia Commons"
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


def rebote(p):
    """0→1 con un poco de rebote al final (back-out)."""
    p = min(1.0, max(0.0, p))
    c = 1.9
    return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2


# Rutas (lon, lat) mar adentro por donde nadan los sargos dibujados: decoración,
# NO son spots ni datos de presencia.
RUTA_NORTE = [(-9.5, 43.3), (-8.4, 43.75), (-7.0, 43.85), (-5.6, 43.75), (-4.0, 43.65), (-2.4, 43.6)]
RUTA_OESTE = [(-9.75, 41.2), (-9.75, 42.2), (-9.7, 43.0)]
RUTA_MED = [(-4.8, 36.35), (-3.0, 36.6), (-1.6, 36.85), (-0.4, 37.6), (0.25, 38.7), (0.3, 39.6), (1.1, 40.7),
            (2.5, 41.35), (3.35, 41.95)]


def punto_ruta(ruta, u):
    """Punto y rumbo a la fracción u (0-1) de la ruta."""
    tramos = [math.dist(a, b) for a, b in zip(ruta, ruta[1:])]
    total = sum(tramos)
    x = (u % 1.0) * total
    for (a, b), l in zip(zip(ruta, ruta[1:]), tramos):
        if x <= l:
            k = x / l
            return (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k), math.atan2(b[1] - a[1], b[0] - a[0])
        x -= l
    return ruta[-1], 0.0


def icono_sargo(tam=46):
    """Silueta de sargo dibujada (cuerpo plateado, rayas, mancha negra en la cola)."""
    im = Image.new("RGBA", (tam * 2, tam), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    cx, cy = tam * 0.95, tam / 2
    d.polygon([(cx - tam * 0.62, cy), (cx - tam * 0.98, cy - tam * 0.34), (cx - tam * 0.98, cy + tam * 0.34)],
              fill=(205, 214, 224, 255))
    d.ellipse([cx - tam * 0.7, cy - tam * 0.36, cx + tam * 0.72, cy + tam * 0.36], fill=(222, 230, 238, 255),
              outline=(60, 70, 85, 255), width=2)
    for k in (-0.3, -0.05, 0.2, 0.45):
        x = cx + tam * k
        d.line([(x, cy - tam * 0.3), (x, cy + tam * 0.3)], fill=(70, 80, 95, 200), width=3)
    d.ellipse([cx - tam * 0.66, cy - tam * 0.1, cx - tam * 0.46, cy + tam * 0.1], fill=(15, 15, 20, 255))
    d.ellipse([cx + tam * 0.42, cy - tam * 0.12, cx + tam * 0.56, cy + tam * 0.02], fill=(20, 20, 25, 255))
    return im


class Mapa:
    def __init__(self):
        import random
        g = json.load(open(os.path.join(RAIZ, "assets", "datos", "tierra", "es.geojson")))
        self.anillos = []
        for f in g["features"]:
            geo = f["geometry"]
            polis = geo["coordinates"] if geo["type"] == "MultiPolygon" else [geo["coordinates"]]
            for poli in polis:
                r = poli[0]
                if any(LON0 - 3 < x < LON1 + 3 and LAT0 - 3 < y < LAT1 + 3 for x, y in r):
                    # África (llega muy al sur) se dibuja, pero su costa no se colorea.
                    self.anillos.append((r, min(y for _, y in r) > 35.0))
        # Tramos de costa de España/Portugal coloreados (ocre norte, turquesa Mediterráneo).
        self.tramos = {OCRE: [], TURQUESA: []}
        for r, colorear in self.anillos:
            if not colorear:
                continue
            for (x0, y0), (x1, y1) in zip(r, r[1:]):
                if not (-9.6 < x0 < 4.5 and 35.9 < y0 < 43.9):
                    continue
                if (-1.8 < x0 < 0 and y0 > 43.36) or (x0 > 3.1 and y0 > 42.45):
                    continue  # costa de Francia
                self.tramos[OCRE if es_norte(x0, y0) else TURQUESA].append(((x0, y0), (x1, y1)))
        rnd = random.Random(5)
        todos = self.tramos[OCRE] + self.tramos[TURQUESA]
        self.chispas = [(rnd.choice(todos)[0], rnd.random() * 6.28) for _ in range(70)]
        self.olas = [(rnd.random() * (W + 300), rnd.random() * MAPA_H, 40 + rnd.random() * 70, rnd.random() * 6.28,
                      0.6 + rnd.random() * 0.8) for _ in range(170)]
        self.pez = icono_sargo()
        # Peces: (ruta, fase, velocidad en vueltas/s)
        self.peces = [(RUTA_NORTE, 0.05, 0.10), (RUTA_NORTE, 0.45, 0.10), (RUTA_NORTE, 0.8, 0.09),
                      (RUTA_OESTE, 0.3, 0.16), (RUTA_MED, 0.1, 0.06), (RUTA_MED, 0.35, 0.065),
                      (RUTA_MED, 0.62, 0.06), (RUTA_MED, 0.85, 0.055)]
        mar = Image.new("RGB", (1, MAPA_H))
        for yy in range(MAPA_H):
            k = yy / MAPA_H
            mar.putpixel((0, yy), (int(14 + 10 * k), int(52 + 30 * k), int(104 + 40 * k)))
        self.mar = mar.resize((W, MAPA_H))
        tierra = Image.new("RGB", (1, MAPA_H))
        for yy in range(MAPA_H):
            k = yy / MAPA_H
            tierra.putpixel((0, yy), (int(246 - 6 * k), int(228 - 22 * k), int(188 - 34 * k)))
        self.tierra = tierra.resize((W, MAPA_H))
        self.cam = (1.0, 0.0, 0.0)

    def camara(self, t):
        # Acercamiento y deriva lentos y continuos durante todo el mapa (Ken Burns).
        u = max(0.0, (t - T_MAPA) / (T_CIERRE - T_MAPA))
        self.cam = (1.0 + 0.08 * u, -26 * u, 34 + 6 * u)

    def px(self, lon, lat):
        esc, dx, dy = self.cam
        k = math.cos(math.radians(40))
        s = min(W / ((LON1 - LON0) * k), MAPA_H / (LAT1 - LAT0)) * esc
        cx, cy = (LON0 + LON1) / 2, (LAT0 + LAT1) / 2
        return W / 2 + (lon - cx) * k * s + dx, MAPA_Y0 + MAPA_H / 2 - (lat - cy) * s + dy

    def render(self, im, t):
        from PIL import ImageChops, ImageFilter
        self.camara(t)
        loc = lambda lon, lat: (lambda p: (p[0], p[1] - MAPA_Y0))(self.px(lon, lat))  # noqa: E731
        capa = self.mar.copy()
        d = ImageDraw.Draw(capa, "RGBA")
        # Mar que se mueve: estelas onduladas que avanzan y brillan.
        for x, y, l, f, v in self.olas:
            xx = (x - t * 60 * v) % (W + 300) - 150
            yy = y + 6 * math.sin(t * 1.7 + f)
            a = int(40 + 45 * (0.5 + 0.5 * math.sin(t * 2.3 + f)))
            pts = [(xx + i * l / 6, yy + 5 * math.sin(i * 0.9 + t * 3 + f)) for i in range(7)]
            d.line(pts, fill=(150, 205, 235, a), width=3)
        # Tierra cálida con relieve suave (sombra hacia la costa).
        masc = Image.new("L", (W, MAPA_H), 0)
        dm = ImageDraw.Draw(masc)
        for r, _ in self.anillos:
            pts = [loc(x, y) for x, y in r]
            if len(pts) > 2:
                dm.polygon(pts, fill=255)
        borde = masc.filter(ImageFilter.GaussianBlur(14))
        tierra = ImageChops.multiply(self.tierra, Image.merge("RGB", [borde.point(lambda v: 205 + v * 50 // 255)] * 3))
        capa.paste(tierra, (0, 0), masc)
        # Costas que brillan y laten.
        lineas = Image.new("RGBA", (W, MAPA_H), (0, 0, 0, 0))
        dl = ImageDraw.Draw(lineas)
        for c, tramos in self.tramos.items():
            for a, b in tramos:
                dl.line([loc(*a), loc(*b)], fill=c + (255,), width=7)
        pulso = 0.55 + 0.45 * math.sin(t * 4.2)
        brillo = lineas.filter(ImageFilter.GaussianBlur(11))
        brillo.putalpha(brillo.getchannel("A").point(lambda v: min(255, int(v * (1.6 + 1.2 * pulso)))))
        capa.paste(brillo, (0, 0), brillo)
        capa.paste(lineas, (0, 0), lineas)
        d = ImageDraw.Draw(capa, "RGBA")
        # Chispas de espuma a lo largo de la costa.
        for (lon, lat), f in self.chispas:
            a = max(0.0, math.sin(t * 3.1 + f)) ** 3
            if a > 0.05:
                x, y = loc(lon, lat)
                r = 3 + 5 * a
                d.line([(x - r, y), (x + r, y)], fill=(255, 255, 255, int(255 * a)), width=2)
                d.line([(x, y - r), (x, y + r)], fill=(255, 255, 255, int(255 * a)), width=2)
        # Sargos dibujados nadando junto a las dos costas.
        for ruta, fase, vel in self.peces:
            (lon, lat), rumbo = punto_ruta(ruta, fase + t * vel)
            x, y = loc(lon, lat)
            y += 4 * math.sin(t * 6 + fase * 10)
            ang = math.degrees(rumbo)
            p = self.pez
            if abs(ang) > 90:
                p = p.transpose(Image.FLIP_LEFT_RIGHT)
                ang = ang - 180 if ang > 0 else ang + 180
            p = p.rotate(ang, expand=True, resample=Image.BICUBIC)
            capa.paste(p, (int(x - p.width / 2), int(y - p.height / 2)), p)
        im.paste(capa, (0, MAPA_Y0))


def rotulo(im, caja, titulo, sub, lineas, color, t, tiempos):
    """Caja que entra con un rebote y líneas que aparecen una a una."""
    t0 = tiempos[0]
    if t < t0:
        return
    x0, y0, x1, y1 = caja
    capa = Image.new("RGBA", (x1 - x0 + 10, y1 - y0 + 10), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, x1 - x0, y1 - y0], radius=26, fill=NAVY + (238,), outline=color + (255,), width=5)
    ft = fuente("titulo", 54)
    d.text((30, 22), titulo, font=ft, fill=color, anchor="lt")
    if sub:
        d.text((48 + d.textlength(titulo, font=ft), 40), sub, font=fuente("negrita", 34), fill=CREMA, anchor="lt")
    y = 98
    for ln, tl in zip(lineas, tiempos[1:]):
        a = aparece(t, tl, 0.25)
        if a > 0:
            d.text((30 + 30 * (1 - a), y), ln, font=fuente("negrita", 44), fill=BLANCO + (int(255 * a),), anchor="lt")
        y += 56
    p = (t - t0) / 0.45
    esc = 0.6 + 0.4 * rebote(p)
    if p < 1:
        capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * min(1.0, p * 2.5))))
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    im.paste(capa, (int(cx - capa.width / 2 + 5 * (1 - esc)), int(cy - capa.height / 2)), capa)


class Reel:
    def __init__(self):
        # Fotogramas del clip (1080x760, 30 fps, 4 s), en memoria.
        crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", CLIP, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                               check=True, capture_output=True).stdout
        n = W * 760 * 3
        self.clip = [crudo[k:k + n] for k in range(0, len(crudo) - n + 1, n)]
        self.mapa = Mapa()

    def banda(self, im, titulo, sub, alto=430, tam=92):
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, alto], fill=NAVY)
        y = centrado(d, 70, titulo, fuente("titulo", tam), BLANCO, inter=1.04)
        centrado(d, y + 18, sub, fuente("negrita", 42), OCRE)

    def pez(self, im, t, y0=430, alto=760):
        # Clip a velocidad real (4,4 s, ningún fotograma repetido) con un
        # acercamiento y una deriva lentos encima: la imagen nunca se para.
        k = min(len(self.clip) - 1, int(round(t * 30)))
        f = Image.frombytes("RGB", (W, alto), self.clip[k])
        z = 1.0 + 0.07 * t / T_MAPA
        fw, fh = int(W * z), int(alto * z)
        f = f.resize((fw, fh), Image.BICUBIC)
        ox = (fw - W) * (0.3 + 0.4 * t / T_MAPA)
        im.paste(f.crop((int(ox), int((fh - alto) / 2), int(ox) + W, int((fh - alto) / 2) + alto)), (0, y0))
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
        # Líneas guía de cada rótulo a su costa (detrás de las cajas).
        a = int(255 * aparece(t, T_NORTE[0]))
        if a:
            xn, yn = self.mapa.px(-4.5, 43.45)
            d.line([(xn, 600), (xn, yn)], fill=OCRE + (a,), width=5)
            d.ellipse([xn - 12, yn - 12, xn + 12, yn + 12], fill=OCRE + (a,))
        a = int(255 * aparece(t, T_MED[0]))
        if a:
            xm, ym = self.mapa.px(-0.35, 39.4)
            d.line([(xm + 30, 1440), (xm + 30, ym), (xm, ym)], fill=TURQUESA + (a,), width=5)
            d.ellipse([xm - 12, ym - 12, xm + 12, ym + 12], fill=TURQUESA + (a,))
        # Norte arriba (sobre el Cantábrico), Mediterráneo abajo; las líneas, una a una.
        rotulo(im, (40, 320, W - 40, 600), *NORTE, OCRE, t, T_NORTE)
        rotulo(im, (40, 1440, W - 40, 1720), *MED, TURQUESA, t, T_MED)
        # Cebos: entran con rebote y luego laten un poco.
        if t >= T_CEBO:
            p = (t - T_CEBO) / 0.45
            esc = (0.6 + 0.4 * rebote(p)) * (1 + 0.025 * math.sin((t - T_CEBO) * 5))
            capa = Image.new("RGBA", (W - 80, 80), (0, 0, 0, 0))
            dc = ImageDraw.Draw(capa)
            dc.rounded_rectangle([0, 0, W - 81, 79], radius=40, fill=OCRE)
            dc.text(((W - 80) / 2, 40), CEBOS, font=fuente("titulo", 46), fill=NAVY, anchor="mm")
            capa = capa.resize((int(capa.width * esc), int(capa.height * esc)), Image.BICUBIC)
            if p < 1:
                capa.putalpha(capa.getchannel("A").point(lambda v: int(v * min(1.0, p * 2.5))))
            im.paste(capa, (int(W / 2 - capa.width / 2), int(1780 - capa.height / 2)), capa)
        # Pregunta para comentar (Mikel), 0,5 s después de los cebos, hasta el cierre.
        if t >= T_PREGUNTA:
            p = (t - T_PREGUNTA) / 0.4
            esc = 0.6 + 0.4 * rebote(p)
            f = fuente("titulo", 44)
            txt = "¿Qué cebo os va mejor?"
            ancho = int(ImageDraw.Draw(Image.new("RGB", (1, 1))).textlength(txt, font=f)) + 110
            capa = Image.new("RGBA", (ancho, 66), (0, 0, 0, 0))
            dc = ImageDraw.Draw(capa)
            dc.rounded_rectangle([0, 0, ancho - 1, 65], radius=33, fill=BLANCO, outline=OCRE, width=4)
            dc.text((28, 33), txt, font=f, fill=NAVY, anchor="lm")
            # Flecha hacia abajo dibujada (los comentarios), que bota.
            fx, fy = ancho - 50, 33 + 4 * math.sin(t * 7)
            dc.line([(fx, fy - 16), (fx, fy + 10)], fill=NAVY, width=6)
            dc.polygon([(fx - 13, fy + 2), (fx + 13, fy + 2), (fx, fy + 18)], fill=NAVY)
            capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
            if p < 1:
                capa.putalpha(capa.getchannel("A").point(lambda v: int(v * min(1.0, p * 2.5))))
            im.paste(capa, (int(W / 2 - capa.width / 2), int(1862 - capa.height / 2)), capa)
        # Créditos dentro del mapa, abajo a la derecha (abajo del todo va la pregunta).
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, MAPA_Y0 + MAPA_H - 40, W, MAPA_Y0 + MAPA_H], fill=NAVY + (200,))
        d.text((W - 24, MAPA_Y0 + MAPA_H - 20), "Mismas reglas en las dos costas, salvo la marea · Costa: © OpenStreetMap",
               font=fuente("normal", 24), fill=CREMA, anchor="rm")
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
    reel = Reel()
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    # ACE-Step: una pista propia (id «reel-especie-es-sargo»); si no puede, la sintetizada «pesca».
    musica.guardar(wav, DUR, 11, "pesca", reel=os.environ.get("REEL_ID", "reel-especie-es-sargo"), animo="base", cierre=DUR - T_CIERRE)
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
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=7x4",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "sargo-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
