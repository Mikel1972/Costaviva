"""Previsión de oleaje de una zona para el formato «temporal» (sin IA).

Copernicus Marine: IBI (0,027°, horaria) en España y Portugal, global
(0,083°, cada 3 h) en NZ. Altura significativa (VHM0) y dirección de donde
viene (VMDR) desde ahora a `--horas`. Guarda un .npz con olas, dir, lats,
lons, horas (UTC), dataset y doi.

Temporal de costa (zonas con `temporal.<id>` en formatos-zonas.json,
2026-12-17): además, el nivel del mar (zos, con la marea) de IBI en la franja
de las ciudades, para la «hora peligrosa» (ola grande + pleamar).

Uso: python descargar.py --zona id --salida x.npz [--horas 132]
"""
import argparse
import datetime as dt
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import descarga  # noqa: E402
import geo  # noqa: E402


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--horas", type=int, default=132)
    p.add_argument("--fecha", default="", help="no se usa (mismos argumentos que otros formatos)")
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    prods = comun.zonas()["productos"]
    prod = prods["olas-glo" if z["mercado"] == "nz" else "olas-ibi"]
    ahora = dt.datetime.now(dt.timezone.utc).replace(minute=0, second=0, microsecond=0)
    d = descarga.abrir(prod, comun.caja(z), (ahora - dt.timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M:%S"),
                       (ahora + dt.timedelta(hours=a.horas)).strftime("%Y-%m-%dT%H:%M:%S"))
    if len(d["horas"]) < 12:
        sys.exit(f"{a.zona}: pocas horas de previsión ({len(d['horas'])})")
    extra = {}
    costa = geo.config("temporal", z["id"])
    if costa:
        # Solo la franja de las ciudades (la marea se lee en la celda de mar más cercana).
        cs = costa["ciudades"]
        caja_n = (min(c[1] for c in cs) - 0.25, min(c[2] for c in cs) - 0.25, max(c[1] for c in cs) + 0.25, max(c[2] for c in cs) + 0.25)
        pn = prods["nivel-ibi"]
        n = descarga.abrir(pn, caja_n, (ahora - dt.timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M:%S"),
                           (ahora + dt.timedelta(hours=a.horas)).strftime("%Y-%m-%dT%H:%M:%S"))
        extra = dict(nivel=n["zos"], nivel_lats=n["lats"], nivel_lons=n["lons"], nivel_horas=n["horas"],
                     nivel_dataset=pn["dataset"], nivel_doi=pn["doi"])
        print(f"{a.zona}: nivel del mar {len(n['horas'])} horas, de {np.nanmin(n['zos']):.2f} a {np.nanmax(n['zos']):.2f} m", flush=True)
    np.savez_compressed(a.salida, olas=d["VHM0"], dir=d["VMDR"], lats=d["lats"], lons=d["lons"], horas=d["horas"],
                        dataset=prod["dataset"], doi=prod["doi"], modelo=prod["modelo"], **extra)
    print(f"{a.zona}: {len(d['horas'])} horas {d['horas'][0]} → {d['horas'][-1]}, máx {np.nanmax(d['VHM0']):.1f} m", flush=True)


if __name__ == "__main__":
    main()
