"""Cifras del formato «afloramiento»: viento del norte → agua fría pegada a
la costa → clorofila (plancton) unos días después.

- Índice de afloramiento (Bakun 1973; el que usa el IEO en Galicia): para una
  costa orientada N-S, el transporte de Ekman hacia mar adentro es
  IA = −τy / (ρw · f) · 1000, en m³/s por km de costa. Positivo = viento del
  norte que saca el agua de la costa y sube agua fría de abajo. τy es la
  tensión del viento hacia el norte (N/m²) del producto de Copernicus Marine,
  en la celda de mar más cercana al punto de la zona (formatos-zonas.json).
- Temperatura: media de la franja costera (mar a < 12 km de tierra) frente a
  la de mar adentro (40-80 km), cada día.
- Clorofila: media de la franja de 5-30 km (a menos de 5 km el satélite no es
  fiable, «caso 2»), cada día que haya.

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

RHO_AGUA = 1025.0
OMEGA = 7.2921e-5


def indice_afloramiento(ty, lat):
    """m³/s por km de costa (costa N-S, mar al oeste). ty en N/m²."""
    f = 2 * OMEGA * math.sin(math.radians(lat))
    return -ty / (RHO_AGUA * f) * 1000.0


def rumbo_desde(u, v):
    """Dirección DE DONDE viene el viento, en grados (0 = del norte)."""
    return (math.degrees(math.atan2(-u, -v)) + 360) % 360


def distancia_tierra(z, lats, lons):
    """km desde cada celda (lat, lon) a la tierra de la máscara de la zona (aprox., por dilatación)."""
    from PIL import Image
    c = comun.caja(z)
    tierra = np.asarray(Image.open(os.path.join(comun.AQUI, "mascaras", f"{z['id']}.png")), np.float32) / 255 > 0.5
    F = 6
    t = tierra[: tierra.shape[0] // F * F, : tierra.shape[1] // F * F]
    t = t.reshape(t.shape[0] // F, F, t.shape[1] // F, F).any(axis=(1, 3))
    km_px = (c[2] - c[0]) * 111.32 * math.cos(math.radians((c[1] + c[3]) / 2)) / t.shape[1]
    dist = np.full(t.shape, np.inf, np.float32)
    dist[t] = 0
    frente = t.copy()
    paso = 0
    while frente.any() and paso < 200:
        paso += 1
        n = frente.copy()
        n[1:] |= frente[:-1]; n[:-1] |= frente[1:]
        n[:, 1:] |= frente[:, :-1]; n[:, :-1] |= frente[:, 1:]
        nuevo = n & ~np.isfinite(dist)
        dist[nuevo] = paso * km_px
        frente = nuevo
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    x, y = comun.a_pixel(c, LO, LA)
    dentro = (x >= 0) & (x < comun.W) & (y >= comun.MAP_Y0) & (y < comun.H)
    ix = np.clip((x / F).astype(int), 0, dist.shape[1] - 1)
    iy = np.clip(((y - comun.MAP_Y0) / F).astype(int), 0, dist.shape[0] - 1)
    return np.where(dentro, dist[iy, ix], np.nan)


def media(a, m):
    v = a[m & np.isfinite(a)]
    return None if v.size < 3 else round(float(np.mean(v)), 3)


def analizar(z, d):
    cfg = geo.config("afloramiento", z["id"])
    fechas = [str(f) for f in d["fechas"]]
    sst, lats, lons = d["sst"], d["lats"], d["lons"]
    dk = distancia_tierra(z, lats, lons)
    mar = np.isfinite(sst[-1])
    costa, lejos = mar & (dk <= 12), mar & (dk >= 40) & (dk <= 80)
    if costa.sum() < 6 or lejos.sum() < 6:
        raise SystemExit(f"{z['id']}: pocas celdas de costa ({int(costa.sum())}) o de mar adentro ({int(lejos.sum())})")
    s_costa = [media(sst[k], costa) for k in range(len(fechas))]
    s_mar = [media(sst[k], lejos) for k in range(len(fechas))]
    # Viento en la celda de mar más cercana al punto.
    vl, vo = d["v_lats"], d["v_lons"]
    plon, plat = cfg["punto"]
    LA, LO = np.meshgrid(vl, vo, indexing="ij")
    dd = np.hypot((LO - plon) * math.cos(math.radians(plat)), LA - plat)
    dd[~np.isfinite(d["ty"][0])] = np.inf
    j, i = np.unravel_index(int(np.argmin(dd)), dd.shape)
    vf = [str(f) for f in d["v_fechas"]]
    ia, kmh, rumbo = [], [], []
    for f in fechas:
        if f in vf:
            k = vf.index(f)
            u, v, ty = float(d["u"][k, j, i]), float(d["v"][k, j, i]), float(d["ty"][k, j, i])
            ia.append(round(indice_afloramiento(ty, float(vl[j]))))
            kmh.append(round(math.hypot(u, v) * 3.6))
            rumbo.append(round(rumbo_desde(u, v)))
        else:
            ia.append(None), kmh.append(None), rumbo.append(None)
    # Clorofila (log10) en la franja de 5-30 km.
    cl, co = d["c_lats"], d["c_lons"]
    dkc = distancia_tierra(z, cl, co)
    banda = (dkc >= 5) & (dkc <= 30)
    cf = [str(f) for f in d["c_fechas"]]
    chl = [media(d["chl"][k], banda & np.isfinite(d["chl"][k])) for k in range(len(cf))]
    ultimos = [x for x in ia[-5:] if x is not None]
    dif = [None if a is None or b is None else round(a - b, 2) for a, b in zip(s_costa, s_mar)]
    vals = [x for x in chl if x is not None]
    vis = sst[:, mar]
    lo, hi = comun.escala(np.nanpercentile(vis, 1), np.nanpercentile(vis, 99), span_min=4.0)
    lchl = np.log10(np.clip(d["chl"][np.isfinite(d["chl"])], 0.05, 30)) if np.isfinite(d["chl"]).any() else np.array([-1, 1])
    return {
        "zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "doi_viento": str(d["v_doi"]), "doi_clorofila": str(d["c_doi"]),
        "fechas": fechas, "punto": cfg["punto"], "nombre": cfg["nombre"], "temporada": cfg.get("temporada"),
        "sst_costa": s_costa, "sst_mar": s_mar, "dif": dif, "ia": ia, "viento_kmh": kmh, "viento_desde": rumbo,
        "ia_5d": round(sum(ultimos) / len(ultimos)) if ultimos else None, "dif_ultimo": dif[-1],
        "chl_fechas": cf, "chl": chl, "chl_inicio": round(float(np.mean(vals[:3])), 3) if len(vals) >= 6 else None,
        "chl_final": round(float(np.mean(vals[-3:])), 3) if len(vals) >= 6 else None,
        "escala": [lo, hi], "escala_chl": [round(float(np.percentile(lchl, 2)), 2), round(float(np.percentile(lchl, 98)), 2)],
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
    print(json.dumps({k: out[k] for k in ("ia", "ia_5d", "dif", "chl", "viento_kmh", "viento_desde")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
