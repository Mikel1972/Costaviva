#!/usr/bin/env python3
"""Batimetría de la plataforma continental del MAPA → rejilla fina (25 m).

«Vacía el mar» (2026-12-12, Mikel: «sí» a usarla). Sin IA, gratis.

Fuente: Ministerio de Agricultura, Pesca y Alimentación (MAPA), «Batimetría
de la Plataforma Continental», isóbatas cada 5 m (−5 a −295 m), escala
1:50.000, CC BY 4.0 (hay que citar al MAPA como fuente y titular). La
descarga entera (871 MB, con reCAPTCHA) no hace falta: el MAPA la sirve por
OGC API Features (colección pesca:ccmm_batimetria_plataforma de
https://wmts.mapama.gob.es/sig-api/ogc/features/v1) y aquí se piden solo las
isóbatas que tocan la caja, en páginas de 2.000 (~245 MB de GeoJSON para
Bermeo–Getaria; se guardan en <cache> y no se vuelven a pedir).

Rejilla: misma proyección que preparar_datos.py del reel (equirectangular
centrada en la caja de la región, km). Interpolación lineal (Delaunay,
scipy griddata) entre los vértices de las isóbatas (aclarados a 15 m), la
tierra de la rejilla de 100 m (Copernicus DEM) como orilla y la rejilla de
100 m (EMODnet) donde no hay isóbatas a menos de 1,5 km. Fuera de ese
radio y en tierra, NaN: preparar.mjs pone ahí la de 100 m y funde el borde.

Uso:
  python3 -I mapa_plataforma.py <carpeta de trabajo de la región> <oeste> <sur> <este> <norte> <salida sin extensión> [cache]
  (p. ej. .../trabajo/vasco -2.95 43.30 -2.15 43.55 .../hr/mapa-bermeo-getaria)
Escribe <salida>.f32 (float32, fila 0 = norte, NaN sin dato) y <salida>.json.
"""
import json
import math
import os
import subprocess
import sys
import urllib.parse

import numpy as np
from scipy.interpolate import griddata
from scipy.spatial import cKDTree

API = "https://wmts.mapama.gob.es/sig-api/ogc/features/v1/collections/pesca:ccmm_batimetria_plataforma/items"
PASO_KM = 0.025
ACLARADO_KM = 0.015
RADIO_DATO_KM = 1.5


def bajar(bbox, cache):
    os.makedirs(cache, exist_ok=True)
    inicio, total = 0, None
    while total is None or inicio < total:
        f = os.path.join(cache, f"p{inicio}.json")
        if not os.path.exists(f) or os.path.getsize(f) == 0:
            q = urllib.parse.urlencode({"f": "json", "bbox": ",".join(map(str, bbox)), "limit": 2000, "startIndex": inicio})
            # curl: respeta el proxy del sistema y reintenta.
            subprocess.run(["curl", "-sf", "-m", "600", "--retry", "3", "-A", "Costaviva-vacia-el-mar/1.0", "-o", f, f"{API}?{q}"], check=True)
        with open(f, encoding="utf-8") as fh:
            d = json.load(fh)
        total = d["numberMatched"]
        yield d["features"]
        inicio += 2000


