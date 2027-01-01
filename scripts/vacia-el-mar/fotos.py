#!/usr/bin/env python3
"""Fotos de la tierra para «Vacía el mar» (2026-12-12, pedido de Mikel).

Sin IA, gratis. Se bajan UNA vez al preparar los datos y se guardan como
texturas propias (webp) junto a las teselas de alturas: la página no pide
nada a servidores de terceros (CSP, fiabilidad y condiciones de uso).

Fuentes (todas permiten uso comercial citando la fuente; créditos en la
página, functions/_lib/vacia-el-mar.js):
  - España: PNOA máxima actualidad, © Instituto Geográfico Nacional
    (scne.es), CC BY 4.0. WMS https://www.ign.es/wms-inspire/pnoa-ma
  - Francia: IGN BD ORTHO, Licence Ouverte 2.0 (Etalab). WMTS
    https://data.geopf.fr/wmts (ORTHOIMAGERY.ORTHOPHOTOS, PM): su WMS
    (data.geopf.fr/wms-r) tardaba minutos por petición.
  - Portugal: Ortofotos 2021 (zona norte) y 2018 (todo el continente) de
    la Direção-Geral do Território (DGT), CC BY 4.0 (dados.gov.pt). WMS
    https://cartografia.dgterritorio.gov.pt/ortos2021|ortos2018/service
    (solo EPSG:3857/3763 y PNG: teselas WebMercator, `dgt-pt*`).
  - Nueva Zelanda: fotos aéreas rurales de LINZ y su mosaico de satélite
    de 10 m, CC BY 4.0, leídos de los buckets públicos nz-imagery (COG en
    AWS Open Data, sin clave): linz_nz.py. LINZ Basemaps pide clave y ya no
    se usa para hornear.
NO usar EOX s2cloudless 2018+ (no comercial).

La rejilla de la página es equirectangular en grados (preparar_datos.py del
reel), así que un GetMap en EPSG:4326 con la caja de cada tesela cae justo
encima. Lo blanco o negro de un WMS (sin cobertura) se rellena con la otra
fuente. El mar (altura < −1 m en la rejilla original) se pinta de un color
liso: la página solo usa la foto en tierra y así el webp pesa menos.

Salida: assets/vacia-el-mar/zonas/<zona>-v<V>/foto-general.webp (2048 px de
ancho) y foto-<tesela>.webp (512 px) para cada tesela con tierra; añade
"foto" a <zona>.json (a la zona y a cada tesela).

Uso:
  python3 -I fotos.py <assets/vacia-el-mar/zonas/<zona>.json> <carpeta de trabajo de la región> [cache]
"""
import io
import json
import math
import os
import subprocess
import sys
import urllib.parse

import numpy as np
from PIL import Image

