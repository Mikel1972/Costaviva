"""Piezas comunes de los formatos del robot de reels de datos (sin IA).

- Geometría del vídeo vertical (1080x1920) y de la caja de cada zona.
- Letras: las de la web (assets/fonts, OFL), pasadas de woff2 a TTF con
  fontTools (Fraunces 800 para títulos, Atkinson Hyperlegible para el resto),
  juntando los subconjuntos latin y latin-ext para que salgan ā, ō, ñ, ç…
- Colores de la marca y escala de temperatura (interpolada en Oklab).
"""
import json
import os
import tempfile

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
FUENTES = os.path.join(RAIZ, "assets", "fonts")

W, H = 1080, 1920
FPS = 30
MAP_Y0 = 420            # el mapa ocupa de aquí al final; arriba va la banda del título
MAP_H = H - MAP_Y0
ARRIBA = 0.38           # el centro de la zona cae al 38 % del alto del mapa (zona visible sobre la interfaz de Instagram)

NAVY = (11, 30, 74)
COBALTO = (15, 42, 143)     # #0F2A8F
OCRE = (242, 174, 0)        # #F2AE00
CREMA = (242, 234, 219)
COSTA = (120, 112, 100)


def zonas():
    with open(os.path.join(AQUI, "zonas.json"), encoding="utf-8") as f:
        return json.load(f)


def zona(zid):
    d = zonas()
    for z in d["zonas"]:
        if z["id"] == zid:
            return z, d["productos"][z["producto"]]
    raise SystemExit(f"zona desconocida: {zid}")


def caja(z):
    """(lon0, lat0, lon1, lat1) del mapa: el alto lo da la zona y el ancho el aspecto del vídeo."""
    lon_c, lat_c = z["centro"]
    alto = float(z["alto"])
    ancho = (W / MAP_H) * alto / np.cos(np.radians(lat_c))
    lat1 = lat_c + ARRIBA * alto
    return (lon_c - ancho / 2, lat1 - alto, lon_c + ancho / 2, lat1)


# Zona del mapa que no tapan la leyenda ni la interfaz de Instagram: los
# rótulos y los puntos marcados solo se ponen aquí.
VISIBLE_Y = (MAP_Y0 + 140, 1410)
VISIBLE_X = (30, W - 30)


def visible(x, y):
    return VISIBLE_X[0] <= x <= VISIBLE_X[1] and VISIBLE_Y[0] <= y <= VISIBLE_Y[1]


def a_pixel(c, lon, lat):
    lon0, lat0, lon1, lat1 = c
    return ((lon - lon0) / (lon1 - lon0) * W, MAP_Y0 + (lat1 - lat) / (lat1 - lat0) * MAP_H)


# --- letras ---------------------------------------------------------------
_CACHE = os.path.join(tempfile.gettempdir(), "reels-datos-fuentes")


def _ttf(nombre, partes, peso=None):
    """Junta los subconjuntos woff2 en un TTF (instanciado a `peso` si es variable)."""
    os.makedirs(_CACHE, exist_ok=True)
    destino = os.path.join(_CACHE, f"{nombre}.ttf")
    if os.path.exists(destino):
        return destino
    from fontTools.merge import Merger
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    sueltos = []
    for i, p in enumerate(partes):
        f = TTFont(os.path.join(FUENTES, p))
        if "fvar" in f and peso is not None:
            f = instancer.instantiateVariableFont(f, {"wght": peso})
        f.flavor = None
        ruta = os.path.join(_CACHE, f"{nombre}-{i}.ttf")
        f.save(ruta)
        sueltos.append(ruta)
    Merger().merge(sueltos).save(destino)
    return destino


def letras():
    return {
        "titulo": _ttf("fraunces-800", ["Fraunces-latin.woff2", "Fraunces-latin-ext.woff2"], 800),
        "negrita": _ttf("atkinson-700", ["Atkinson-700-latin.woff2", "Atkinson-700-latin-ext.woff2"]),
        "normal": _ttf("atkinson-400", ["Atkinson-400-latin.woff2", "Atkinson-400-latin-ext.woff2"]),
    }


# --- escala de temperatura ----------------------------------------------------
def _srgb_lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def _lin_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055) * 255


