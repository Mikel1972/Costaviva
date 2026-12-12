"""Cifras reales de la zona para elegir el gancho del reel (sin IA).

Lee el .npz de descargar.py y escribe un JSON con:
  serie       media diaria de la franja costera (celdas de mar a menos de
              ~12 km de tierra, dentro de las cajas `franja` de la zona)
  cambio      del primer al último día de cada ventana (8 y 12 semanas)
  anomalia    último día frente a la media de los 7 días centrados en la
              misma fecha del año anterior (mismas celdas)
  extremos    celda costera más templada y más fría del último día, con el
              pueblo rotulado más cercano y su distancia
  escala      límites redondos de la barra de colores
Todo sale de los datos: el guion (formatos/sst.mjs) solo elige y redacta.

Uso: python analizar.py --zona id --datos x.npz --salida cifras.json
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402

KM_COSTA = 12.0


def cargar(ruta):
    d = np.load(ruta, allow_pickle=False)
    return {k: d[k] for k in d.files}


def mascara_tierra(z):
    """Fracción de tierra (0..1) a la resolución del mapa del vídeo."""
    return np.asarray(Image.open(os.path.join(comun.AQUI, "mascaras", f"{z['id']}.png")), np.float32) / 255.0


def celdas_costeras(z, lats, lons, mar):
    """Celdas de mar (de la rejilla de Copernicus) a menos de KM_COSTA de tierra, dentro de la franja."""
    c = comun.caja(z)
    tierra = mascara_tierra(z) > 0.5
    # Rejilla gruesa (1/6) y dilatación hasta KM_COSTA.
    F = 6
    t = tierra[: tierra.shape[0] // F * F, : tierra.shape[1] // F * F]
    t = t.reshape(t.shape[0] // F, F, t.shape[1] // F, F).any(axis=(1, 3))
    km_px = (c[2] - c[0]) * 111.32 * math.cos(math.radians((c[1] + c[3]) / 2)) / t.shape[1]
    pasos = max(1, int(round(KM_COSTA / km_px)))
    cerca = t.copy()
    for _ in range(pasos):
        n = cerca.copy()
        n[1:] |= cerca[:-1]; n[:-1] |= cerca[1:]
        n[:, 1:] |= cerca[:, :-1]; n[:, :-1] |= cerca[:, 1:]
        cerca = n
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    x, y = comun.a_pixel(c, LO, LA)
    dentro = (x >= 0) & (x < comun.W) & (y >= comun.MAP_Y0) & (y < comun.H)
    ix = np.clip((x / F).astype(int), 0, cerca.shape[1] - 1)
    iy = np.clip(((y - comun.MAP_Y0) / F).astype(int), 0, cerca.shape[0] - 1)
    sel = dentro & mar & cerca[iy, ix]
    if z.get("franja"):
        en = np.zeros_like(sel)
        for lo0, la0, lo1, la1 in z["franja"]:
            en |= (LO >= lo0) & (LO <= lo1) & (LA >= la0) & (LA <= la1)
        sel &= en
    return sel, dentro


def km(lon1, lat1, lon2, lat2):
    x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
    return 6371 * math.hypot(x, math.radians(lat2 - lat1))


def cercano(z, lon, lat):
    mejor = min(z["lugares"], key=lambda l: km(lon, lat, l[1], l[2]))
    return mejor[0], round(km(lon, lat, mejor[1], mejor[2]), 1)


def r1(x):
    return None if x is None or not np.isfinite(x) else round(float(x), 2)


def analizar(z, d):
    sst, lats, lons, fechas = d["sst"], d["lats"], d["lons"], [str(f) for f in d["fechas"]]
    mar = np.isfinite(sst).all(axis=0)
    costa, dentro = celdas_costeras(z, lats, lons, mar)
    if costa.sum() < 6:
        raise SystemExit(f"{z['id']}: muy pocas celdas de costa ({int(costa.sum())})")
    serie = [float(np.mean(sst[i][costa])) for i in range(len(fechas))]
    out = {"zona": z["id"], "fechas": [fechas[0], fechas[-1]], "dias": len(fechas),
           "celdas_costa": int(costa.sum()), "km_costa": KM_COSTA,
           "serie": [round(v, 2) for v in serie], "dias_fechas": fechas, "dataset": str(d["dataset"]), "doi": str(d["doi"])}
    cambios = {}
    for semanas in (6, 8, 12):
        n = semanas * 7
        if len(serie) > n:
            cambios[str(semanas)] = {"desde": fechas[-1 - n], "hasta": fechas[-1],
                                     "inicio": r1(serie[-1 - n]), "fin": r1(serie[-1]),
                                     "delta": r1(serie[-1] - serie[-1 - n])}
    out["cambio"] = cambios
    hu = d["hace_un_ano"]
    fa = [str(f) for f in d["fechas_hace_un_ano"]]
    ok = costa & np.isfinite(hu)
    if fa and ok.sum() >= 0.8 * costa.sum():
        antes = float(np.mean(hu[ok]))
        ahora = float(np.mean(sst[-1][ok]))
        out["anomalia"] = {"fecha": fechas[-1], "fechas_antes": [fa[0], fa[-1]], "antes": r1(antes),
                           "ahora": r1(ahora), "delta": r1(ahora - antes)}
    else:
        out["anomalia"] = None
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    a_la_vista = (px >= comun.VISIBLE_X[0] + 60) & (px <= comun.VISIBLE_X[1] - 60) & (py >= comun.VISIBLE_Y[0]) & (py <= comun.VISIBLE_Y[1])
    ult = np.where(costa & a_la_vista, sst[-1], np.nan)
    ext = {}
    for clave, f in (("calida", np.nanargmax), ("fria", np.nanargmin)):
        i = f(ult)
        lon, lat = float(LO.flat[i]), float(LA.flat[i])
        pueblo, dist = cercano(z, lon, lat)
        ext[clave] = {"valor": r1(ult.flat[i]), "lon": round(lon, 3), "lat": round(lat, 3), "pueblo": pueblo, "km": dist}
    ext["delta"] = r1(ext["calida"]["valor"] - ext["fria"]["valor"])
    out["extremos"] = ext
    visibles = sst[:, dentro & mar]
    lo, hi = comun.escala(np.nanpercentile(visibles, 1), np.nanpercentile(visibles, 99))
    out["escala"] = [lo, hi]
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--datos", required=True)
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    out = analizar(z, cargar(a.datos))
    with open(a.salida, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    res = {k: out[k] for k in ("fechas", "celdas_costa", "cambio", "anomalia", "extremos", "escala")}
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