FUENTES = {
    "vasco": ["pnoa", "ign-fr"],
    # Buckets públicos de LINZ (linz_nz.py): sin clave.
    "hauraki": ["linz-s3"],
    "asturias": ["pnoa"],
    "tenerife": ["pnoa"],
    "rias-baixas": ["pnoa"],
    "cantabria": ["pnoa"],
    # La caja llega a Cerbère por el norte: lo que no cubre el PNOA, IGN de Francia.
    "cap-de-creus": ["pnoa", "ign-fr"],
    "cook-strait": ["linz-s3"],
    "kaikoura": ["linz-s3"],
    # Solo 2018: la de 2021 acaba justo en la Nazaré y la costura se veía (otra luz y otra estación).
    "nazare": ["dgt-pt-2018"],
    "setubal": ["dgt-pt-2018"],
}
# Ancho de la foto general por zona (por defecto ANCHO_GENERAL). Hauraki no
# tiene teselas de detalle con foto, así que la general va a 4096 (~20 m/px):
# es lo que se ve en todo el golfo hasta acercarse a menos de 7 km.
ANCHO_GENERAL_ZONA = {"hauraki": 4096, "cook-strait": 4096, "kaikoura": 4096}
# Fotos finas (2026-12-12, Mikel: «no tiene definición completa» en el puerto
# de Bermeo): teselas de 1,6 km a 1024 px (~1,6 m/px; con 2048 px el iPhone
# iba justo de memoria de texturas) solo en la franja de
# costa (tierra a menos de 1,5 km del mar) y los pueblos, y solo donde hay
# PNOA (al oeste del Bidasoa). La página las pide solo muy cerca.
FINAS = {
    "vasco": {
        "fuente": "pnoa", "oeste_de": -1.78, "lado_km": 1.6, "px": 1024, "franja_km": 1.5,
        "pueblos": {"Bakio": (-2.811, 43.429), "Bermeo": (-2.724, 43.421), "Mundaka": (-2.698, 43.407), "Elantxobe": (-2.638, 43.403),
                    "Lekeitio": (-2.505, 43.363), "Ondarroa": (-2.419, 43.321), "Mutriku": (-2.385, 43.307), "Deba": (-2.352, 43.295),
                    "Zumaia": (-2.252, 43.295), "Getaria": (-2.204, 43.303), "Zarautz": (-2.170, 43.284), "Orio": (-2.126, 43.279),
                    "Donostia": (-1.981, 43.318), "Pasaia": (-1.920, 43.325), "Hondarribia": (-1.790, 43.366)},
    },
    # Hauraki (2026-12-12): franja de costa de Waiheke, el estrecho de Tamaki
    # y la costa este de Auckland (lo que enseña el reel), en teselas de
    # 3,2 km a 1024 px (~3 m/px; las fotos aéreas de LINZ son de 0,25 m).
    "hauraki": {
        # franja de 4 km: Waiheke entera (el reel acaba a pocos km de Oneroa).
        "fuente": "linz-s3", "lado_km": 3.2, "px": 1024, "franja_km": 4.0,
        # Solo dentro de esta caja (lon, lat): de Devonport a Waiheke y Ponui.
        "caja": (174.76, -36.95, 175.20, -36.74),
        "pueblos": {"Oneroa": (175.008, -36.785), "Onetangi": (175.087, -36.774), "Devonport": (174.797, -36.830),
                    "Half Moon Bay": (174.898, -36.882)},
    },
    # 2026-12-13: zonas nuevas, ligeras. Fotos finas solo alrededor del
    # puerto al que se acerca el reel (grabar-reel.mjs), no toda la costa.
    "asturias": {
        "fuente": "pnoa", "lado_km": 1.6, "px": 1024, "franja_km": 1.2,
        "caja": (-6.185, 43.548, -6.105, 43.580),
        "pueblos": {"Cudillero": (-6.1466, 43.5633)},
    },
    "tenerife": {
        "fuente": "pnoa", "lado_km": 1.6, "px": 1024, "franja_km": 1.2,
        "caja": (-16.735, 28.035, -16.700, 28.062),
        "pueblos": {"Los Cristianos": (-16.716, 28.050)},
    },
    "rias-baixas": {
        "fuente": "pnoa", "lado_km": 1.6, "px": 1024, "franja_km": 1.2,
        "caja": (-8.745, 42.228, -8.700, 42.250),
        "pueblos": {"Vigo": (-8.7226, 42.2406)},
    },
    # Santander: la bahía, Puerto Chico, el Sardinero y Cabo Mayor (el reel v2
    # sube por el cañón de Santander y sale aquí, 2026-12-17).
    "cantabria": {
        "fuente": "pnoa", "lado_km": 1.6, "px": 1024, "franja_km": 1.5,
        "caja": (-3.830, 43.440, -3.770, 43.496),
        "pueblos": {"Santander": (-3.8044, 43.4623), "Puerto Chico": (-3.797, 43.4625)},
    },
    # Nazaré (2026-12-13): a vila, a praia e o porto de abrigo, onde acaba o
    # reel (a cabeça do canhão chega quase à praia).
    "nazare": {
        "fuente": "dgt-pt-2018", "lado_km": 1.6, "px": 1024, "franja_km": 1.5,
        "caja": (-9.095, 39.575, -9.055, 39.612),
        "pueblos": {"Nazaré": (-9.0708, 39.6014), "Porto da Nazaré": (-9.0745, 39.5855)},
    },
    # Sesimbra (2026-12-14): a vila e o porto de pesca, onde começa o reel.
    "setubal": {
        "fuente": "dgt-pt-2018", "lado_km": 1.6, "px": 1024, "franja_km": 1.5,
        "caja": (-9.128, 38.430, -9.088, 38.452),
        "pueblos": {"Sesimbra": (-9.1018, 38.4436), "Porto de Sesimbra": (-9.111, 38.4405)},
    },
    # Kaikōura: el pueblo y la península (el reel sale del cañón por encima).
    "kaikoura": {
        "fuente": "linz-s3", "lado_km": 1.6, "px": 1024, "franja_km": 1.5,
        "caja": (173.655, -42.445, 173.735, -42.390),
        "pueblos": {"Kaikōura": (173.681, -42.401)},
    },
    "cook-strait": {
        # Franja de 2 km: el reel llega al puerto mirando al norte y lo que
        # queda delante (Te Aro, Mount Victoria) tiene que verse nítido.
        "fuente": "linz-s3", "lado_km": 1.6, "px": 1024, "franja_km": 2.0,
        "caja": (174.755, -41.318, 174.825, -41.270),
        "pueblos": {"Wellington": (174.779, -41.286), "Oriental Bay": (174.792, -41.292)},
    },
}
CALIDAD_FINA = 70
# Zonas donde la foto tiene agua dentro de la tierra de las alturas (la orilla
# del DEM y la de la foto no casan del todo): en Hauraki salía un ribete
# turquesa en tierra (2026-12-12). Ahí se rellena con la tierra más cercana.
SIN_AGUA_EN_TIERRA = {"hauraki"}