def main():
    carpeta, oeste, sur, este, norte, salida = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
    cache = sys.argv[7] if len(sys.argv) > 7 else salida + "-cache"
    D = json.load(open(os.path.join(carpeta, "datos.json"), encoding="utf-8"))
    caja = json.loads(D["firma"])[0]
    latc, lonc = (caja["sur"] + caja["norte"]) / 2, (caja["oeste"] + caja["este"]) / 2
    kx, ky = 111.32 * math.cos(math.radians(latc)), 110.57
    nx, ny, P = D["nx"], D["ny"], D["paso_km"]
    H = np.fromfile(os.path.join(carpeta, "alturas.f32"), dtype=np.float32).reshape(ny, nx)
    ancho, alto = nx * P, ny * P
    X100 = (np.arange(nx) + 0.5) * P - ancho / 2
    Y100 = alto / 2 - (np.arange(ny) + 0.5) * P

    # Rejilla fina en km, alineada a múltiplos del paso.
    xa, xb = (oeste - lonc) * kx, (este - lonc) * kx
    yb, ya = (sur - latc) * ky, (norte - latc) * ky
    xa, ya = math.floor(xa / PASO_KM) * PASO_KM, math.ceil(ya / PASO_KM) * PASO_KM
    tx, ty = int((xb - xa) / PASO_KM) + 1, int((ya - yb) / PASO_KM) + 1
    gx = xa + np.arange(tx) * PASO_KM
    gy = ya - np.arange(ty) * PASO_KM

    # Isóbatas → vértices aclarados (km, profundidad en m, negativa).
    margen = 0.02
    bbox = [oeste - margen, sur - margen, este + margen, norte + margen]
    px, py, pz = [], [], []
    n_lineas = 0
    for feats in bajar(bbox, cache):
        for ft in feats:
            g = ft["geometry"]
            partes = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
            z = float(ft["properties"]["contour"])
            for c in partes:
                a = np.asarray(c, dtype=np.float64)
                x, y = (a[:, 0] - lonc) * kx, (a[:, 1] - latc) * ky
                dentro = (x > xa - 1) & (x < xb + 1) & (y > yb - 1) & (y < ya + 1)
                if not dentro.any():
                    continue
                x, y = x[dentro], y[dentro]
                d = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(y)))])
                k = np.concatenate([[True], np.diff(np.floor(d / ACLARADO_KM)) > 0])
                px.append(x[k]); py.append(y[k]); pz.append(np.full(k.sum(), z))
                n_lineas += 1
    px, py, pz = np.concatenate(px), np.concatenate(py), np.concatenate(pz)
    print(f"{n_lineas} tramos de isóbata, {len(px)} vértices", flush=True)

    # Apoyos de la rejilla de 100 m: tierra (orilla) y mar lejos de las isóbatas.
    i0, i1 = np.searchsorted(X100, xa - 2), np.searchsorted(X100, xb + 2)
    j0, j1 = np.searchsorted(-Y100, -(ya + 2)), np.searchsorted(-Y100, -(yb - 2))
    XX, YY = np.meshgrid(X100[i0:i1], Y100[j0:j1])
    HH = H[j0:j1, i0:i1]
    arbol = cKDTree(np.column_stack([px, py]))
    dist100, _ = arbol.query(np.column_stack([XX.ravel(), YY.ravel()]), distance_upper_bound=RADIO_DATO_KM)
    apoyo = (HH.ravel() >= 0) | ~np.isfinite(dist100)
    ax, ay, az = XX.ravel()[apoyo], YY.ravel()[apoyo], np.minimum(HH.ravel()[apoyo], 0)
    print(f"{apoyo.sum()} apoyos de 100 m", flush=True)

    GX, GY = np.meshgrid(gx, gy)
    T = griddata(np.column_stack([np.concatenate([px, ax]), np.concatenate([py, ay])]), np.concatenate([pz, az]),
                 (GX, GY), method="linear").astype(np.float32)
    dist, _ = arbol.query(np.column_stack([GX.ravel(), GY.ravel()]), distance_upper_bound=RADIO_DATO_KM)
    sin_dato = ~np.isfinite(dist.reshape(T.shape))
    # Tierra según la de 100 m (Copernicus): NaN, la pone preparar.mjs.
    fi = np.clip((GX + ancho / 2) / P - 0.5, 0, nx - 1.001)
    fj = np.clip((alto / 2 - GY) / P - 0.5, 0, ny - 1.001)
    ii, jj = fi.astype(int), fj.astype(int)
    a, b = fi - ii, fj - jj
    ref = (H[jj, ii] * (1 - a) + H[jj, ii + 1] * a) * (1 - b) + (H[jj + 1, ii] * (1 - a) + H[jj + 1, ii + 1] * a) * b
    # Más profundo que la última isóbata (−295 m) ya no es dato del MAPA.
    T[sin_dato | (ref >= 0) | (T > -0.5) | (T < -300)] = np.nan
    T.tofile(salida + ".f32")
    meta = {"x0": round(float(xa), 4), "y0": round(float(ya), 4), "paso_km": PASO_KM, "nx": tx, "ny": ty,
            "fuente": "MAPA, Batimetría de la Plataforma Continental (isóbatas 1:50.000), CC BY 4.0",
            "caja_lonlat": [oeste, sur, este, norte]}
    json.dump(meta, open(salida + ".json", "w", encoding="utf-8"), ensure_ascii=False)
    con = np.isfinite(T)
    print(f"{salida}.f32: {tx}×{ty} a {PASO_KM * 1000:.0f} m, {100 * con.mean():.0f} % con dato, {np.nanmin(T):.0f}..{np.nanmax(T):.0f} m")


if __name__ == "__main__":
    main()
