#!/usr/bin/env python3
"""Fotos y alturas de Nueva Zelanda para «Vacía el mar» (2026-12-12).

Sin IA, gratis y sin clave: los buckets públicos de LINZ en AWS (Open Data,
CC BY 4.0), COG en NZTM2000 (EPSG:2193) con catálogo STAC:
  - https://nz-imagery.s3.ap-southeast-2.amazonaws.com  (fotos aéreas y
    mosaico de satélite de 10 m)
  - https://nz-elevation.s3.ap-southeast-2.amazonaws.com (DEM LiDAR de 1 m)
Se leen solo las vistas reducidas (overviews) que hacen falta, con rangos
HTTP: nunca se baja un fichero entero. LINZ Basemaps (basemaps.linz.govt.nz)
pide clave de API y no se usa aquí.

Lo usan fotos.py (fuente "linz-s3") y, como programa, reescribe la tierra de
la rejilla de alturas de una región (alturas.f32 de preparar_datos.py) con el
DEM LiDAR de LINZ promediado a cada celda (el Copernicus GLO-90 es un modelo
de superficie: con árboles y casas, y a ×12 salían pinchos):

  python3 -I linz_nz.py <carpeta de trabajo de la región>

Deja la rejilla anterior en alturas-antes-linz.f32 (y la reutiliza si ya
existe, así se puede repetir).

Necesita rasterio (scripts/vacia-el-mar/requirements.txt).
"""
import json
import math
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

import numpy as np

# Por el proxy con su CA y sin listar directorios en cada apertura.
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
os.environ.setdefault("GDAL_HTTP_MULTIRANGE", "YES")
os.environ.setdefault("GDAL_HTTP_MERGE_CONSECUTIVE_RANGES", "YES")
os.environ.setdefault("VSI_CACHE", "TRUE")
for _v in ("SSL_CERT_FILE", "REQUESTS_CA_BUNDLE"):
    if os.environ.get(_v) and not os.environ.get("CURL_CA_BUNDLE"):
        os.environ["CURL_CA_BUNDLE"] = os.environ[_v]

import rasterio  # noqa: E402
from rasterio.transform import from_bounds  # noqa: E402
from rasterio.warp import reproject, Resampling, transform_bounds  # noqa: E402

IMAGERY = "https://nz-imagery.s3.ap-southeast-2.amazonaws.com/"
ELEVATION = "https://nz-elevation.s3.ap-southeast-2.amazonaws.com/"
COASTAL = "https://nz-coastal.s3.ap-southeast-2.amazonaws.com/"
UA = "Costaviva-vacia-el-mar/1.0 (+https://costaviva.org)"

# Fotos, de abajo arriba: cada capa tapa a la anterior donde tiene dato.
# Base: mosaico de satélite de 10 m de LINZ (Sentinel-2, sin nubes, todo el
# país); encima, las fotos aéreas rurales más recientes de cada región. Las
# urbanas de 7,5 cm (17.739 ficheros en Auckland) no compensan a esta escala.
CAPAS_FOTO = [
    {"id": "nz-10m", "url": IMAGERY + "new-zealand/new-zealand_2025-2026_10m/rgb/2193/",
     "credito": "New Zealand 10m Satellite Imagery (2025-2026)"},
    {"id": "waikato-0.3m", "url": IMAGERY + "waikato/waikato_2023-2024_0.3m/rgb/2193/",
     "credito": "Waikato 0.3m Rural Aerial Photos (2023-2024)"},
    {"id": "auckland-0.25m", "url": IMAGERY + "auckland/auckland_2024_0.25m/rgb/2193/",
     "credito": "Auckland 0.25m Rural Aerial Photos (2024)"},
    # La rural de 2024 no cubre Waiheke ni la costa este de Auckland: la de
    # 7,5 cm sí (salvo el este de Waiheke). Se lee a su vista más reducida
    # (2,4 m), una petición por hoja de 1:1000.
    {"id": "auckland-0.075m", "url": IMAGERY + "auckland/auckland_2024_0.075m/rgb/2193/",
     "credito": "Auckland 0.075m Urban Aerial Photos (2024-2025)"},
]
# Otras zonas (2026-12-13): base de satélite de 10 m y, encima, las fotos
# aéreas rurales y urbanas más recientes de la zona.
CAPAS_FOTO_ZONA = {
    "kaikoura": [
        CAPAS_FOTO[0],
        {"id": "canterbury-0.25m", "url": IMAGERY + "canterbury/canterbury_2025_0.25m/rgb/2193/",
         "credito": "Canterbury 0.25m Rural Aerial Photos (2025)"},
    ],
    "cook-strait": [
        CAPAS_FOTO[0],
        {"id": "marlborough-0.25m", "url": IMAGERY + "marlborough/marlborough_2023_0.25m/rgb/2193/",
         "credito": "Marlborough 0.25m Rural Aerial Photos (2023-2024)"},
        {"id": "wellington-0.25m", "url": IMAGERY + "wellington/wellington_2024_0.25m/rgb/2193/",
         "credito": "Wellington 0.25m Rural Aerial Photos (2024-2025)"},
        {"id": "wellington-0.075m", "url": IMAGERY + "wellington/wellington_2025_0.075m/rgb/2193/",
         "credito": "Wellington 0.075m Urban Aerial Photos (2025)", "max_res_m": 5},
    ],
}
# LiDAR costero topobatimétrico (tierra y fondo cercano, hasta ~−28 m) de
# Waiheke y alrededores (bucket público nz-coastal, CC BY 4.0). Es lo único
# medido en el golfo dentro de la caja; fuera manda GEBCO.
TOPOBATIMETRIA = [{"id": "waiheke-coastal-10m", "url": COASTAL + "auckland/waiheke-island_2025-2026/dem_10m/2193/",
                   "credito": "Auckland - Waiheke Island Coastal LiDAR 10m DEM (2025-2026)"}]