def sin_agua(im, mar, m_px, franja_m=400):
    """Píxeles azules o turquesa en tierra a menos de franja_m de la orilla →
    el color del píxel de tierra «de verdad» más cercano."""
    from scipy.ndimage import distance_transform_edt
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    agua = (b > r + 20) & (g > r + 20) & (b > 60) & ~mar
    agua &= distance_transform_edt(~mar) * m_px <= franja_m
    if not agua.any() or (agua | mar).all():
        return im
    # Media de la tierra de alrededor (gaussiana de ~80 m): el píxel más
    # cercano a secas dejaba abanicos de rayas en las calas.
    from scipy.ndimage import gaussian_filter
    bueno = (~(agua | mar)).astype(np.float32)
    sig = max(1.0, 80 / m_px)
    den = gaussian_filter(bueno, sig)
    _, (jj, ii) = distance_transform_edt(agua | mar, return_indices=True)
    for c in range(3):
        num = gaussian_filter(im[..., c] * bueno, sig)
        canal = im[..., c]
        canal[agua] = np.where(den[agua] > 0.02, num[agua] / np.maximum(den[agua], 1e-6), canal[jj[agua], ii[agua]])
    return im
ANCHO_GENERAL = 2048
LADO_TESELA = 512
CALIDAD = 72
UA = "Costaviva-vacia-el-mar/1.0 (+https://costaviva.org)"


def curl(url, destino, tiempo=120):
    if not os.path.exists(destino) or os.path.getsize(destino) == 0:
        subprocess.run(["curl", "-sf", "-m", str(tiempo), "--retry", "2", "-A", UA, "-o", destino, url], check=True)
    with open(destino, "rb") as fh:
        return fh.read()


def wms(base, capa, bbox, w, h, cache):
    oeste, sur, este, norte = bbox
    q = urllib.parse.urlencode({"SERVICE": "WMS", "REQUEST": "GetMap", "VERSION": "1.3.0", "LAYERS": capa, "STYLES": "",
                                "CRS": "EPSG:4326", "BBOX": f"{sur},{oeste},{norte},{este}", "WIDTH": w, "HEIGHT": h,
                                "FORMAT": "image/jpeg"})
    nombre = os.path.join(cache, f"{capa.replace(':', '_')}_{oeste:.5f}_{sur:.5f}_{este:.5f}_{norte:.5f}_{w}x{h}.jpg")
    datos = curl(f"{base}?{q}", nombre)
    return np.asarray(Image.open(io.BytesIO(datos)).convert("RGB").resize((w, h)), dtype=np.float32)


