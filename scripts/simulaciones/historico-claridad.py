#!/usr/bin/env python3
"""scripts/simulaciones/historico-claridad.py

Oleaje PASADO en las cámaras con turbidez, para entrenar el modelo de
claridad del agua de las simulaciones (CLAUDE.md «Simulaciones por
variable», 2026-12-09). Sin IA, sin Open-Meteo.

Lee el ANÁLISIS horario de IBI_ANALYSISFORECAST_WAV_005_005 (DOI
10.48670/moi-00025, dataset cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i; el
servicio guarda ~2 años de análisis) en la celda de mar de cada spot que
tiene lecturas en turbidez_historico, y deja una serie horaria compacta:

  <salida> (p. ej. /tmp/claridad-oleaje.json; no se guarda en el repo)
  { v, generado_en, atribucion, dois, dataset, inicio, horas,
    spots: { <slug>: { celda: [lat, lon], hs: [m], tp: [s] } } }

hs = VHM0 (altura significativa), tp = VTPK (periodo de pico). La lluvia, el
viento y las nubes del pasado NO salen de aquí: el entrenamiento
(entrenar-claridad.mjs) los lee del ERA5 ya guardado en el bucket
(pasado/<fecha>/<caja>.json) y de atmosfera/pasado/ (MET Norway).

Credenciales como descargar-ibi.py (COPERNICUSMARINE_SERVICE_USERNAME /
_PASSWORD). Uso:
  python historico-claridad.py --spots mar/spots.json --slugs a,b,c \
      --desde 2026-09-01 --hasta 2026-12-08 --salida claridad-oleaje.json
  python historico-claridad.py --prueba ...   (sintético, sin red)
Se lanza a mano (simulaciones.yml, parte «entrenar») cuando se quiera
reentrenar con más días; el robot diario guarda además el oleaje de cada
día en simulaciones/forzantes/ (no hace falta volver a bajar lo ya visto).
"""
import argparse
import json
import math
import os
import time
from datetime import datetime, timedelta, timezone

import numpy as np

DATASET = "cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i"
DOI = "10.48670/moi-00025"
VARIABLES = {"hs": "VHM0", "tp": "VTPK"}
ATRIBUCION = "Generated using E.U. Copernicus Marine Service Information"


def abrir_toolbox(inicio, fin):
    import copernicusmarine
    return copernicusmarine.open_dataset(
        dataset_id=DATASET, variables=list(VARIABLES.values()),
        start_datetime=inicio, end_datetime=fin, service="arco-time-series",
    )


def series(ds, celdas, inicio, horas):
    """{slug: {hs: [...], tp: [...]}} en el eje inicio..inicio+horas-1. Una
    hora sin dato del modelo queda null (nunca se rellena)."""
    import xarray as xr
    lats = ds["latitude"].values
    lons = ds["longitude"].values
    slugs = list(celdas)
    iy = [int(np.argmin(np.abs(lats - celdas[s][0]))) for s in slugs]
    ix = [int(np.argmin(np.abs(lons - celdas[s][1]))) for s in slugs]
    t0 = np.datetime64(inicio.replace(tzinfo=None), "ns")
    t1 = np.datetime64((inicio + timedelta(hours=horas - 1)).replace(tzinfo=None), "ns")
    sel = ds[list(VARIABLES.values())].isel(
        latitude=xr.DataArray(iy, dims="p"), longitude=xr.DataArray(ix, dims="p")
    ).sel(time=slice(t0, t1)).load()
    idx = (sel["time"].values.astype("datetime64[h]") - t0.astype("datetime64[h]")).astype(int)
    salida = {}
    for k, s in enumerate(slugs):
        fila = {}
        for corto, var in VARIABLES.items():
            arr = np.full(horas, np.nan)
            v = sel[var].transpose("p", "time").values[k]
            ok = (idx >= 0) & (idx < horas)
            arr[idx[ok]] = v[ok]
            fila[corto] = [None if not math.isfinite(x) else round(float(x), 2 if corto == "hs" else 1) for x in arr]
        salida[s] = fila
    return salida


def datos_prueba(celdas, inicio, horas):
    rng = np.random.default_rng(7)
    out = {}
    for s in celdas:
        base = 1 + 0.8 * np.sin(np.arange(horas) / 40.0) + rng.random(horas) * 0.2
        out[s] = {"hs": [round(float(x), 2) for x in base], "tp": [round(float(8 + 4 * x / 2), 1) for x in base]}
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--spots", required=True, help="mar/spots.json (para la celda de oleaje de cada spot)")
    ap.add_argument("--slugs", required=True, help="spots con cámara de turbidez, separados por comas")
    ap.add_argument("--desde", required=True)
    ap.add_argument("--hasta", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--prueba", action="store_true")
    a = ap.parse_args()
    t_ini = time.time()
    inst = json.load(open(a.spots, encoding="utf-8"))
    pedidos = [s for s in a.slugs.split(",") if s]
    celdas = {p["id"]: p["celda_ola"] for p in inst["puntos"] if p["id"] in pedidos and p.get("celda_ola")}
    faltan = sorted(set(pedidos) - set(celdas))
    if faltan:
        print(f"::warning::sin celda de oleaje: {', '.join(faltan)}")
    inicio = datetime.strptime(a.desde, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    fin = datetime.strptime(a.hasta, "%Y-%m-%d").replace(tzinfo=timezone.utc) + timedelta(hours=23)
    horas = int((fin - inicio).total_seconds() // 3600) + 1
    if a.prueba:
        datos = datos_prueba(celdas, inicio, horas)
    else:
        if not (os.environ.get("COPERNICUSMARINE_SERVICE_USERNAME") and os.environ.get("COPERNICUSMARINE_SERVICE_PASSWORD")):
            print("::error::Faltan COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD")
            raise SystemExit(1)
        ds = abrir_toolbox(inicio.strftime("%Y-%m-%dT%H:%M:%S"), fin.strftime("%Y-%m-%dT%H:%M:%S"))
        datos = series(ds, celdas, inicio, horas)
    salida = {
        "v": 1,
        "generado_en": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "atribucion": ATRIBUCION, "dois": [DOI], "dataset": DATASET,
        "inicio": inicio.strftime("%Y-%m-%dT%H:%M:%SZ"), "horas": horas, "prueba": bool(a.prueba),
        "spots": {s: {"celda": celdas[s], **datos[s]} for s in sorted(datos)},
    }
    with open(a.salida, "w", encoding="utf-8") as fh:
        json.dump(salida, fh, separators=(",", ":"))
    print(f"Oleaje pasado: {len(datos)} spots, {horas} h desde {a.desde}; {os.path.getsize(a.salida) / 1e6:.2f} MB; {time.time() - t_ini:.0f} s")


if __name__ == "__main__":
    main()