DEM = {"id": "nz-dem-1m", "url": ELEVATION + "new-zealand/new-zealand/dem_1m/2193/",
       "credito": "New Zealand LiDAR 1m DEM"}


def _json(url, cache):
    os.makedirs(cache, exist_ok=True)
    nombre = os.path.join(cache, url.replace(IMAGERY, "img_").replace(ELEVATION, "elev_").replace(COASTAL, "costa_").replace("/", "_"))
    if not os.path.exists(nombre):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        for intento in range(5):   # con 32 hilos, alguna conexión se corta
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    datos = r.read()
                break
            except OSError:
                if intento == 4:
                    raise
                time.sleep(2 * (intento + 1))
        with open(nombre + ".tmp", "wb") as fh:
            fh.write(datos)
        os.replace(nombre + ".tmp", nombre)
    with open(nombre, "rb") as fh:
        return json.loads(fh.read())


def items(capa, bbox, cache):
    """COG de la colección que tocan bbox (oeste, sur, este, norte en grados)."""
    col = _json(capa["url"] + "collection.json", cache)
    enlaces = [l["href"] for l in col["links"] if l["rel"] == "item"]
    with ThreadPoolExecutor(32) as ex:
        its = list(ex.map(lambda h: _json(capa["url"] + h.removeprefix("./"), cache), enlaces))
    o, s, e, n = bbox
    salida = []
    for it in its:
        bo, bs, be, bn = it["bbox"]
        if be < o or bo > e or bn < s or bs > n:
            continue
        href = next(a["href"] for a in it["assets"].values() if a["href"].endswith((".tif", ".tiff")))
        salida.append(capa["url"] + href.removeprefix("./") if not href.startswith("http") else href)
    return salida


def from_bounds_window(xo, ys, xe, yn, src):
    """Ventana entera del fichero dentro de esos límites (en su CRS), o None."""
    from rasterio.windows import from_bounds as ventana
    v = ventana(xo, ys, xe, yn, transform=src.transform).round_offsets().round_lengths()
    c0, f0 = max(0, v.col_off), max(0, v.row_off)
    c1, f1 = min(src.width, v.col_off + v.width), min(src.height, v.row_off + v.height)
    if c1 <= c0 or f1 <= f0:
        return None
    return rasterio.windows.Window(c0, f0, c1 - c0, f1 - f0)