_M1 = np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]])
_M2 = np.array([[0.2104542553, 0.7936177850, -0.0040720468], [1.9779984951, -2.4285922050, 0.4505937099], [0.0259040371, 0.7827717662, -0.8086757660]])
# La misma paleta del reel del agua que se enfría (2026-12-11), en posiciones relativas 0..1.
PARADAS = [(0.0, "#151f5c"), (0.18, "#1f4f9a"), (0.36, "#2b8fbf"), (0.5, "#7fcbc4"),
           (0.61, "#f3dc8a"), (0.75, "#f4a04a"), (0.88, "#e0582f"), (1.0, "#a3202b")]


# Olas (altura significativa, 0..12 m) y corrientes (0..4 nudos), como los reels del 2026-12-12.
PALETAS = {
    "sst": PARADAS,
    "olas": [(0.0, "#0b1a3e"), (0.125, "#1b3c78"), (0.25, "#2878ad"), (0.375, "#3fb2aa"), (0.5, "#e6d77c"),
             (0.667, "#f39a3c"), (0.833, "#d9452e"), (1.0, "#9a1f55")],
    # Temporal de costa (2026-12-17, Mikel: «muy visual, impactante»): de azul
    # profundo a rojo y morado para las olas de 8-10 m (escala de 0 a 10 m).
    "temporal": [(0.0, "#050d2a"), (0.15, "#0d2c6e"), (0.3, "#1665b0"), (0.42, "#22a6c9"), (0.52, "#5fe0c0"),
                 (0.6, "#f2ec6a"), (0.68, "#ffb22e"), (0.76, "#ff6a1f"), (0.84, "#f0262e"), (0.92, "#c4127a"), (1.0, "#7d16b8")],
    "corrientes": [(0.0, "#1d4f7a"), (0.2, "#2f8fb0"), (0.4, "#7fd1c7"), (0.6, "#f2e27a"), (0.8, "#F2AE00"), (1.0, "#ff7a3c")],
    # Formatos nuevos (2026-12-13), sobre fondo oscuro: el dato brilla.
    "noche": [(0.0, "#070d24"), (0.25, "#0f2452"), (0.5, "#1d4a78"), (0.75, "#3d7fa0"), (1.0, "#8fc3cf")],
    "clorofila": [(0.0, "#06101f"), (0.25, "#0b2d3a"), (0.5, "#13654f"), (0.75, "#3fae5a"), (1.0, "#d7f27a")],
    "turbidez": [(0.0, "#071022"), (0.3, "#16324a"), (0.55, "#6b5a3a"), (0.8, "#c08a3e"), (1.0, "#f6d38a")],
    # «El miércoles es día de lubina» (2026-12-20): agua limpia en azul claro
    # (no un mar negro de un solo color) y agua tomada en pardo y oro.
    "turbia": [(0.0, "#0e3f6e"), (0.35, "#1f80b4"), (0.6, "#7ea681"), (0.8, "#c99a4a"), (1.0, "#f6d38a")],
    "viento": [(0.0, "#16305e"), (0.25, "#2a6fa8"), (0.5, "#5fc4b8"), (0.7, "#f2e27a"), (0.85, "#F2AE00"), (1.0, "#ff5a36")],
}


def zona_horaria(z):
    return z.get("tz") or ("Pacific/Auckland" if z["mercado"] == "nz" else "Europe/Madrid")


def formatos_de(z):
    return z.get("formatos") or ["sst", "temporal"]


def tabla_colores(n=1024, paleta="sst"):
    paradas = PALETAS[paleta]
    pos = np.array([p for p, _ in paradas])
    lab = np.array([np.cbrt(_srgb_lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)) @ _M1.T) @ _M2.T for _, h in paradas])
    x = np.linspace(0, 1, n)
    l = np.stack([np.interp(x, pos, lab[:, k]) for k in range(3)], -1)
    lms = (l @ np.linalg.inv(_M2).T) ** 3
    return _lin_srgb(lms @ np.linalg.inv(_M1).T).astype(np.float32)


def escala(minimo, maximo, span_min=5.0):
    """Límites redondos de la escala: al menos `span_min` grados (no exagerar cambios pequeños)."""
    lo, hi = float(np.floor(minimo)), float(np.ceil(maximo))
    while hi - lo < span_min:
        lo -= 0.5
        hi += 0.5
    return float(np.floor(lo)), float(np.ceil(hi))
