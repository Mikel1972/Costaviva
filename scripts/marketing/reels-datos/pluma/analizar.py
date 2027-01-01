"""Cifras del formato «pluma»: hasta dónde llega el agua turbia del río.

1. Compuesto sin nubes: cada día, cada celda toma el último dato de SPM de
   ese día o de los EDAD_MAX anteriores (el L3 tiene huecos de nubes).
2. Pluma = celdas con SPM ≥ UMBRAL_SPM unidas (8 vecinos) a la desembocadura
   (semillas a ≤ SEMILLA_KM de la boca de formatos-zonas.json), hasta
   TOPE_KM. Se mide su extensión (km de la boca a la celda más lejana) y su
   área. Agua turbia «unida a la desembocadura»: tras un temporal también
   puede ser fondo revuelto; el texto no dice más de lo que mide.
3. Mediana de la extensión en la ventana: el disparador compara el último
   día con ella (el NRT solo guarda ~30 días; no hay percentil 95 de años).

Uso: python analizar.py --zona id --datos x.npz --salida cifras.json
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import geo  # noqa: E402

UMBRAL_SPM = 4.0   # g/m³
EDAD_MAX = 4       # días
SEMILLA_KM = 8.0
TOPE_KM = 35.0     # más lejos ya suele ser la franja turbia de toda la costa
                   # (ensayo del 2026-12-13: el 22-11 «70 km» era la costa entera)


def compuesto(stack, edad_max=EDAD_MAX):
    """(campos, edades): último dato válido de cada celda en los edad_max días anteriores."""
    out = np.full(stack.shape, np.nan, np.float32)
    edad = np.full(stack.shape, -1, np.int16)
    for k in range(stack.shape[0]):
        for e in range(edad_max + 1):
            if k - e < 0:
                break
            hueco = ~np.isfinite(out[k]) & np.isfinite(stack[k - e])
            out[k][hueco] = stack[k - e][hueco]
            edad[k][hueco] = e
    return out, edad


def distancias(lats, lons, lon, lat):
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    return np.hypot((LO - lon) * 111.32 * np.cos(np.radians(lat)), (LA - lat) * 111.32)


def pluma(campo, dist, umbral=UMBRAL_SPM):
    """Máscara de la pluma unida a la boca, o None si no hay dato junto a la boca."""
    semillas = (dist <= SEMILLA_KM) & np.isfinite(campo)
    if not semillas.any():
        return None
    turbia = np.isfinite(campo) & (campo >= umbral) & (dist <= TOPE_KM)
    et, _ = geo.componentes(turbia)
    unidas = set(et[semillas & turbia].tolist()) - {0}
    return np.isin(et, list(unidas)) if unidas else np.zeros_like(turbia)


def analizar(z, d):
    cfg = geo.config("pluma", z["id"])
    lats, lons = d["lats"], d["lons"]
    fechas = [str(f) for f in d["fechas"]]
    blon, blat = cfg["boca"]
    dist = distancias(lats, lons, blon, blat)
    area_celda = abs(lats[1] - lats[0]) * 111.32 * abs(lons[1] - lons[0]) * 111.32 * np.cos(np.radians(blat))
    campos, edades = compuesto(d["spm"])
    km, area, edad = [], [], []
    for k in range(len(fechas)):
        m = pluma(campos[k], dist)
        if m is None:
            km.append(None), area.append(None), edad.append(None)
            continue
        km.append(round(float(dist[m].max()), 1) if m.any() else 0.0)
        area.append(round(float(m.sum() * area_celda)))
        cerca = (dist <= SEMILLA_KM) & np.isfinite(campos[k])
        edad.append(int(edades[k][cerca].min()))
    con = [x for x in km if x is not None]
    ultimo = None
    for k in range(len(fechas) - 1, -1, -1):
        if km[k] is not None:
            ultimo = {"fecha": fechas[k], "km": km[k], "area": area[k], "edad": edad[k], "indice": k}
            break
    mx = campos[np.isfinite(campos)]
    return {"zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "rio": cfg["rio"], "del": cfg["del"], "boca": cfg["boca"],
            "pueblo": cfg["pueblo"], "fechas": fechas, "km": km, "area": area, "edad": edad,
            "mediana_km": round(float(np.median(con)), 1) if con else None, "ultimo": ultimo, "umbral_spm": UMBRAL_SPM, "tope_km": TOPE_KM,
            "escala": [-0.5, round(float(max(1.0, np.log10(max(10.0, np.nanpercentile(mx, 99.5))))), 2) if mx.size else 1.7]}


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
    print(json.dumps({k: out[k] for k in ("km", "mediana_km", "ultimo")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
