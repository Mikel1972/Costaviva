"""Cifras del formato «temporal»: cuándo y dónde pega más la ola junto a la costa.

Celdas de mar a menos de ~12 km de tierra (sst/analizar.py) y a menos de
20 km de un pueblo rotulado, a la vista en el vídeo. Para cada hora, la ola más alta de esa franja; el pico, su celda y el
pueblo rotulado más cercano. Ventana del vídeo: 30 h antes del pico a 12 h
después (lo que haya). Todo es PREVISIÓN del modelo: el guion lo dice.

Temporal de costa (formatos-zonas.json `temporal.<id>`, 2026-12-17): además,
todas las horas (el guion elige la ventana desde la publicación), la ola más
alta a la vista en cada hora (`max_vista`) y, por ciudad, su ola (la más alta
a ≤ kmOla en el mar) y su nivel del mar (zos de IBI, con la marea) en cada
hora. La «hora peligrosa» la calcula el guion (formatos/temporal.mjs).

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
from sst.analizar import celdas_costeras, cercano  # noqa: E402

KM_PUEBLO = 20


def analizar(z, d):
    olas, lats, lons = d["olas"], d["lats"], d["lons"]
    horas = [str(h) for h in d["horas"]]
    mar = np.isfinite(olas).all(axis=0)
    costa, dentro = celdas_costeras(z, lats, lons, mar)
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    vista = (px >= comun.VISIBLE_X[0] + 60) & (px <= comun.VISIBLE_X[1] - 60) & (py >= comun.VISIBLE_Y[0]) & (py <= comun.VISIBLE_Y[1])
    # Solo celdas a menos de KM_PUEBLO de un pueblo rotulado: así «frente a X» es verdad.
    cerca = np.zeros_like(costa)
    for _, lo, la, _l in z["lugares"]:
        dx = np.radians(LO - lo) * np.cos(np.radians(la)) * 6371
        dy = np.radians(LA - la) * 6371
        cerca |= np.hypot(dx, dy) <= KM_PUEBLO
    sel = costa & vista & cerca
    if sel.sum() < 4:
        raise SystemExit(f"{z['id']}: muy pocas celdas de costa a la vista ({int(sel.sum())})")
    serie = np.array([np.nanmax(np.where(sel, o, np.nan)) for o in olas])
    k = int(np.nanargmax(serie))
    celda = np.nanargmax(np.where(sel, olas[k], np.nan))
    iy, ix = np.unravel_index(celda, sel.shape)
    lon, lat = float(lons[ix]), float(lats[iy])
    pueblo, km = cercano(z, lon, lat)
    paso = 1
    if len(horas) > 1:
        import datetime as dt
        paso = int(round((dt.datetime.fromisoformat(horas[1]) - dt.datetime.fromisoformat(horas[0])).total_seconds() / 3600))
    i0 = max(0, k - 30 // paso)
    i1 = min(len(horas) - 1, k + 12 // paso)
    lectura = olas[i0:i1 + 1, iy, ix]
    visibles = olas[i0:i1 + 1][:, dentro & mar]
    tope = float(np.nanmax(visibles))
    return {
        "zona": z["id"], "dataset": str(d["dataset"]), "doi": str(d["doi"]), "modelo": str(d["modelo"]),
        "horas": horas[i0:i1 + 1], "paso_horas": paso, "indice_pico": k - i0,
        "pico": {"valor": round(float(serie[k]), 2), "hora": horas[k], "lon": round(lon, 3), "lat": round(lat, 3), "pueblo": pueblo, "km": km},
        "lectura": [round(float(x), 2) for x in lectura],
        "inicio_costa": round(float(serie[i0]), 2),
        "max_mar_adentro": round(tope, 2),
        "escala": [0, float(max(6, np.ceil(tope)))],
        "primera_hora": horas[0],
    }


def _epoca(horas):
    import datetime as dt
    return np.array([dt.datetime.fromisoformat(str(h)[:16]).replace(tzinfo=dt.timezone.utc).timestamp() for h in horas])


def costa(z, d, cfg):
    """Series por ciudad y ola máxima a la vista, en todas las horas (temporal de costa)."""
    olas, lats, lons = d["olas"], d["lats"], d["lons"]
    horas = [str(h) for h in d["horas"]]
    mar = np.isfinite(olas).all(axis=0)
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    vista = mar & (px >= 0) & (px < comun.W) & (py >= comun.VISIBLE_Y[0]) & (py <= comun.VISIBLE_Y[1])
    max_vista = [round(float(np.nanmax(np.where(vista, o, np.nan))), 2) for o in olas]
    t_olas = _epoca(horas)
    t_niv = _epoca(d["nivel_horas"])
    NL, NO = np.meshgrid(d["nivel_lats"], d["nivel_lons"], indexing="ij")
    nmar = np.isfinite(d["nivel"]).all(axis=0)
    ciudades = []
    for nombre, lo, la, vista_c, etiqueta in cfg["ciudades"]:
        dist = np.hypot(np.radians(LO - lo) * np.cos(np.radians(la)), np.radians(LA - la)) * 6371
        cerca = mar & (dist <= cfg.get("kmOla", 5))
        if cerca.sum() < 1:
            raise SystemExit(f"{nombre}: sin celdas de oleaje a {cfg.get('kmOla', 15)} km")
        ola = [round(float(np.nanmax(o[cerca])), 2) for o in olas]
        dn = np.where(nmar, np.hypot(np.radians(NO - lo) * np.cos(np.radians(la)), np.radians(NL - la)) * 6371, np.inf)
        iy, ix = np.unravel_index(int(np.argmin(dn)), dn.shape)
        if not np.isfinite(dn[iy, ix]) or dn[iy, ix] > 12:
            raise SystemExit(f"{nombre}: sin nivel del mar a menos de 12 km")
        serie = d["nivel"][:, iy, ix].astype(float)
        nivel = np.interp(t_olas, t_niv, serie, left=np.nan, right=np.nan)
        ciudades.append({"nombre": nombre, "lon": lo, "lat": la, "vista": vista_c, "etiqueta": etiqueta,
                         "km_nivel": round(float(dn[iy, ix]), 1),
                         "ola": ola, "nivel": [None if not np.isfinite(x) else round(float(x), 2) for x in nivel]})
    return {"modo": "costa", "horas_todas": horas, "max_vista": max_vista, "ciudades": ciudades,
            "boyas": cfg.get("boyas", []), "zoom": cfg.get("zoom"), "margen_pleamar": cfg.get("margenPleamar", 0.35),
            "horas_video": cfg.get("horasVideo", 32), "km_ola": cfg.get("kmOla", 5),
            "nivel_dataset": str(d["nivel_dataset"]), "nivel_doi": str(d["nivel_doi"]),
            "escala": [0, float(max(10, np.ceil(np.nanmax(max_vista))))]}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--datos", required=True)
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    d = np.load(a.datos, allow_pickle=False)
    datos = {k: d[k] for k in d.files}
    out = analizar(z, datos)
    cfg = geo.config("temporal", z["id"])
    if cfg:
        out.update(costa(z, datos, cfg))
    with open(a.salida, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ("pico", "inicio_costa", "max_mar_adentro", "escala")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
