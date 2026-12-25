#!/usr/bin/env python3
"""scripts/fuentes/caudal-normal.py

Caudal NORMAL de cada mes en las estaciones de aforo que usa la app
(2026-12-25, Mikel: «hay que crear un registro para saber cuál es su caudal
normal»; «no me valen los últimos 30 días»). Sin IA ni API de pago.

Fuente: Anuario de Aforos del CEDEX (Red Oficial de Estaciones de Aforo,
ROEA; Ministerio para la Transición Ecológica), edición 2021-2022, fichero
afliq.csv de cada demarcación (caudal medio diario, m³/s), descargable sin
registro en https://ceh.cedex.es/anuarioaforos/demarcaciones.asp. El código
ROEA es el mismo que usa el SAIH de su confederación para la estación
(`data-codigo` del SAIH del Cantábrico).
Información del sector público, reutilizable citando la fuente (Ley 37/2007);
el CEDEX avisa de que parte puede ser provisional.

Cálculo, por estación y mes del calendario: los caudales diarios de los
ÚLTIMOS 30 AÑOS en que ese mes tiene dato (al menos 20 días) y de ellos la
mediana, p25, p75 y p90. Un mes con menos de 3 años de dato queda null: sin normal, la app solo usa los niveles oficiales del SAIH.

Salida: assets/datos/caudal-normal.json (lo leen los scripts) y
assets/datos/caudal-normal.js (el mismo JSON como script clásico,
`globalThis.CaudalNormal`, para index.html, la tabla y las Functions).
Uso: python3 -I scripts/fuentes/caudal-normal.py [--salida DIR] [--dir CARPETA]
Se vuelve a lanzar cuando el CEDEX publique un anuario nuevo (cambiar ANUARIO).
"""
import argparse
import csv
import io
import json
import sys
import urllib.request
from collections import defaultdict

ANUARIO = "2021-2022"
URL = "https://ceh.cedex.es/anuarioaforos/anuario-{anuario}/{dem}/afliq.csv"
ANIOS_MAX = 30
DIAS_MES_MIN = 20
ANIOS_MES_MIN = 3

# Clave de /prevision.caudales -> estación ROEA (y su demarcación en el CEDEX).
ESTACIONES = {
    "sella": {"roea": "1292", "dem": "CANTABRICO", "lugar": "Arriondas"},
    "besaya": {"roea": "1237", "dem": "CANTABRICO", "lugar": "Torrelavega (Puente de Torres)"},
    "pas": {"roea": "1215", "dem": "CANTABRICO", "lugar": "Puente Viesgo"},
    "ason": {"roea": "1201", "dem": "CANTABRICO", "lugar": "Ramales de la Victoria"},
    "eo": {"roea": "1426", "dem": "CANTABRICO", "lugar": "A Pontenova"},
}
# Solo el Cantábrico, comprobado: mismo código ROEA que el `data-codigo` del
# SAIH y caudales diarios del mismo orden que la foto de series/rios/.
# Pendientes (sin normal: solo niveles oficiales):
# - Segura: la ROEA 7129 (Rojales nueva, 2008-2021) tiene en diciembre una
#   mediana de 0,33 m³/s y el SAIH da 1-3 m³/s a diario (río regulado; no
#   es la misma serie): saldría «riada» cada día.
# - Júcar (8089), Turia (8025) y Mijares (8005): el SAIH del Júcar rechaza
#   las peticiones automáticas, no hay lectura con que comprobarlas.
# - Lagares (Augas de Galicia), Tordera y Muga (ACA): no están en el anuario.


def cuantil(v, p):
    v = sorted(v)
    i = (len(v) - 1) * p
    a = int(i)
    b = min(a + 1, len(v) - 1)
    return v[a] + (v[b] - v[a]) * (i - a)


