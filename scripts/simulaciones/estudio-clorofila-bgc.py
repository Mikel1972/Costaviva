#!/usr/bin/env python3
"""scripts/simulaciones/estudio-clorofila-bgc.py

¿Sirve el modelo biogeoquímico de Copernicus para prever la clorofila que ve
el satélite en los spots? Estudio que decidió el método de la clorofila de
las simulaciones (CLAUDE.md «Simulaciones por variable», 2026-12-09). Sin IA.
Se lanza a mano para repetirlo (no lo usa el robot).

Compara, en la celda de cada spot de España y Portugal (a 2 celdas o más de
tierra) y con el satélite como verdad (OCEANCOLOUR_ATL_BGC_L4_NRT_009_116,
DOI 10.48670/moi-00288):
  - modelo crudo: chl de superficie de IBI_ANALYSISFORECAST_BGC_005_004
    (DOI 10.48670/moi-00026, cmems_mod_ibi_bgc_anfc_0.027deg-3D_P1D-m)
  - modelo calibrado: + el sesgo medio en log10 (satélite − modelo) del spot
    con los días anteriores (≥ 5)
  - persistencia: el último dato del satélite (2 días antes de la emisión)
  - lo normal: la media en log10 del satélite del spot hasta ese día
  - persistencia amortiguada: lo normal + 0,6 · (último − lo normal)
Con el ANÁLISIS del modelo, no con su previsión (Copernicus no guarda las
previsiones pasadas): es una cota optimista; si ni así gana a la
persistencia, la previsión tampoco.

Uso (credenciales como descargar-ibi.py):
  python estudio-clorofila-bgc.py --puntos puntos.json --desde 2026-11-10 --hasta 2026-12-07
Resultado (2026-12-09, 105 spots, 10/11-7/12; ver EVALUACION.md): error
medio en log10 a 1 día 0,304 calibrado y 0,360 crudo frente a 0,264 de la
persistencia, 0,260 de lo normal y 0,244 de la persistencia amortiguada.
"""
import argparse
import json
import math
from datetime import date, timedelta

import numpy as np

MODELO = "cmems_mod_ibi_bgc_anfc_0.027deg-3D_P1D-m"
SATELITE = "cmems_obs-oc_atl_bgc-plankton_nrt_l4-gapfree-multi-1km_P1D"


def dilatar(m):
    s = m.copy()
    s[1:, :] |= m[:-1, :]
    s[:-1, :] |= m[1:, :]
    s[:, 1:] |= m[:, :-1]
    s[:, :-1] |= m[:, 1:]
    s[1:, 1:] |= m[:-1, :-1]
    s[1:, :-1] |= m[:-1, 1:]
    s[:-1, 1:] |= m[1:, :-1]
    s[:-1, :-1] |= m[1:, 1:]
    return s