def _leer(href, bbox, w, h, res_m, bandas, remuestreo):
    """Un COG reproyectado a la rejilla en grados (w×h sobre bbox), con la vista
    reducida más gruesa que aún tiene más detalle que res_m. NaN sin dato."""
    o, s, e, n = bbox
    dst_t = from_bounds(o, s, e, n, w, h)
    with rasterio.open("/vsicurl/" + href) as src0:
        ovs = src0.overviews(1)
        nivel = None
        for k, f in enumerate(ovs):
            if src0.res[0] * f <= res_m / 1.5:
                nivel = k
        # Solo la parte de la rejilla de destino que toca este fichero.
        bo, bs, be, bn = transform_bounds(src0.crs, "EPSG:4326", *src0.bounds)
    i0 = max(0, int((bo - o) / (e - o) * w) - 1); i1 = min(w, int(math.ceil((be - o) / (e - o) * w)) + 1)
    j0 = max(0, int((n - bn) / (n - s) * h) - 1); j1 = min(h, int(math.ceil((n - bs) / (n - s) * h)) + 1)
    if i1 <= i0 or j1 <= j0:
        return None
    sub_t = dst_t * rasterio.Affine.translation(i0, j0)
    abrir = {"overview_level": nivel} if nivel is not None else {}
    with rasterio.open("/vsicurl/" + href, **abrir) as src:
        out = np.full((len(bandas), j1 - j0, i1 - i0), np.nan, dtype=np.float32)
        # Solo la ventana del fichero que cae en la caja (con margen).
        xo, ys, xe, yn = transform_bounds("EPSG:4326", src.crs, o, s, e, n)
        margen = 4 * src.res[0]
        ven = from_bounds_window(xo - margen, ys - margen, xe + margen, yn + margen, src)
        if ven is None:
            return None
        datos = src.read(bandas, window=ven, out_dtype=np.float32)
        tr = src.window_transform(ven)
        nodata = src.nodata
        if src.count == 4 and 4 not in bandas:   # alfa: 0 = sin dato
            alfa = src.read(4, window=ven)
            datos[:, alfa == 0] = np.nan
        if nodata is not None:
            datos[datos == nodata] = np.nan
        for b in range(len(bandas)):
            reproject(datos[b], out[b], src_transform=tr, src_crs=src.crs, src_nodata=np.nan,
                      dst_transform=sub_t, dst_crs="EPSG:4326", dst_nodata=np.nan, resampling=remuestreo)
    return (j0, j1, i0, i1, out)


def mosaico(capas, bbox, w, h, cache, bandas=(1, 2, 3), remuestreo=Resampling.average, hilos=8):
    """Capas de abajo arriba; devuelve (h, w, len(bandas)) float32 con NaN sin dato."""
    o, s, e, n = bbox
    res_m = (e - o) / w * 111320 * math.cos(math.radians((s + n) / 2))
    salida = np.full((h, w, len(bandas)), np.nan, dtype=np.float32)
    for capa in capas:
        # Capas muy finas (urbanas de 7,5 cm) solo para fotos de cerca.
        if capa.get("max_res_m") and res_m > capa["max_res_m"]:
            continue
        hrefs = items(capa, bbox, cache)
        with ThreadPoolExecutor(hilos) as ex:
            trozos = list(ex.map(lambda u: _leer(u, bbox, w, h, res_m, list(bandas), remuestreo), hrefs))
        for t in trozos:
            if t is None:
                continue
            j0, j1, i0, i1, out = t
            vista = salida[j0:j1, i0:i1]
            ok = np.isfinite(out).all(axis=0)
            vista[ok] = np.moveaxis(out, 0, -1)[ok]
    return salida


