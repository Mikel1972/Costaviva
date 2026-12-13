"""Cifras del formato «faros»: las luces con característica conocida que
caen a la vista en el mapa, con sus etiquetas de OSM tal cual (el ritmo lo
interpreta formatos/faros.mjs, que es lógica pura con tests).

Uso: python analizar.py --zona id --datos x.npz --salida cifras.json
"""
import argparse
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402


def analizar(z, d):
    osm = json.loads(str(d["luces"]))
    c = comun.caja(z)
    vis = []
    for l in osm["luces"]:
        x, y = comun.a_pixel(c, l["lon"], l["lat"])
        if 20 <= x <= comun.W - 20 and comun.MAP_Y0 + 120 <= y <= 1420:
            vis.append({**l, "x": round(x, 1), "y": round(y, 1)})
    return {"zona": z["id"], "fuente": osm["fuente"], "fecha_osm": osm["fecha_osm"], "luces": vis,
            "centro": z["centro"], "tz": comun.zona_horaria(z)}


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
    print(f"{z['id']}: {len(out['luces'])} luces a la vista; con nombre: "
          + ", ".join(l["nombre"] for l in out["luces"] if l["nombre"] and l["tipo"] in ("lighthouse", "light_major"))[:400], flush=True)


if __name__ == "__main__":
    main()
