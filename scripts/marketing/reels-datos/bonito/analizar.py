"""Cifras del formato «bonito»: ¿llega ya al Cantábrico el agua a la
temperatura que suele buscar el bonito del norte (Thunnus alalunga)?

Rango: 16-18 °C, la «ventana preferente» de temperatura de las capturas de
bonito en el Atlántico nordeste (Sagarminaga y Arrizabalaga 2010, Fisheries
Oceanography 19:121-134, DOI 10.1111/j.1365-2419.2010.00532.x, AZTI; con
cuadernos de pesca de 1987-2003 y temperatura de satélite; en julio y agosto,
dentro del golfo, capturas con agua algo más caliente). Se cita el dato, no
se copia el texto. Nunca dice que haya bonito: dice dónde está esa agua.

Por día: °C frente a cada puerto (celda de mar más cercana al punto de
formatos-zonas.json), km² de agua a 16-18 °C a la vista, y del último día la
distancia del puerto más cercano a esa agua.

Uso: python analizar.py --zona golfo-bizkaia --datos x.npz --salida cifras.json
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import geo  # noqa: E402

RANGO = (16.0, 18.0)


def celda_mar(sst0, lats, lons, lon, lat):
    """Índices de la celda de mar más cercana a (lon, lat)."""
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    dd = np.hypot((LO - lon) * np.cos(np.radians(lat)), LA - lat)
    dd[~np.isfinite(sst0)] = np.inf
    return np.unravel_index(int(np.argmin(dd)), dd.shape)


def llegada(serie, fechas, umbral=RANGO[0], seguidos=3):
    """Primer día desde el que la serie se queda ≥ umbral `seguidos` días; None si no."""
    for i in range(len(serie) - seguidos + 1):
        if all(v is not None and v >= umbral for v in serie[i:i + seguidos]):
            return fechas[i]
    return None


def analizar(z, d):
    sst, lats, lons = d["sst"], d["lats"], d["lons"]
    fechas = [str(f) for f in d["fechas"]]
    cfg = geo.config("bonito", z["id"])
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    dentro = (px >= 0) & (px < comun.W) & (py >= comun.MAP_Y0) & (py < comun.H)
    area_celda = (abs(lats[1] - lats[0]) * 111.32) * (abs(lons[1] - lons[0]) * 111.32 * np.cos(np.radians(LA)))
    puertos = []
    for nombre, lon, lat in cfg["puertos"]:
        j, i = celda_mar(sst[-1], lats, lons, lon, lat)
        serie = [None if not np.isfinite(v) else round(float(v), 2) for v in sst[:, j, i]]
        puertos.append({"nombre": nombre, "lon": lon, "lat": lat, "serie": serie, "llegada": llegada(serie, fechas)})
    banda = (sst >= RANGO[0]) & (sst <= RANGO[1])
    area = [round(float(area_celda[banda[k] & dentro].sum())) for k in range(len(fechas))]
    caliente = sst[-1] >= RANGO[0]
    dist = None
    cerca = None
    if caliente.any():
        mejor = None
        for p in puertos:
            dd = np.where(caliente, np.hypot((LO - p["lon"]) * 111.32 * np.cos(np.radians(p["lat"])), (LA - p["lat"]) * 111.32), np.inf)
            k = float(dd.min())
            if mejor is None or k < mejor[0]:
                mejor = (k, p["nombre"])
        dist, cerca = round(mejor[0]), mejor[1]
    visibles = sst[:, dentro & np.isfinite(sst[-1])]
    lo, hi = comun.escala(np.nanpercentile(visibles, 1), np.nanpercentile(visibles, 99), span_min=6.0)
    return {"zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "fechas": fechas, "rango": list(RANGO),
            "puertos": puertos, "area_km2": area, "dist_km": dist, "puerto_cerca": cerca, "escala": [lo, hi]}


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
    print(json.dumps({"area_km2": out["area_km2"][-5:], "dist_km": out["dist_km"], "puertos": [(p["nombre"], p["serie"][-1], p["llegada"]) for p in out["puertos"]]}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