def series(puntos, desde, hasta):
    import copernicusmarine as cm
    import xarray as xr
    dm = cm.open_dataset(dataset_id=MODELO, variables=["chl"], start_datetime=desde, end_datetime=hasta,
                         minimum_depth=0, maximum_depth=1, service="arco-time-series")["chl"]
    if "depth" in dm.dims:
        dm = dm.isel(depth=int(np.argmin(np.abs(dm["depth"].values))))
    ds = cm.open_dataset(dataset_id=SATELITE, variables=["CHL"], start_datetime=desde, end_datetime=hasta,
                         service="arco-time-series")["CHL"]
    la_m, lo_m = dm["latitude"].values, dm["longitude"].values
    la_s, lo_s = ds["latitude"].values, ds["longitude"].values
    mar = np.isfinite(dm.isel(time=-1).values)
    anillo, frente = np.zeros(mar.shape, int), ~mar
    for k in range(1, 4):
        n = dilatar(frente)
        anillo[n & ~frente & mar] = k
        frente = n
    anillo[mar & (anillo == 0)] = 9
    elegidos, im, jm, is_, js = [], [], [], [], []
    for p in puntos:
        iy0, ix0 = int(np.argmin(abs(la_m - p["lat"]))), int(np.argmin(abs(lo_m - p["lon"])))
        y0, x0 = max(0, iy0 - 10), max(0, ix0 - 10)
        sub = anillo[y0:iy0 + 11, x0:ix0 + 11] >= 2
        if not sub.any():
            continue
        yy, xx = np.nonzero(sub)
        d = (la_m[y0 + yy] - p["lat"]) ** 2 + ((lo_m[x0 + xx] - p["lon"]) * math.cos(math.radians(p["lat"]))) ** 2
        k = int(np.argmin(d))
        iy, ix = y0 + yy[k], x0 + xx[k]
        elegidos.append(p["id"]); im.append(iy); jm.append(ix)
        is_.append(int(np.argmin(abs(la_s - la_m[iy]))))
        js.append(int(np.argmin(abs(lo_s - lo_m[ix]))))
    vm = dm.isel(latitude=xr.DataArray(im, dims="p"), longitude=xr.DataArray(jm, dims="p")).load()
    vs = ds.isel(latitude=xr.DataArray(is_, dims="p"), longitude=xr.DataArray(js, dims="p")).load()
    tm = [str(t)[:10] for t in vm["time"].values]
    ts = [str(t)[:10] for t in vs["time"].values]
    out = {}
    for k, s in enumerate(elegidos):
        out[s] = {"mod": {d: float(x) for d, x in zip(tm, vm.values[:, k]) if np.isfinite(x) and x > 0},
                  "sat": {d: float(x) for d, x in zip(ts, vs.values[:, k]) if np.isfinite(x) and x > 0}}
    return out


def estudio(datos, retraso=2, leads=(1, 2, 3)):
    """{lead: {metodo: error medio en log10}} y el número de pares."""
    dias = sorted({d for v in datos.values() for d in v["sat"]})
    mas = lambda d, n: (date.fromisoformat(d) + timedelta(days=n)).isoformat()
    tabla = {}
    for lead in leads:
        err = {"calibrado": [], "crudo": [], "persistencia": [], "normal": [], "amortiguada": []}
        for v in datos.values():
            sat = {d: math.log10(x) for d, x in v["sat"].items()}
            mod = {d: math.log10(x) for d, x in v["mod"].items()}
            for D in dias:
                T, P = mas(D, lead), mas(D, -retraso)
                if T not in sat or P not in sat or T not in mod:
                    continue
                prev = [(sat[d], mod[d]) for d in sat if d <= P and d in mod]
                if len(prev) < 5:
                    continue
                sesgo = sum(a - b for a, b in prev) / len(prev)
                normal = sum(a for a, _ in prev) / len(prev)
                err["calibrado"].append(abs(mod[T] + sesgo - sat[T]))
                err["crudo"].append(abs(mod[T] - sat[T]))
                err["persistencia"].append(abs(sat[P] - sat[T]))
                err["normal"].append(abs(normal - sat[T]))
                err["amortiguada"].append(abs(normal + 0.6 * (sat[P] - normal) - sat[T]))
        tabla[lead] = {k: round(sum(e) / len(e), 3) if e else None for k, e in err.items()}
        tabla[lead]["pares"] = len(err["crudo"])
    return tabla


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--puntos", required=True)
    ap.add_argument("--desde", required=True)
    ap.add_argument("--hasta", required=True)
    a = ap.parse_args()
    with open(a.puntos, encoding="utf-8") as fh:
        puntos = [p for p in json.load(fh) if p.get("tipo", "spot") == "spot"]
    datos = series(puntos, a.desde, a.hasta)
    t = estudio(datos)
    print(f"Clorofila en {len(datos)} spots ({a.desde}..{a.hasta}); error medio en log10 frente al satélite:")
    print("| días | pares | modelo calibrado | modelo crudo | persistencia | lo normal | persistencia amortiguada |")
    print("|---|---|---|---|---|---|---|")
    for lead, f in t.items():
        print(f"| {lead} | {f['pares']} | {f['calibrado']} | {f['crudo']} | {f['persistencia']} | {f['normal']} | {f['amortiguada']} |")


if __name__ == "__main__":
    main()
