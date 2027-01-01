#!/usr/bin/env python3
"""Costa fina (25 m) con el LiDAR de LINZ para «Vacía el mar» en NZ (2026-12-14).

Sin IA, gratis, sin clave. En las zonas de GEBCO (150 m) la orilla salía en
escalones al acercarse al puerto del reel (Kaikōura). Esto hace una rejilla
de 25 m en una caja pequeña alrededor del puerto:
  - tierra: LINZ (Toitū Te Whenua), New Zealand LiDAR 1m DEM (CC BY 4.0),
    bucket público nz-elevation, media de cada celda (linz_nz.mosaico);
  - mar a menos de 1 km de esa tierra: la rejilla gruesa (GEBCO) remuestreada
    y como mucho a −0,5 m, para que la orilla sea la del LiDAR;
  - el resto, NaN: preparar.mjs pone ahí la rejilla gruesa y funde el borde.
Misma proyección que preparar_datos.py del reel; salida como la de
mapa_plataforma.py, para `finos` con formato "rejilla" de preparar.mjs.

Uso:
  python3 -I costa_fina_nz.py <regiones/<id>.json> <carpeta de trabajo> <oeste> <sur> <este> <norte> <salida sin extensión>
  (Kaikōura: ... 173.62 -42.47 173.75 -42.37 <hr>/linz-kaikoura)
"""
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import linz_nz  # noqa: E402
from rasterio.warp import Resampling  # noqa: E402
from scipy.ndimage import distance_transform_edt, map_coordinates  # noqa: E402

PASO_KM = 0.025
MAR_KM = 1.0


def main():
    region, carpeta, (oeste, sur, este, norte), salida = sys.argv[1], sys.argv[2], map(float, sys.argv[3:7]), sys.argv[7]
    D = json.load(open(os.path.join(carpeta, "datos.json"), encoding="utf-8"))
    nx, ny, P = D["nx"], D["ny"], D["paso_km"]
    H = np.fromfile(os.path.join(carpeta, "alturas.f32"), dtype=np.float32).reshape(ny, nx)
    ancho, alto = nx * P, ny * P
    c = json.load(open(region, encoding="utf-8"))["caja"]
    latc, lonc = (c["sur"] + c["norte"]) / 2, (c["oeste"] + c["este"]) / 2
    kx, ky = 111.32 * math.cos(math.radians(latc)), 110.57
    xa, xb = (oeste - lonc) * kx, (este - lonc) * kx
    ya, yb = (norte - latc) * ky, (sur - latc) * ky
    tx, ty = int((xb - xa) / PASO_KM) + 1, int((ya - yb) / PASO_KM) + 1
    gx = xa + np.arange(tx) * PASO_KM
    gy = ya - np.arange(ty) * PASO_KM
    # LiDAR a 4× (≈ 6 m) y media de 4×4 por celda de 25 m.
    F = 4
    bbox = (lonc + (xa - PASO_KM / 2) / kx, latc + (yb - PASO_KM / 2) / ky, lonc + (xb + PASO_KM / 2) / kx, latc + (ya + PASO_KM / 2) / ky)
    M = linz_nz.mosaico([linz_nz.DEM], bbox, tx * F, ty * F, os.path.join(carpeta, "cache-linz"), bandas=(1,), remuestreo=Resampling.average)[:, :, 0]
    M[M < 0.2] = np.nan   # el DEM trae el mar a 0 m dentro de cada hoja
    bl = M.reshape(ty, F, tx, F).transpose(0, 2, 1, 3).reshape(ty, tx, F * F)
    con = np.isfinite(bl).sum(axis=2)
    tierra = con >= (F * F) / 2
    media = np.where(con > 0, np.nansum(bl, axis=2) / np.maximum(con, 1), np.nan)
    # Rejilla gruesa en cada punto (bilineal).
    fi = (gx[None, :] + ancho / 2) / P - 0.5 + 0 * gy[:, None]
    fj = (alto / 2 - gy[:, None]) / P - 0.5 + 0 * gx[None, :]
    ref = map_coordinates(H, [fj, fi], order=1, mode="nearest")
    T = np.full((ty, tx), np.nan, dtype=np.float32)
    T[tierra] = np.maximum(media[tierra], 0.5)
    cerca = (distance_transform_edt(~tierra) * PASO_KM <= MAR_KM) & ~tierra
    T[cerca] = np.minimum(ref[cerca], -0.5)
    T.tofile(salida + ".f32")
    meta = {"x0": round(float(xa), 4), "y0": round(float(ya), 4), "paso_km": PASO_KM, "nx": tx, "ny": ty,
            "fuente": "LINZ (Toitū Te Whenua), New Zealand LiDAR 1m DEM, CC BY 4.0", "caja_lonlat": [oeste, sur, este, norte]}
    json.dump(meta, open(salida + ".json", "w", encoding="utf-8"), ensure_ascii=False)
    print(f"{salida}.f32: {tx}×{ty} a 25 m, tierra LiDAR {tierra.mean() * 100:.0f} %, mar cercano {cerca.mean() * 100:.0f} %")


if __name__ == "__main__":
    main()
