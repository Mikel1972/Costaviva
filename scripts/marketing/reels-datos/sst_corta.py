"""Temperatura del agua L4 de los últimos días de una zona (formatos nuevos,
2026-12-13): la misma descarga que sst/descargar.py (Copernicus Marine,
producto de zonas.json) sin el año anterior y con menos días.

Uso desde los descargar.py de frentes, bonito y afloramiento.
"""
import datetime as dt
import sys

import numpy as np

import comun
from sst.descargar import abrir


def bajar(zid, dias, hasta="", minimo=None, caja=None):
    z, prod = comun.zona(zid)
    c = caja or comun.caja(z)
    fin = dt.date.fromisoformat(hasta) if hasta else dt.date.today()
    desde = fin - dt.timedelta(days=dias + 4)
    v, lats, lons, fechas = abrir(prod["dataset"], c, desde.isoformat(), fin.isoformat())
    ok = [i for i in range(len(fechas)) if np.isfinite(v[i]).mean() > 0.05]
    v = v[ok][-dias:]
    fechas = [fechas[i] for i in ok][-dias:]
    if len(fechas) < (minimo or max(3, dias // 2)):
        sys.exit(f"{zid}: pocos días con datos ({len(fechas)})")
    return {"sst": v.astype(np.float32), "lats": lats, "lons": lons, "fechas": np.array(fechas),
            "dataset": prod["dataset"], "doi": prod["doi"], "producto": z["producto"]}