def normales(filas):
    """filas: iterable de (fecha 'dd/mm/aaaa', caudal float) de UNA estación.
    Por mes del calendario, los últimos ANIOS_MAX años en que ese mes tiene al
    menos DIAS_MES_MIN días con dato (el anuario va por años hidrológicos y hay
    huecos: contar meses y no años enteros aprovecha todo lo publicado)."""
    por_mes = defaultdict(lambda: defaultdict(list))  # mes -> año -> caudales
    for fecha, q in filas:
        d, m, a = fecha.split("/")
        por_mes[int(m)][int(a)].append(q)
    meses, todos = [], set()
    r = lambda x: round(x, 3)
    for mes in range(1, 13):
        anios = sorted(a for a, v in por_mes[mes].items() if len(v) >= DIAS_MES_MIN)[-ANIOS_MAX:]
        if len(anios) < ANIOS_MES_MIN:
            meses.append(None)
            continue
        todos.update(anios)
        v = [q for a in anios for q in por_mes[mes][a]]
        meses.append({"mediana": r(cuantil(v, 0.5)), "p25": r(cuantil(v, 0.25)), "p75": r(cuantil(v, 0.75)), "p90": r(cuantil(v, 0.9)), "anios": len(anios)})
    return {"anios": [min(todos), max(todos)] if todos else None, "n_anios": len(todos), "meses": meses}


def filtrar(texto, codigos):
    out = defaultdict(list)
    for f in csv.DictReader(texto, delimiter=";"):
        if f["indroea"] in codigos and f["caudal"].strip():
            out[f["indroea"]].append((f["fecha"], float(f["caudal"])))
    return out


def leer_demarcacion(dem, codigos, carpeta=None):
    # --dir: afliq-<DEM>.csv ya bajados (p. ej. con curl -L de la misma URL).
    if carpeta:
        with open(f"{carpeta}/afliq-{dem}.csv", encoding="latin-1", newline="") as t:
            return filtrar(t, codigos)
    with urllib.request.urlopen(URL.format(anuario=ANUARIO, dem=dem), timeout=600) as r:
        return filtrar(io.TextIOWrapper(r, encoding="latin-1", newline=""), codigos)


def construir(datos_por_roea):
    rios = {}
    for clave, e in ESTACIONES.items():
        n = normales(datos_por_roea.get(e["roea"], []))
        if not n["n_anios"]:
            continue
        rios[clave] = {"roea": e["roea"], "estacion": e["lugar"], **n}
    return {
        "v": 1,
        "fuente": f"Anuario de Aforos {ANUARIO}, CEDEX - Ministerio para la Transición Ecológica y el Reto Demográfico (Red Oficial de Estaciones de Aforo)",
        "url": "https://ceh.cedex.es/anuarioaforos/",
        "atribucion": "Caudal normal: Anuario de Aforos del CEDEX (MITECO).",
        "licencia": "Información del sector público reutilizable citando la fuente (Ley 37/2007); el CEDEX avisa de que parte puede ser provisional.",
        "calculo": f"Caudal medio diario (m³/s); por mes del calendario, los últimos {ANIOS_MAX} años con ese mes medido (≥ {DIAS_MES_MIN} días), mediana, p25, p75 y p90; null con menos de {ANIOS_MES_MIN} años. meses[0] = enero.",
        "rios": rios,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", default="assets/datos")
    ap.add_argument("--dir", default=None, help="carpeta con afliq-<DEM>.csv ya descargados")
    a = ap.parse_args()
    por_dem = defaultdict(set)
    for e in ESTACIONES.values():
        por_dem[e["dem"]].add(e["roea"])
    datos = {}
    for dem, codigos in por_dem.items():
        print(f"{dem}: {sorted(codigos)}", file=sys.stderr)
        datos.update(leer_demarcacion(dem, codigos, a.dir))
    salida = construir(datos)
    texto = json.dumps(salida, ensure_ascii=False, indent=1)
    with open(f"{a.salida}/caudal-normal.json", "w", encoding="utf-8") as f:
        f.write(texto + "\n")
    with open(f"{a.salida}/caudal-normal.js", "w", encoding="utf-8") as f:
        f.write("// assets/datos/caudal-normal.js — GENERADO por scripts/fuentes/caudal-normal.py\n"
                "// (el mismo JSON que caudal-normal.json, como script clásico). No editar a mano.\n"
                f"(typeof window !== \"undefined\" ? window : globalThis).CaudalNormal = {texto};\n")
    for k, r in salida["rios"].items():
        print(f"{k} ({r['roea']}): {r['anios']} {r['n_anios']} años; dic {r['meses'][11]}", file=sys.stderr)


if __name__ == "__main__":
    main()
