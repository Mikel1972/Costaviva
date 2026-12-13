"""Cifras del formato «frentes»: dónde se juntan dos aguas (frentes térmicos).

Método (el de la capa 〰 Frentes de la app, Belkin y O'Reilly 2009, DOI
10.1016/j.jmarsys.2008.11.018, simplificado): mediana 3x3 de la temperatura
L4 de cada día y gradiente de Sobel en °C/km. Frente = celda de mar con los 8
vecinos de mar y |∇T| ≥ UMBRAL; manchas de menos de MINIMO celdas fuera
(ruido, Cayula y Cornillon 1992). El L4 suaviza: umbral prudente.

Escribe un JSON con, por día, los km de frente en la zona; y del último día
el frente más largo: su punto más marcado, el pueblo rotulado más cercano y
la temperatura a cada lado (a ±LADO_KM en la dirección del gradiente).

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

# °C por km. 0,08 como la capa 〰 Frentes de la app en ATL y MED; en OSTIA
# (NZ, 0,05°) con 0,05 salía un 10-24 % del mar de «frente» (ensayo del
# 2026-12-13 en Northland): 0,10.
UMBRAL = {"atl": 0.08, "med": 0.08, "glo": 0.10}
MINIMO = 4
LADO_KM = 6.0


def mediana3(a):
    """Mediana 3x3 que ignora NaN (tierra)."""
    p = np.pad(a, 1, constant_values=np.nan)
    pila = np.stack([p[1 + dy:p.shape[0] - 1 + dy, 1 + dx:p.shape[1] - 1 + dx] for dy in (-1, 0, 1) for dx in (-1, 0, 1)])
    with np.errstate(all="ignore"):
        import warnings
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            m = np.nanmedian(pila, axis=0)
    m[~np.isfinite(a)] = np.nan
    return m


def gradiente(t, lats, lons):
    """(|∇T|, gx, gy) en °C/km con Sobel; NaN donde falta algún vecino.
    gx hacia el este, gy hacia el NORTE (las filas van de norte a sur)."""
    dlat = abs(float(lats[1] - lats[0]))
    dlon = abs(float(lons[1] - lons[0]))
    dy = dlat * 111.32
    dx = (dlon * 111.32 * np.cos(np.radians(lats)))[:, None]
    p = np.pad(t, 1, constant_values=np.nan)
    s = lambda y, x: p[1 + y:p.shape[0] - 1 + y, 1 + x:p.shape[1] - 1 + x]  # noqa: E731
    gx = ((s(-1, 1) + 2 * s(0, 1) + s(1, 1)) - (s(-1, -1) + 2 * s(0, -1) + s(1, -1))) / (8 * dx)
    gs = ((s(1, -1) + 2 * s(1, 0) + s(1, 1)) - (s(-1, -1) + 2 * s(-1, 0) + s(-1, 1))) / (8 * dy)
    gy = -gs  # filas hacia el sur -> positivo hacia el norte
    return np.hypot(gx, gy), gx, gy


def adelgazar(g, gx, gy):
    """Supresión de no máximos (como Canny): solo la cresta del gradiente, una
    celda de ancho; así las celdas de frente × su tamaño ≈ los km de frente."""
    p = np.pad(np.where(np.isfinite(g), g, -np.inf), 1, constant_values=-np.inf)
    v = lambda dy, dx: p[1 + dy:p.shape[0] - 1 + dy, 1 + dx:p.shape[1] - 1 + dx]  # noqa: E731
    ang = (np.degrees(np.arctan2(gy, gx)) + 180) % 180  # gy hacia el norte = fila −1
    a = np.where(np.isfinite(ang), ang, 0)
    e_o = (a < 22.5) | (a >= 157.5)
    ne = (a >= 22.5) & (a < 67.5)
    n_s = (a >= 67.5) & (a < 112.5)
    no = (a >= 112.5) & (a < 157.5)
    c1 = np.select([e_o, ne, n_s, no], [v(0, 1), v(-1, 1), v(-1, 0), v(-1, -1)])
    c2 = np.select([e_o, ne, n_s, no], [v(0, -1), v(1, -1), v(1, 0), v(1, 1)])
    return np.isfinite(g) & (g >= c1) & (g >= c2)


def frentes(t, lats, lons, umbral, minimo=MINIMO, dentro=None):
    """Máscara de frentes (bool, una celda de ancho), etiquetas y tamaños de las manchas que quedan."""
    m = mediana3(t)
    g, gx, gy = gradiente(m, lats, lons)
    f = np.isfinite(g) & (g >= umbral) & adelgazar(g, gx, gy)
    if dentro is not None:
        f &= dentro
    et, tam = geo.componentes(f)
    grandes = np.nonzero(tam >= minimo)[0]
    grandes = grandes[grandes > 0]
    f = np.isin(et, grandes)
    return f, np.where(f, et, 0), tam, m, g, gx, gy


def km_celda(lats, lons):
    dlat = abs(float(lats[1] - lats[0]))
    dlon = abs(float(lons[1] - lons[0]))
    lat = float(np.mean(lats))
    return math.sqrt(dlat * 111.32 * dlon * 111.32 * math.cos(math.radians(lat)))


def valor_en(m, lats, lons, lon, lat):
    j = int(np.argmin(np.abs(lats - lat)))
    i = int(np.argmin(np.abs(lons - lon)))
    v = m[j, i]
    return None if not np.isfinite(v) else float(v)


def lado(m, lats, lons, lon, lat, ux, uy, signo):
    """(°C, (lon, lat)) del primer punto de mar a LADO_KM (o hasta 2x) de un lado del frente."""
    for km in (LADO_KM, LADO_KM * 1.5, LADO_KM * 2):
        p = (lon + signo * ux * km / (111.32 * math.cos(math.radians(lat))), lat + signo * uy * km / 111.32)
        v = valor_en(m, lats, lons, *p)
        if v is not None:
            return v, p
    return None, None


def analizar(z, d):
    sst, lats, lons = d["sst"], d["lats"], d["lons"]
    fechas = [str(f) for f in d["fechas"]]
    umbral = UMBRAL[str(d["producto"])]
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    dentro = (px >= comun.VISIBLE_X[0]) & (px <= comun.VISIBLE_X[1]) & (py >= comun.VISIBLE_Y[0]) & (py <= comun.VISIBLE_Y[1])
    kc = km_celda(lats, lons)
    km_dia, pct = [], []
    for k in range(len(fechas)):
        f, *_ = frentes(sst[k], lats, lons, umbral, dentro=dentro)
        km_dia.append(round(float(f.sum()) * kc, 1))
        mar = np.isfinite(sst[k]) & dentro
        pct.append(round(100 * float(f.sum()) / max(1, int(mar.sum())), 2))
    f, et, tam, m, g, gx, gy = frentes(sst[-1], lats, lons, umbral, dentro=dentro)
    principal = None
    if f.any():
        k = max(set(et[f].tolist()), key=lambda e: int((et == e).sum()))
        celdas = et == k
        # El punto más marcado del frente que tenga mar a los dos lados.
        orden = np.argsort(-np.where(celdas, g, -1), axis=None)[: int(celdas.sum())]
        lon = lat = vc = vf = cal = fri = None
        gmax = None
        for idx in orden:
            j, i = np.unravel_index(int(idx), g.shape)
            lon, lat = float(lons[i]), float(lats[j])
            n = math.hypot(gx[j, i], gy[j, i])
            ux, uy = float(gx[j, i] / n), float(gy[j, i] / n)  # hacia lo más templado
            vc, cal = lado(m, lats, lons, lon, lat, ux, uy, +1)
            vf, fri = lado(m, lats, lons, lon, lat, ux, uy, -1)
            gmax = float(g[j, i])
            if vc is not None and vf is not None:
                break
        pueblo, kmp = geo.cercano(z["lugares"], lon, lat)
        # ¿Se ve bien en el vídeo? Largo del frente en píxeles (diagonal de su
        # caja) y si su punto marcado cae en la parte que no tapa Instagram.
        cx, cy = comun.a_pixel(comun.caja(z), LO[celdas], LA[celdas])
        px_largo = float(np.hypot(cx.max() - cx.min(), cy.max() - cy.min()))
        mx, my = comun.a_pixel(comun.caja(z), lon, lat)
        principal = {"lon": round(lon, 3), "lat": round(lat, 3), "km": round(float(celdas.sum()) * kc, 1),
                     "gradiente": round(gmax, 3), "pueblo": pueblo, "km_pueblo": kmp,
                     "px_largo": round(px_largo), "a_la_vista": bool(comun.visible(float(mx), float(my))),
                     "calida": None if vc is None else {"valor": round(vc, 2), "lon": round(cal[0], 3), "lat": round(cal[1], 3)},
                     "fria": None if vf is None else {"valor": round(vf, 2), "lon": round(fri[0], 3), "lat": round(fri[1], 3)}}
    visibles = sst[:, dentro & np.isfinite(sst[-1])]
    lo, hi = comun.escala(np.nanpercentile(visibles, 1), np.nanpercentile(visibles, 99), span_min=3.0)
    return {"zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "producto": str(d["producto"]),
            "fechas": fechas, "umbral": umbral, "km_celda": round(kc, 2), "km_frentes": km_dia, "pct_mar": pct,
            "principal": principal, "hace_semana_km": km_dia[-8] if len(km_dia) >= 8 else None, "escala": [lo, hi]}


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
    print(json.dumps({k: out[k] for k in ("km_frentes", "pct_mar", "principal")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
