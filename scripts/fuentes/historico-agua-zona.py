#!/usr/bin/env python3
"""scripts/fuentes/historico-agua-zona.py

Histórico de la temperatura del agua en superficie de unos pocos spots,
desde 1993, para contrastar con datos lo que dice la gente (2026-12-27,
Mikel: «¿Tenemos un histórico que pueda contrastar lo que dice?», sobre un
comentario de Instagram: «hace 30 años vi agua a 25 °C en el golfo de
Hauraki»). Sin IA, sin API de pago y SIN Open-Meteo: el mismo reanálisis de
Copernicus Marine que la climatología (climatologia-agua.py) y la misma
celda de mar de cada spot.

Es una ESTIMACIÓN de un modelo (rejilla 1/12°, unos 9 km, medias diarias a
0,5 m): en bahías muy someras el agua real puede pasar algún grado del
valor de la celda.

Salida (<salida>/historico-agua-<zona>.json y .md):
  por spot y por año: máximo diario, su fecha, media de enero a marzo y días
  a 24 °C o más y a 25 °C o más; por año, lo mismo con la media de los spots.
  El .md es el resumen en castellano (va al resumen de la ejecución).

Uso:
  python -I historico-agua-zona.py --puntos puntos.json --spots a,b,c \
       --zona hauraki --salida dir [--desde-anio 1993] [--prueba]
"""
import argparse
import importlib.util
import json
import os
import time
from datetime import date, timedelta

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))


def cargar_climatologia():
    spec = importlib.util.spec_from_file_location("climatologia_agua", os.path.join(AQUI, "climatologia-agua.py"))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


# ---------------------------------------------------------------------------
# Lógica pura (test/historico_agua_zona_test.py)
# ---------------------------------------------------------------------------
def resumen_anual(inicio, valores, umbrales=(24.0, 25.0)):
    """valores: array de medias diarias desde `inicio` (NaN = sin dato).
    Devuelve {año: {max, fecha_max, media_ene_mar, dias_24, dias_25, dias}}
    solo con los años que tienen al menos 300 días con dato."""
    por_anio = {}
    for k, v in enumerate(valores):
        if not np.isfinite(v):
            continue
        d = inicio + timedelta(days=k)
        por_anio.setdefault(d.year, []).append((d, float(v)))
    out = {}
    for anio, filas in sorted(por_anio.items()):
        if len(filas) < 300:
            continue
        dmax, vmax = max(filas, key=lambda f: f[1])
        verano = [v for d, v in filas if d.month <= 3]
        r = {"max": round(vmax, 2), "fecha_max": dmax.isoformat(),
             "media_ene_mar": round(sum(verano) / len(verano), 2) if verano else None, "dias": len(filas)}
        for u in umbrales:
            r[f"dias_{int(u)}"] = sum(1 for _, v in filas if v >= u)
        out[anio] = r
    return out


def media_spots(valores):
    """Media diaria de varios spots (filas = spots), ignorando NaN."""
    with np.errstate(all="ignore"):
        m = np.nanmean(valores, axis=0)
    return m


def texto_md(zona, desde, hasta, anual_zona, por_spot, celdas):
    anios = sorted(anual_zona)
    if not anios:
        return f"# Histórico del agua: {zona}\n\nSin datos.\n"
    top = sorted(anios, key=lambda a: anual_zona[a]["max"], reverse=True)[:8]
    l = [f"# Histórico del agua: {zona} ({anios[0]}–{anios[-1]})", "",
         "Estimación del reanálisis de Copernicus Marine (GLOBAL_MULTIYEAR_PHY_001_030, "
         "DOI 10.48670/moi-00021), medias diarias en superficie, celda de 1/12°.", "",
         "## Años más calurosos (media de los spots)", "",
         "| Año | Máximo diario | Fecha | Media ene–mar | Días ≥ 24 °C | Días ≥ 25 °C |",
         "|---|---|---|---|---|---|"]
    for a in top:
        r = anual_zona[a]
        l.append(f"| {a} | {r['max']:.1f} °C | {r['fecha_max']} | {r['media_ene_mar']:.1f} °C | {r['dias_24']} | {r['dias_25']} |")
    l += ["", "## Todos los años (media de los spots)", "",
          "| Año | Máximo | Media ene–mar | Días ≥ 24 | Días ≥ 25 |", "|---|---|---|---|---|"]
    for a in anios:
        r = anual_zona[a]
        l.append(f"| {a} | {r['max']:.1f} | {r['media_ene_mar']:.1f} | {r['dias_24']} | {r['dias_25']} |")
    l += ["", "## Máximo de cada spot", "",
          "| Spot | Celda | Máximo absoluto | Fecha | Primer año ≥ 25 °C | Años ≥ 25 °C |", "|---|---|---|---|---|---|"]
    for s, anual in por_spot.items():
        if not anual:
            continue
        a_max = max(anual, key=lambda a: anual[a]["max"])
        con25 = [a for a in sorted(anual) if anual[a]["dias_25"] > 0]
        l.append(f"| {s} | {celdas[s][0]}, {celdas[s][1]} | {anual[a_max]['max']:.1f} °C | {anual[a_max]['fecha_max']} | "
                 f"{con25[0] if con25 else '—'} | {len(con25)} |")
    return "\n".join(l) + "\n"