def main():
    carpeta = sys.argv[1]
    D = json.load(open(os.path.join(carpeta, "datos.json"), encoding="utf-8"))
    nx, ny, P = D["nx"], D["ny"], D["paso_km"]
    antes = os.path.join(carpeta, "alturas-antes-linz.f32")
    actual = os.path.join(carpeta, "alturas.f32")
    if not os.path.exists(antes):
        os.replace(actual, antes)
    H = np.fromfile(antes, dtype=np.float32).reshape(ny, nx)
    firma = json.loads(D["firma"])[0]
    bbox = (firma["oeste"], firma["sur"], firma["este"], firma["norte"])
    cache = os.path.join(carpeta, "cache-linz")
    os.makedirs(cache, exist_ok=True)
    # A 4× la rejilla (≈ 37 m) y luego media de 4×4: cada celda es la media
    # de lo que hay dentro, y se sabe qué parte de la celda es tierra.
    F = 4
    M = mosaico([DEM], bbox, nx * F, ny * F, cache, bandas=(1,), remuestreo=Resampling.average)[:, :, 0]
    # El DEM trae el mar dentro de cada hoja a 0 m (o algo menos), no como
    # «sin dato»: sin esto la costa salía en escalones del tamaño de la hoja.
    M[M < 0.2] = np.nan
    bloques = M.reshape(ny, F, nx, F).transpose(0, 2, 1, 3).reshape(ny, nx, F * F)
    con = np.isfinite(bloques).sum(axis=2)
    media = np.where(con > 0, np.nansum(bloques, axis=2) / np.maximum(con, 1), np.nan)
    tierra_linz = con >= (F * F) / 2
    nuevo = H.copy()
    # Tierra según LINZ: su altura (al menos 0,5 m para que siga siendo tierra).
    nuevo[tierra_linz] = np.maximum(media[tierra_linz], 0.5)
    # Tierra según Copernicus pero no según LINZ (orilla, celdas mixtas): la
    # media de LINZ si la hay y, si no, casi a ras (0,5 m): sin pinchos.
    # Lo que LINZ no cubre en absoluto (sin ningún dato en la celda) se queda
    # como estaba.
    sin_dem = (H > 0) & (con == 0)
    resto = (H > 0) & ~tierra_linz & ~sin_dem
    nuevo[resto] = np.clip(media[resto], 0.5, 30)
    print(f"tierra LINZ: {tierra_linz.sum()} celdas; orilla {resto.sum()}; sin DEM {sin_dem.sum()}; "
          f"máx {np.nanmax(nuevo):.0f} m (antes {H.max():.0f} m)")
    nuevo = fondo(nuevo, H, bbox, F, cache)
    nuevo.astype(np.float32).tofile(actual)


def fondo(nuevo, H, bbox, F, cache):
    """Fondo del mar (2026-12-12, Mikel: «escalones» en el golfo vaciado).
    GEBCO en el golfo viene en metros enteros y con mesetas (−30, −30, −30…):
    a ×12 sobre un fondo casi llano salían terrazas. Se suaviza solo el mar
    (gaussiana normalizada de 4 celdas, ~600 m, sin mezclar la tierra), se
    pone encima el LiDAR topobatimétrico de Waiheke donde lo hay (con GEBCO
    corregido a su alrededor para que no quede escalón) y el mar sigue siendo mar en la orilla de la tierra."""
    from scipy.ndimage import gaussian_filter, distance_transform_edt
    ny, nx = nuevo.shape
    mar = nuevo <= 0
    v = np.where(mar, np.minimum(H, -0.5), 0.0).astype(np.float64)
    w = mar.astype(np.float64)
    liso = gaussian_filter(v, 4.0) / np.maximum(gaussian_filter(w, 4.0), 1e-6)
    B = mosaico(TOPOBATIMETRIA, bbox, nx * F, ny * F, cache, bandas=(1,), remuestreo=Resampling.average)[:, :, 0]
    B[B >= 0] = np.nan          # solo el fondo: la tierra ya la da el DEM de 1 m
    bl = B.reshape(ny, F, nx, F).transpose(0, 2, 1, 3).reshape(ny, nx, F * F)
    con = np.isfinite(bl).sum(axis=2)
    bat = np.where(con > 0, np.nansum(bl, axis=2) / np.maximum(con, 1), np.nan)
    hay = (con >= (F * F) / 2) & mar
    # GEBCO cerca de Waiheke va hasta 8 m más hondo que el LiDAR: fundir en
    # 600 m dejaba un escalón recto en el borde del LiDAR. Se corrige GEBCO
    # alrededor con la diferencia media (gaussiana de ~1,5 km) y se apaga
    # despacio lejos del LiDAR; dentro manda el LiDAR.
    s = 10.0
    dif = np.where(hay, np.nan_to_num(bat) - liso, 0.0)
    cob = gaussian_filter(hay.astype(np.float64), s)
    corr = gaussian_filter(dif, s) / np.maximum(cob, 1e-6) * np.clip(cob * 4, 0, 1)
    base = liso + np.where(cob > 1e-4, corr, 0.0)
    peso = np.clip(distance_transform_edt(hay) / 4.0, 0, 1)
    res = np.where(hay, base * (1 - peso) + np.nan_to_num(bat) * peso, base)
    salida = nuevo.copy()
    salida[mar] = np.minimum(res[mar], -0.5)
    print(f"fondo: suavizado; LiDAR topobatimétrico en {hay.sum()} celdas; "
          f"{(salida[mar] - H[mar]).std():.1f} m de cambio típico; mín {salida.min():.1f} m")
    return salida


if __name__ == "__main__":
    main()
