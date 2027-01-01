"""Previsión de oleaje de una zona para el formato «temporal» (sin IA).

Copernicus Marine: IBI (0,027°, horaria) en España y Portugal, global
(0,083°, cada 3 h) en NZ. Altura significativa (VHM0) y dirección de donde
viene (VMDR) desde ahora a `--horas`. Guarda un .npz con olas, dir, lats,
lons, horas (UTC), dataset y doi.

Temporal de costa (zonas con `temporal.<id>` en formatos-zonas.json,
2026-12-17): además, el nivel del mar (zos, con la marea) de IBI en la franja
de las ciudades, para la «hora peligrosa» (ola grande + pleamar).

«El miércoles es día de lubina» (2026-12-20, `modo: "lubina"` en
formatos-zonas.json): sin nivel del mar; además el periodo de pico (VTPK,
para el aviso del mar de fondo que vuelve) y la turbidez MEDIDA por satélite
(SPM del OCEANCOLOUR_ATL_BGC_L3_NRT_009_111, la del formato «pluma») de los
últimos `spm.dias` días en la caja `spm.caja`.

«La ola de la previsión no es la que rompe en tu orilla» (2026-12-20,
`modo: "fondo"`): como la lubina, con el periodo de pico (VTPK), sin
turbidez ni nivel del mar. Desde 3 h antes de ahora: la hora del vídeo de la
observación solo entra si es de hoy (si no, el guion usa la cifra apuntada).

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


def spm_lubina(cfg, hoy):
    """Turbidez medida por satélite (SPM, g/m³) de los últimos días en la caja de la vista del golfo."""
    from afloramiento.descargar import abrir
    from pluma.descargar import SPM
    d = abrir(SPM, tuple(cfg["caja"]), (hoy - dt.timedelta(days=int(cfg["dias"]))).isoformat(), hoy.isoformat())
    if not len(d["fechas"]):
        sys.exit("lubina: sin datos de turbidez del satélite")
    print(f"lubina: SPM {d['fechas'][0]} → {d['fechas'][-1]}, {len(d['fechas'])} días", flush=True)
    return dict(spm=d["SPM"], spm_lats=d["lats"], spm_lons=d["lons"], spm_fechas=d["fechas"], spm_dataset=SPM["dataset"], spm_doi=SPM["doi"])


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
    costa = geo.config("temporal", z["id"])
    lubina = bool(costa) and costa.get("modo") == "lubina"
    fondo = bool(costa) and costa.get("modo") == "fondo"
    if lubina or fondo:
        prod = {**prod, "variables": prod["variables"] + ["VTPK"]}
    d = descarga.abrir(prod, comun.caja(z), (ahora - dt.timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M:%S"),
                       (ahora + dt.timedelta(hours=a.horas)).strftime("%Y-%m-%dT%H:%M:%S"))
    if len(d["horas"]) < 12:
        sys.exit(f"{a.zona}: pocas horas de previsión ({len(d['horas'])})")
    extra = {}
    if lubina:
        extra = spm_lubina(costa["spm"], ahora.date())
        extra["periodo"] = d["VTPK"]
    elif fondo:
        extra = {"periodo": d["VTPK"]}
    elif costa:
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