# ---------------------------------------------------------------------------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--puntos", required=True)
    ap.add_argument("--spots", required=True, help="ids separados por comas")
    ap.add_argument("--zona", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--desde-anio", type=int, default=1993)
    ap.add_argument("--prueba", action="store_true")
    a = ap.parse_args()
    cl = cargar_climatologia()
    t0 = time.time()
    ids = [s.strip() for s in a.spots.split(",") if s.strip()]
    puntos = {p["id"]: p for p in json.load(open(a.puntos, encoding="utf-8"))}
    falta = [s for s in ids if s not in puntos]
    if falta:
        print(f"::error::spots desconocidos: {', '.join(falta)}")
        raise SystemExit(1)
    sel = [puntos[s] for s in ids]

    inicio = date(a.desde_anio, 1, 1)
    if a.prueba:
        dias = 3 * 366
        ds_ts = ds_geo = cl.datos_prueba("nz", sel, inicio, dias)
        instante = np.datetime64(inicio, "ns")
    else:
        if not (os.environ.get("COPERNICUSMARINE_SERVICE_USERNAME") and os.environ.get("COPERNICUSMARINE_SERVICE_PASSWORD")):
            print("::error::Faltan COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD")
            raise SystemExit(1)
        fin = date.today()
        ds_ts = cl.abrir("nz", "arco-time-series", f"{inicio.isoformat()}T00:00:00", f"{fin.isoformat()}T00:00:00")
        ultimo = np.datetime64(ds_ts["time"].values.max(), "D").astype(object)
        dias = (ultimo - inicio).days + 1
        dia_m = "2025-07-01T00:00:00"
        ds_geo = cl.abrir("nz", "arco-geo-series", dia_m, dia_m)
        instante = np.datetime64(dia_m)
        print(f"Datos de {inicio} a {ultimo} ({dias} días)", flush=True)

    lats, lons = ds_ts["latitude"].values, ds_ts["longitude"].values
    masc = np.isfinite(np.asarray(cl.superficie(ds_geo["thetao"]).sel(time=instante, method="nearest").values))
    con_celda, celdas = [], {}
    for p in sel:
        c = cl.celda_cercana(lats, lons, masc, p["lat"], p["lon"])
        if c is None:
            print(f"::warning::sin celda de mar para {p['id']}")
            continue
        con_celda.append((p, c))
        celdas[p["id"]] = [round(float(lats[c[0]]), 4), round(float(lons[c[1]]), 4)]
    if not con_celda:
        print("::error::ningún spot con celda de mar")
        raise SystemExit(1)
    valores, nb = cl.extraer(ds_ts, [c for _, c in con_celda], inicio, dias)

    por_spot = {p["id"]: resumen_anual(inicio, valores[k]) for k, (p, _) in enumerate(con_celda)}
    anual_zona = resumen_anual(inicio, media_spots(valores))
    hasta = max(anual_zona) if anual_zona else a.desde_anio
    j = {"v": 1, "zona": a.zona, "producto": "GLOBAL_MULTIYEAR_PHY_001_030",
         "dataset": cl.REGIONES["nz"]["dataset"], "doi": "10.48670/moi-00021",
         "atribucion": cl.ATRIBUCION, "estimacion": True, "prueba": a.prueba,
         "desde": inicio.isoformat(), "dias": dias, "celdas": celdas,
         "anual_zona": anual_zona, "anual_spot": por_spot}
    os.makedirs(a.salida, exist_ok=True)
    with open(os.path.join(a.salida, f"historico-agua-{a.zona}.json"), "w", encoding="utf-8") as fh:
        json.dump(j, fh, ensure_ascii=False, indent=1)
    md = texto_md(a.zona, a.desde_anio, hasta, anual_zona, por_spot, celdas)
    with open(os.path.join(a.salida, f"historico-agua-{a.zona}.md"), "w", encoding="utf-8") as fh:
        fh.write(md)
    print(md)
    print(f"{len(con_celda)} spots, {nb} bloques, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
