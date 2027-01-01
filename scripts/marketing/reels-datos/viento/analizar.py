"""Cifras del formato «viento»: el viento del fin de semana en un punto con
nombre (Tarifa, Bermeo, Cook Strait), paso a paso (cada 3 h).

- estrecho: levante (viento del este, u < −UMBRAL_MS) o poniente (u > +UMBRAL_MS).
- cook: norte (v < −UMBRAL_MS) o sur (v > +UMBRAL_MS).
- galerna (Cantábrico, solo mayo-octubre): un paso con viento del sur o del
  este (de 90° a 250°) seguido, en ≤ 6 h, de viento del oeste-noroeste (de
  250° a 340°) de ≥ 15 nudos y al menos 10 nudos más fuerte. Es una señal del
  modelo de 0,25°, no un aviso: el texto lo dice.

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
import geo  # noqa: E402

NUDOS = 1.943844
UMBRAL_MS = 1.5
GALERNA = {"kn": 15.0, "salto": 10.0, "pasos": 2}


def desde(u, v):
    return (math.degrees(math.atan2(-u, -v)) + 360) % 360


def clase(tipo, u, v):
    if tipo == "estrecho":
        return "levante" if u < -UMBRAL_MS else "poniente" if u > UMBRAL_MS else "calma"
    if tipo == "cook":
        return "norte" if v < -UMBRAL_MS else "sur" if v > UMBRAL_MS else "calma"
    return "-"


def galerna(lectura):
    """Primer giro brusco a oeste-noroeste (índice del paso), o None."""
    for k in range(len(lectura)):
        a = lectura[k]
        if not (90 <= a["dir"] <= 250):
            continue
        for s in range(1, GALERNA["pasos"] + 1):
            if k + s >= len(lectura):
                break
            b = lectura[k + s]
            if 250 <= b["dir"] <= 340 and b["kn"] >= GALERNA["kn"] and b["kn"] - a["kn"] >= GALERNA["salto"]:
                return {"indice": k + s, "de_kn": a["kn"], "a_kn": b["kn"], "de_dir": a["dir"], "a_dir": b["dir"]}
    return None


def analizar(z, d):
    cfg = geo.config("viento", z["id"])
    u, v, lats, lons = d["u"], d["v"], d["lats"], d["lons"]
    horas = [str(h) for h in d["horas"]]
    plon, plat = cfg["punto"]
    j = int(np.argmin(np.abs(lats - plat)))
    i = int(np.argmin(np.abs(lons - plon)))
    lectura = []
    for k in range(len(horas)):
        uu, vv = float(u[k, j, i]), float(v[k, j, i])
        lectura.append({"u": round(uu, 2), "v": round(vv, 2), "kn": round(math.hypot(uu, vv) * NUDOS, 1),
                        "dir": round(desde(uu, vv)), "clase": clase(cfg["tipo"], uu, vv)})
    cuenta = {}
    for x in lectura:
        cuenta[x["clase"]] = cuenta.get(x["clase"], 0) + 3
    k = int(np.argmax([x["kn"] for x in lectura]))
    tope = float(np.nanmax(np.hypot(u, v)) * NUDOS)
    return {"zona": z["id"], "tipo": cfg["tipo"], "nombre": cfg["nombre"], "punto": cfg["punto"], "temporada": cfg.get("temporada"),
            "ejecucion": str(d["ejecucion"]), "tz": str(d["tz"]), "horas": horas, "lectura": lectura, "horas_por_clase": cuenta,
            "max": {"kn": lectura[k]["kn"], "hora": horas[k], "clase": lectura[k]["clase"]},
            "galerna": galerna(lectura) if cfg["tipo"] == "galerna" else None,
            "escala": [0, float(max(20, 5 * math.ceil(tope / 5)))]}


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
    print(json.dumps({k: out[k] for k in ("horas_por_clase", "max", "galerna", "escala")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