XYZ = {
    "linz": ("https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api=" + os.environ.get("LINZ_API_KEY", ""), 19, None),
    # Fuera de Francia el WMTS del IGN no contesta (se queda colgado): solo
    # se piden teselas al este del Bidasoa.
    "ign-fr": ("https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS"
               "&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg", 19, -1.80),
    # Portugal (2026-12-13): WMS de la DGT en EPSG:3857 con la caja de cada
    # tesela. Las de 2021 solo cubren el norte (hasta ~39,58° N, justo la
    # Nazaré); al sur, las de 2018 (Portugal continental entero).
    "dgt-pt": (lambda z, x, y: url_dgt("ortos2021", "Ortos2021-RGB", z, x, y), 19, None),
    "dgt-pt-2018": (lambda z, x, y: url_dgt("ortos2018", "Ortos2018-RGB", z, x, y), 19, None),
}


def url_dgt(servicio, capa, z, x, y):
    return f"https://cartografia.dgterritorio.gov.pt/{servicio}/service?" + urllib.parse.urlencode({
        "SERVICE": "WMS", "REQUEST": "GetMap", "VERSION": "1.3.0", "LAYERS": capa, "STYLES": "", "CRS": "EPSG:3857",
        "BBOX": ",".join(f"{v:.3f}" for v in caja_3857(z, x, y)), "WIDTH": 256, "HEIGHT": 256, "FORMAT": "image/png"})


def caja_3857(z, x, y):
    """Caja (oeste, sur, este, norte) en metros WebMercator de la tesela z/x/y."""
    r = 6378137.0
    lado = 2 * math.pi * r / 2 ** z
    o = -math.pi * r + x * lado
    n = math.pi * r - y * lado
    return o, n - lado, o + lado, n


