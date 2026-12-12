"""Cifras del formato «corrientes»: hacia dónde y cuánto corre el agua.

En la caja `lectura` de la zona (p. ej. frente a Tarifa) se proyecta la
corriente media sobre el eje de la zona (positivo = `positivo`). Se cuentan
los cambios de sentido del día (con margen de 0,1 m/s para no contar ruido),
la máxima en nudos de cada sentido y la máxima a la vista. Es PREVISIÓN del
modelo con marea: el guion lo dice.

Uso: python analizar.py --zona id --datos x.npz --salida cifras.json
"""
import argparse
import json
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402

NUDOS = 1.943844


def cambios_de_sentido(serie, margen=0.1):
    signo, n = 0, 0
    for x in serie:
        s = 1 if x > margen else -1 if x < -margen else 0
        if s and signo and s != signo:
            n += 1
        if s:
            signo = s
    return n


def analizar(z, d):
    u, v, lats, lons = d["u"], d["v"], d["lats"], d["lons"]
    L = z["lectura"]
    lo0, la0, lo1, la1 = L["caja"]
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    caja = (LO >= lo0) & (LO <= lo1) & (LA >= la0) & (LA <= la1) & np.isfinite(u).all(axis=0)
    if caja.sum() < 2:
        raise SystemExit(f"{z['id']}: la caja de lectura no tiene mar en el modelo")
    eje = math.radians(L["eje"])
    ex, ey = math.sin(eje), math.cos(eje)
    along = np.array([float(np.mean(u[i][caja] * ex + v[i][caja] * ey)) for i in range(len(u))])
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    vista = (px >= 0) & (px < comun.W) & (py >= comun.MAP_Y0) & (py <= comun.VISIBLE_Y[1])
    rap = np.hypot(u, v)
    tope = float(np.nanmax(np.where(vista, rap, np.nan)))
    return {
        "zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "modelo": str(d["modelo"]), "tz": str(d["tz"]),
        "horas": [str(h) for h in d["horas"]],
        "lectura": [round(x * NUDOS, 2) for x in along],
        "cambios": cambios_de_sentido(along),
        "max_positivo": round(float(max(along.max(), 0)) * NUDOS, 2),
        "max_negativo": round(float(max(-along.min(), 0)) * NUDOS, 2),
        "max_vista": round(tope * NUDOS, 2),
        "escala": [0, float(max(2, math.ceil(tope * NUDOS)))],
    }


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--datos", required=True)
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    d = np.load(a.datos, allow_pickle=False)
    out = analizar(z, {k: d[k] for k in d.files})
    with open(a.salida, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ("cambios", "max_positivo", "max_negativo", "max_vista")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
