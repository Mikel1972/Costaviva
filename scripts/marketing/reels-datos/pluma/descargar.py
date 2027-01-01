"""Materia en suspensión (SPM, g/m³) de las últimas 4 semanas para el
formato «pluma» (¿hasta dónde llega el río en el mar?).

Copernicus Marine OCEANCOLOUR_ATL_BGC_L3_NRT_009_111, conjunto
«transp» (SPM, 1 km, diario, con huecos de nubes; DOI 10.48670/moi-00284;
el NRT guarda ~30 días). Licencia de Copernicus Marine (gratis, comercial con cita).

Uso: python descargar.py --zona id --salida x.npz [--hasta AAAA-MM-DD]
"""
import argparse
import datetime as dt
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
from afloramiento.descargar import abrir  # noqa: E402

SPM = {"dataset": "cmems_obs-oc_atl_bgc-transp_nrt_l3-multi-1km_P1D", "doi": "10.48670/moi-00284", "variables": ["SPM"]}
DIAS = 28


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hasta", default="")
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    fin = dt.date.fromisoformat(a.hasta) if a.hasta else dt.date.today()
    d = abrir(SPM, comun.caja(z), (fin - dt.timedelta(days=DIAS)).isoformat(), fin.isoformat())
    if len(d["fechas"]) < 10:
        sys.exit(f"{a.zona}: pocos días de SPM ({len(d['fechas'])})")
    np.savez_compressed(a.salida, spm=d["SPM"], lats=d["lats"], lons=d["lons"], fechas=d["fechas"], dataset=SPM["dataset"], doi=SPM["doi"])
    print(f"{a.zona}: SPM {d['fechas'][0]} → {d['fechas'][-1]}, {len(d['fechas'])} días, rejilla {d['SPM'].shape[1:]}, "
          f"celdas con dato el último día {int(np.isfinite(d['SPM'][-1]).sum())}", flush=True)


if __name__ == "__main__":
    main()