def teselas_xyz(fuente, bbox, w, h, cache, tierra):
    """Teselas WebMercator (LINZ, IGN Francia) reproyectadas a la rejilla en grados."""
    plantilla, zmax, oeste_min = XYZ[fuente]
    oeste, sur, este, norte = bbox
    grados_px = (este - oeste) / w
    z = max(0, min(zmax, int(round(math.log2(360 / (grados_px * 256 * math.cos(math.radians((sur + norte) / 2))))))))
    # La DGT no dibuja nada (blanco) por debajo de ~1:150.000: nivel 12 como mínimo.
    if fuente.startswith("dgt-pt"):
        z = max(z, 12)
    n = 2 ** z
    lon = oeste + (np.arange(w) + 0.5) * (este - oeste) / w
    lat = norte - (np.arange(h) + 0.5) * (norte - sur) / h
    fx = (lon + 180) / 360 * n * 256
    fy = (1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / math.pi) / 2 * n * 256
    tx0, tx1 = int(fx.min() // 256), int(fx.max() // 256)
    ty0, ty1 = int(fy.min() // 256), int(fy.max() // 256)
    # Solo las teselas que caen sobre tierra (en el mar abierto, el IGN no contesta).
    con_tierra = set(zip((fy[:, None] // 256).astype(int).repeat(w, 1)[tierra].tolist(), (fx[None, :] // 256).astype(int).repeat(h, 0)[tierra].tolist()))
    mosaico = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256, 3), dtype=np.float32)
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            if (oeste_min is not None and (tx + 1) / n * 360 - 180 < oeste_min) or (ty, tx) not in con_tierra:
                continue
            f = os.path.join(cache, f"{fuente}_{z}_{tx}_{ty}")
            try:
                url = plantilla(z, tx, ty) if callable(plantilla) else plantilla.format(z=z, x=tx, y=ty)
                im = Image.open(io.BytesIO(curl(url, f, 30))).convert("RGB")
                mosaico[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = np.asarray(im, dtype=np.float32)
            except Exception as e:  # sin tesela (mar abierto): queda negro
                print(f"  {fuente} {z}/{tx}/{ty}: {e}", flush=True)
    xs = np.clip((fx - tx0 * 256).astype(int), 0, mosaico.shape[1] - 1)
    ys = np.clip((fy - ty0 * 256).astype(int), 0, mosaico.shape[0] - 1)
    return mosaico[ys[:, None], xs[None, :]]


ZONA = [None]  # zona que se está haciendo (capas de LINZ por zona)


def foto(fuentes, bbox, w, h, cache, tierra):
    """La primera fuente y, solo si le falta TIERRA, las siguientes."""
    salida, falta = None, None
    for f in fuentes:
        if f == "pnoa":
            # Una caja que pasa la frontera de Francia (Cap de Creus, 23/12) da
            # 500 en el WMS del PNOA: queda en blanco y la rellena la siguiente fuente.
            try:
                im = wms("https://www.ign.es/wms-inspire/pnoa-ma", "OI.OrthoimageCoverage", bbox, w, h, cache)
            except subprocess.CalledProcessError as e:
                print(f"  pnoa {bbox}: {e.returncode}; se rellena con la siguiente fuente", flush=True)
                im = np.full((h, w, 3), 255, dtype=np.float32)
        elif f == "linz-s3":
            sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
            import linz_nz
            capas = linz_nz.CAPAS_FOTO_ZONA.get(ZONA[0], linz_nz.CAPAS_FOTO)
            im = np.nan_to_num(linz_nz.mosaico(capas, bbox, w, h, os.path.join(cache, "stac")), nan=0.0)
        else:
            im = teselas_xyz(f, bbox, w, h, cache, tierra)
        vacio = (im.min(axis=2) > 247) | (im.max(axis=2) < 6)
        if salida is None:
            salida, falta = im, vacio
        else:
            salida[falta] = im[falta]
            falta &= vacio
        if not (falta & tierra).any():
            break
    return salida, falta


def main():
    ruta_json, carpeta = sys.argv[1], sys.argv[2]
    Z = json.load(open(ruta_json, encoding="utf-8"))
    cache = sys.argv[3] if len(sys.argv) > 3 else os.path.join(carpeta, "cache-fotos")
    os.makedirs(cache, exist_ok=True)
    D = json.load(open(os.path.join(carpeta, "datos.json"), encoding="utf-8"))
    nx, ny, P = D["nx"], D["ny"], D["paso_km"]
    H = np.fromfile(os.path.join(carpeta, "alturas.f32"), dtype=np.float32).reshape(ny, nx)
    ancho, alto = nx * P, ny * P
    c = Z["caja"]
    latc, lonc = (c["sur"] + c["norte"]) / 2, (c["oeste"] + c["este"]) / 2
    kx, ky = 111.32 * math.cos(math.radians(latc)), 110.57
    fuentes = FUENTES[Z["zona"]]
    ZONA[0] = Z["zona"]
    if not fuentes:
        print(f"{Z['zona']}: sin fuente de fotos configurada, no se hace nada")
        return
    carpeta_salida = os.path.join(os.path.dirname(ruta_json), Z["alturas"].replace(".bin", ""))
    os.makedirs(carpeta_salida, exist_ok=True)

    def altura(xk, yk):
        fi = np.clip((xk + ancho / 2) / P - 0.5, 0, nx - 1.001)
        fj = np.clip((alto / 2 - yk) / P - 0.5, 0, ny - 1.001)
        i, j = fi.astype(int), fj.astype(int)
        a, b = fi - i, fj - j
        return (H[j, i] * (1 - a) + H[j, i + 1] * a) * (1 - b) + (H[j + 1, i] * (1 - a) + H[j + 1, i + 1] * a) * b

    def hacer(nombre, x0, x1, yN, yS, w):
        h = max(2, int(round(w * (yN - yS) / (x1 - x0))))
        bbox = (lonc + x0 / kx, latc + yS / ky, lonc + x1 / kx, latc + yN / ky)
        xs = x0 + (np.arange(w) + 0.5) * (x1 - x0) / w
        ys = yN - (np.arange(h) + 0.5) * (yN - yS) / h
        mar = altura(xs[None, :], ys[:, None]) < -1
        im, falta = foto(fuentes, bbox, w, h, cache, ~mar)
        if Z["zona"] in SIN_AGUA_EN_TIERRA:
            im = sin_agua(im, (altura(xs[None, :], ys[:, None]) < 0) | falta, (x1 - x0) * 1000 / w)
        relleno = np.median(im[~(mar | falta)], axis=0) if (~(mar | falta)).any() else np.array([120, 120, 100])
        im[mar | falta] = relleno
        f = os.path.join(carpeta_salida, nombre)
        Image.fromarray(np.clip(im, 0, 255).astype(np.uint8)).save(f, "WEBP", quality=CALIDAD, method=6)
        print(f"  {nombre}: {w}×{h}, {os.path.getsize(f) // 1024} KB, {100 * (1 - (mar | falta).mean()):.0f} % tierra con foto", flush=True)
        return os.path.relpath(f, os.path.dirname(ruta_json))

    ancho_general = ANCHO_GENERAL_ZONA.get(Z["zona"], ANCHO_GENERAL)
    Z["foto"] = hacer("foto-general.webp", -ancho / 2, ancho / 2, alto / 2, -alto / 2, ancho_general)
    if ancho_general != ANCHO_GENERAL:
        Z["foto_px"] = ancho_general
    else:
        Z.pop("foto_px", None)
    for t in Z["teselas"]:
        if t["max_m"] <= 0:
            continue
        p = t["paso_km"]
        x0, yN = t["x0"] - p / 2, t["y0"] + p / 2
        x1, yS = t["x0"] + (t["nx"] - 0.5) * p, t["y0"] - (t["ny"] - 0.5) * p
        t["foto"] = hacer("foto-" + os.path.basename(t["archivo"]).replace(".bin", ".webp"), x0, x1, yN, yS, LADO_TESELA)
    cfg = FINAS.get(Z["zona"])
    Z["fotos_finas"] = []
    if cfg:
        from scipy.ndimage import distance_transform_edt
        tierra = H > 0
        franja = tierra & (distance_transform_edt(tierra) * P <= cfg["franja_km"])
        X100 = (np.arange(nx) + 0.5) * P - ancho / 2
        Y100 = alto / 2 - (np.arange(ny) + 0.5) * P
        for lon, lat in cfg["pueblos"].values():
            x, y = (lon - lonc) * kx, (lat - latc) * ky
            franja |= tierra & ((X100[None, :] - x) ** 2 + (Y100[:, None] - y) ** 2 <= cfg["franja_km"] ** 2)
        if "oeste_de" in cfg:
            franja &= (lonc + X100[None, :] / kx) < cfg["oeste_de"]
        if "caja" in cfg:
            co, cs, ce, cn = cfg["caja"]
            LON, LAT = lonc + X100[None, :] / kx, latc + Y100[:, None] / ky
            franja &= (LON >= co) & (LON <= ce) & (LAT >= cs) & (LAT <= cn)
        # Lo que se guarda de cada tesela: la franja más 300 m de margen (y el
        # mar cercano, que la foto de la orilla sirve igual). Fuera, transparente:
        # la página usa ahí la foto normal de la tesela y el webp pesa mucho menos.
        from scipy.ndimage import binary_dilation
        guardar = binary_dilation(franja, iterations=3)
        L = cfg["lado_km"]
        nti, ntj = math.ceil(ancho / L), math.ceil(alto / L)
        for tj in range(ntj):
            for ti in range(nti):
                x0, yN = -ancho / 2 + ti * L, alto / 2 - tj * L
                x1, yS = min(x0 + L, ancho / 2), max(yN - L, -alto / 2)
                cols = (X100 >= x0) & (X100 < x1)
                filas = (Y100 <= yN) & (Y100 > yS)
                if not franja[np.ix_(filas, cols)].any():
                    continue
                w = cfg["px"]
                h = max(2, int(round(w * (yN - yS) / (x1 - x0))))
                bbox = (lonc + x0 / kx, latc + yS / ky, lonc + x1 / kx, latc + yN / ky)
                xs = x0 + (np.arange(w) + 0.5) * (x1 - x0) / w
                ys = yN - (np.arange(h) + 0.5) * (yN - yS) / h
                ii = np.clip(((xs + ancho / 2) / P).astype(int), 0, nx - 1)
                jj = np.clip(((alto / 2 - ys) / P).astype(int), 0, ny - 1)
                dentro = guardar[jj[:, None], ii[None, :]]
                im, falta = foto(cfg.get("fuentes", [cfg["fuente"]]), bbox, w, h, cache, dentro)
                if Z["zona"] in SIN_AGUA_EN_TIERRA:
                    im = sin_agua(im, (altura(xs[None, :], ys[:, None]) < 0) | falta, (x1 - x0) * 1000 / w)
                ok = dentro & ~falta
                im[~ok] = np.median(im[ok], axis=0) if ok.any() else np.array([120, 120, 100])
                rgba = np.dstack([np.clip(im, 0, 255).astype(np.uint8), (ok * 255).astype(np.uint8)])
                nombre = f"fina-{ti}-{tj}.webp"
                f = os.path.join(carpeta_salida, nombre)
                Image.fromarray(rgba, "RGBA").save(f, "WEBP", quality=CALIDAD_FINA, method=6)
                Z["fotos_finas"].append({"archivo": os.path.relpath(f, os.path.dirname(ruta_json)), "x0": round(x0, 4), "x1": round(x1, 4), "yS": round(yS, 4), "yN": round(yN, 4)})
                print(f"  {nombre}: {w}×{h}, {os.path.getsize(f) // 1024} KB", flush=True)
        total = sum(os.path.getsize(os.path.join(os.path.dirname(ruta_json), t["archivo"])) for t in Z["fotos_finas"])
        print(f"  fotos finas: {len(Z['fotos_finas'])}, {total / 1e6:.1f} MB", flush=True)
    Z["fuentes_foto"] = {
        "pnoa": "Ortofoto: PNOA cedido por © Instituto Geográfico Nacional (scne.es), CC BY 4.0",
        "ign-fr": "Ortophoto : IGN BD ORTHO, Licence Ouverte 2.0",
        "dgt-pt": "Ortofotos 2021 © Direção-Geral do Território (DGT), CC BY 4.0",
        "dgt-pt-2018": "Ortofotos 2018 © Direção-Geral do Território (DGT), CC BY 4.0",
        "linz": "Aerial imagery: LINZ Basemaps, sourced from the LINZ Data Service, CC BY 4.0",
        "linz-s3-kaikoura": "Imagery: LINZ (Toitū Te Whenua), Canterbury 0.25m Rural Aerial Photos (2025) and New Zealand 10m Satellite Imagery (2025-2026), CC BY 4.0",
        "linz-s3-cook-strait": "Imagery: LINZ (Toitū Te Whenua), Wellington 0.075m Urban Aerial Photos (2025), Wellington 0.25m Rural Aerial Photos (2024-2025), Marlborough 0.25m Rural Aerial Photos (2023-2024) and New Zealand 10m Satellite Imagery (2025-2026), CC BY 4.0",
        "linz-s3": "Imagery: LINZ (Toitū Te Whenua), Auckland 0.25m Rural Aerial Photos (2024), Auckland 0.075m Urban Aerial Photos (2024-2025), Waikato 0.3m Rural Aerial Photos (2023-2024) and New Zealand 10m Satellite Imagery (2025-2026), CC BY 4.0",
    }
    Z["fuentes_foto"] = [Z["fuentes_foto"].get(f"{f}-{Z['zona']}", Z["fuentes_foto"][f]) for f in fuentes]
    json.dump(Z, open(ruta_json, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    with open(ruta_json, "a", encoding="utf-8") as fh:
        fh.write("\n")


if __name__ == "__main__":
    main()
