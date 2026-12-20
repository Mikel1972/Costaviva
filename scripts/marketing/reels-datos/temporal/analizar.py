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

«El miércoles es día de lubina» (`modo: "lubina"`, 2026-12-20): por ciudad,
la ola (como arriba) y el periodo de pico (VTPK) en cada hora; y la turbidez
MEDIDA por satélite en la vista del golfo: compuesto con el último dato sin
nubes de cada celda (`compuesto` de pluma), qué días entran (lo que dice el
rótulo), qué parte del mar ve y la turbidez junto a cada desembocadura. El
día bueno y los pueblos que se encienden los decide el guion
(formatos/temporal.mjs, `guionLubina`).

«La ola de la previsión no es la que rompe en tu orilla» (`modo: "fondo"`,
2026-12-20): las mismas series por ciudad (ola y periodo de pico) y la ola de
IBI mar adentro frente al vídeo de la observación (`observacion` de
formatos-zonas.json). El guion decide si hay mar de fondo (`guionFondo`).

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


def cerca_de(d, lo, la, km):
    """Celdas de mar del modelo a ≤ km del punto."""
    LA, LO = np.meshgrid(d["lats"], d["lons"], indexing="ij")
    dist = np.hypot(np.radians(LO - lo) * np.cos(np.radians(la)), np.radians(LA - la)) * 6371
    return np.isfinite(d["olas"]).all(axis=0) & (dist <= km)


def series_periodo(z, d, cfg):
    """Mar del modelo, ola más alta a la vista y, por ciudad, ola y periodo de pico (VTPK) en cada hora."""
    olas, lats, lons = d["olas"], d["lats"], d["lons"]
    mar = np.isfinite(olas).all(axis=0)
    LA, LO = np.meshgrid(lats, lons, indexing="ij")
    px, py = comun.a_pixel(comun.caja(z), LO, LA)
    vista = mar & (px >= 0) & (px < comun.W) & (py >= comun.VISIBLE_Y[0]) & (py <= comun.VISIBLE_Y[1])
    max_vista = [round(float(np.nanmax(np.where(vista, o, np.nan))), 2) for o in olas]
    ciudades = []
    for nombre, lo, la, vista_c, etiqueta in cfg["ciudades"]:
        cerca = cerca_de(d, lo, la, cfg.get("kmOla", 5))
        if cerca.sum() < 1:
            raise SystemExit(f"{nombre}: sin celdas de oleaje a {cfg.get('kmOla', 5)} km")
        ola = [round(float(np.nanmax(o[cerca])), 2) for o in olas]
        periodo = [round(float(np.nanmax(p[cerca])), 1) for p in d["periodo"]]
        ciudades.append({"nombre": nombre, "lon": lo, "lat": la, "vista": vista_c, "etiqueta": etiqueta, "ola": ola, "periodo": periodo})
    return mar, max_vista, ciudades


def fondo(z, d, cfg):
    """«La ola de la previsión no es la que rompe en tu orilla»: series por ciudad (ola y periodo de pico)
    y la ola que daba IBI mar adentro frente al vídeo de la observación, si los datos llegan a esa hora."""
    _, max_vista, ciudades = series_periodo(z, d, cfg)
    horas = [str(h) for h in d["horas"]]
    ob = cfg["observacion"]
    modelo = None
    if ob["hora"] in horas:
        i = horas.index(ob["hora"])
        cerca = cerca_de(d, ob["punto"][0], ob["punto"][1], ob.get("km", cfg.get("kmOla", 5)))
        if cerca.any():
            modelo = {"ola": round(float(np.nanmax(d["olas"][i][cerca])), 2), "periodo": round(float(np.nanmax(d["periodo"][i][cerca])), 1), "fuente": "datos"}
    return {"modo": "fondo", "horas_todas": horas, "max_vista": max_vista, "ciudades": ciudades, "zoom": cfg["zoom"],
            "km_ola": cfg.get("kmOla", 5), "periodo_largo": cfg.get("periodoLargo", 16), "ola_min": cfg.get("olaMin", 2.5),
            "observacion": {**ob, "modelo": modelo or {**ob["modelo"], "fuente": "apuntado"}},
            "escala": [0, float(max(8, np.ceil(np.nanmax(max_vista))))]}


def caja_rio(lon, lat, ancho, boca=0.55):
    """Encuadre del vídeo (mismo aspecto que el mapa) con la boca del río a `boca` de alto desde arriba."""
    alto = ancho * np.cos(np.radians(lat)) * comun.MAP_H / comun.W
    lat1 = lat + boca * alto
    return (lon - ancho / 2, lat1 - alto, lon + ancho / 2, lat1)


def zoom_rio(d, cfg, mar, solo_dia=None):
    """Lubina v2 (2026-12-20, Mikel: «haría zoom en alguno para que se entienda»): la boca de río con la
    pluma más clara en UNA imagen del satélite (un solo día, sin mezclar fechas): más celdas ≥ umbral a ≤ km
    de la boca, con al menos `coberturaMin` del mar del encuadre sin nubes. Devuelve el río, el día, el
    encuadre y dos puntos para los rótulos: «agua tomada» (lo más turbio junto a la boca) y «agua limpia»
    (mar adentro, arriba del encuadre), o None."""
    from pluma.analizar import distancias
    zr = cfg.get("zoomRio") or {}
    umbral = zr.get("umbral", cfg["spm"].get("umbral", 3.0))
    km = zr.get("km", 10)
    slats, slons = d["spm_lats"], d["spm_lons"]
    fechas = [str(f) for f in d["spm_fechas"]]
    SA, SO = np.meshgrid(slats, slons, indexing="ij")
    lats, lons = d["lats"], d["lons"]
    iy = np.clip(np.searchsorted(-lats, -SA), 0, len(lats) - 1)
    ix = np.clip(np.searchsorted(lons, SO), 0, len(lons) - 1)
    mejor = None
    for nombre, lo, la, _ in cfg["rios"]:
        caja = caja_rio(lo, la, zr.get("ancho", 0.4), zr.get("boca", 0.55))
        gx, gy = comun.a_pixel(caja, SO, SA)
        dentro = (gx >= 0) & (gx < comun.W) & (gy >= comun.VISIBLE_Y[0]) & (gy <= comun.VISIBLE_Y[1])
        dist = distancias(slats, slons, lo, la)
        mar_c = dentro & (mar[iy, ix] | (dist <= km))
        if mar_c.sum() < 20:
            continue
        for k, f in enumerate(fechas):
            if solo_dia is not None and k != solo_dia:
                continue
            campo = d["spm"][k]
            ok = np.isfinite(campo)
            cob = float((ok & mar_c).sum() / mar_c.sum())
            n = int((ok & (campo >= umbral) & (dist <= km)).sum())
            if cob < zr.get("coberturaMin", 0.6) or n < zr.get("celdasMin", 6):
                continue
            pref = nombre == zr.get("preferir")
            if mejor is None or (pref, n, f) > (mejor["nombre"] == zr.get("preferir"), mejor["celdas"], mejor["fecha"]):
                cerca = ok & (dist <= km)
                j = np.nanargmax(np.where(cerca, campo, -1))
                # Agua limpia: mar adentro (el tercio de arriba del encuadre), lo más limpio cerca del centro.
                arriba = ok & mar_c & (gy >= zr.get("limpiaDesdeY", 0)) & (gy <= comun.VISIBLE_Y[0] + zr.get("limpiaArriba", 0.35) * (comun.VISIBLE_Y[1] - comun.VISIBLE_Y[0]))
                if not arriba.any():
                    continue
                p20 = np.percentile(campo[arriba], 20)
                cand = arriba & (campo <= p20)
                jl = np.argmin(np.where(cand, np.abs(gx - comun.W * zr.get("limpiaX", 0.6)), np.inf))
                mejor = {"nombre": nombre, "pueblo": (zr.get("pueblos") or {}).get(nombre), "lon": lo, "lat": la, "fecha": f,
                         "indice": k, "caja": [round(x, 4) for x in caja], "celdas": n, "cobertura": round(cob, 2),
                         "tomada": {"lon": round(float(SO.flat[j]), 4), "lat": round(float(SA.flat[j]), 4), "spm": round(float(campo.flat[j]), 1)},
                         "limpia": {"lon": round(float(SO.flat[jl]), 4), "lat": round(float(SA.flat[jl]), 4), "spm": round(float(campo.flat[jl]), 2)},
                         # Para «X veces más turbia»: la mediana de mar adentro, no el punto más limpio.
                         "mar_adentro": round(float(np.median(campo[arriba])), 2)}
    return mejor


def costa_turbia(d, cfg):
    """Lubina v4 (2026-12-20, Mikel: «agua turbia en toda la costa, no solo en el Pas»): el día del
    satélite (UNA imagen, sin mezclar fechas) que ve más bocas de río de toda la costa norte con agua
    turbia (≥ umbral, «turbia») o algo turbia (≥ umbralAlgo, «algo») a ≤ kmRio km; a igualdad, el que
    ve más bocas, el de más bocas turbias y el más reciente. Por boca: su
    turbidez máxima ese día o None (nubes). Devuelve {fecha, indice, rios} o None."""
    from pluma.analizar import distancias
    s = cfg["spm"]
    umbral, km, algo = s.get("umbral", 3.0), s.get("kmRio", 6), s.get("umbralAlgo", 1.0)
    slats, slons = d["spm_lats"], d["spm_lons"]
    fechas = [str(f) for f in d["spm_fechas"]]
    cerca = [distancias(slats, slons, lo, la) <= km for _, lo, la, _ in cfg["rios"]]
    mejor = None
    for k, f in enumerate(fechas):
        campo = d["spm"][k]
        rios = []
        for (nombre, lo, la, _), c in zip(cfg["rios"], cerca):
            v = campo[c & np.isfinite(campo)]
            spm = round(float(v.max()), 1) if v.size >= 3 else None
            rios.append({"nombre": nombre, "lon": lo, "lat": la, "spm": spm,
                         "estado": "nubes" if spm is None else "turbia" if spm >= umbral else "algo" if spm >= algo else "limpia"})
        turbias = sum(r["estado"] == "turbia" for r in rios)
        algo_t = sum(r["estado"] in ("turbia", "algo") for r in rios)
        vistas = sum(r["estado"] != "nubes" for r in rios)
        clave = (algo_t, vistas, turbias, f)
        if turbias and (mejor is None or clave > mejor[0]):
            mejor = (clave, {"fecha": f, "indice": k, "rios": rios, "turbias": turbias, "algo": algo_t - turbias, "vistas": vistas})
    return mejor[1] if mejor else None


def lubina(z, d, cfg):
    """Series por ciudad (ola y periodo de pico) y turbidez medida en la vista del golfo."""
    from pluma.analizar import compuesto, distancias
    olas, lats, lons = d["olas"], d["lats"], d["lons"]
    horas = [str(h) for h in d["horas"]]
    mar, max_vista, ciudades = series_periodo(z, d, cfg)
    # Turbidez: el último dato sin nubes de cada celda en la ventana (SPM, g/m³).
    s = cfg["spm"]
    fechas = [str(f) for f in d["spm_fechas"]]
    campos, edades = compuesto(d["spm"], edad_max=len(fechas))
    ultimo, edad = campos[-1], edades[-1]
    slats, slons = d["spm_lats"], d["spm_lons"]
    SA, SO = np.meshgrid(slats, slons, indexing="ij")
    zl0, zl1, zlat1 = cfg["zoom"]
    lon0, lat0, lon1, lat1 = comun.caja(z)
    zlat0 = zlat1 - (lat1 - lat0) * (zl1 - zl0) / (lon1 - lon0)
    gx, gy = comun.a_pixel((zl0, zlat0, zl1, zlat1), SO, SA)
    en_golfo = (gx >= 0) & (gx < comun.W) & (gy >= comun.VISIBLE_Y[0]) & (gy <= comun.VISIBLE_Y[1])
    # Mar según el modelo de olas (celda de IBI más cercana): el satélite no da dato en tierra.
    iy = np.clip(np.searchsorted(-lats, -SA), 0, len(lats) - 1)
    ix = np.clip(np.searchsorted(lons, SO), 0, len(lons) - 1)
    golfo_mar = en_golfo & mar[iy, ix]
    con = golfo_mar & np.isfinite(ultimo)
    if not con.any():
        raise SystemExit("lubina: el satélite no ve nada del golfo en la ventana")
    # Días que entran de verdad en el compuesto (el rótulo dice todo el rango).
    dias = np.array([len(fechas) - 1 - e for e in edad[con]])
    p5, p95 = dias.min(), dias.max()
    rios = []
    for nombre, lo, la, etiqueta in cfg["rios"]:
        dist = distancias(slats, slons, lo, la)
        cerca = (dist <= s.get("kmRio", 6)) & np.isfinite(ultimo)
        rios.append({"nombre": nombre, "lon": lo, "lat": la, "etiqueta": etiqueta,
                     "spm": round(float(np.nanmax(ultimo[cerca])), 1) if cerca.any() else None})
    mar_adentro = ultimo[con & (gy <= comun.VISIBLE_Y[0] + 300)]
    costa = costa_turbia(d, cfg)
    return {"modo": "lubina", "horas_todas": horas, "max_vista": max_vista, "ciudades": ciudades, "zoom": cfg["zoom"],
            "calma": cfg.get("calma", 3.0), "horas_bajando": cfg.get("horasBajando", 6), "ola_temporal": cfg.get("olaTemporal", 4.0),
            "km_ola": cfg.get("kmOla", 5), "tarjetas": cfg.get("tarjetas"), "clip": cfg.get("clip"),
            "indice_turbidez": cfg.get("indiceTurbidez"),
            "spm": {"desde": fechas[int(p5)], "hasta": fechas[int(p95)], "fechas": fechas, "cobertura": round(float(con.sum() / max(1, golfo_mar.sum())), 2),
                    "cobertura_min": s.get("coberturaMin", 0.5), "umbral": s.get("umbral", 4.0), "km_rio": s.get("kmRio", 6), "rios": rios,
                    "mar_adentro_mediana": round(float(np.median(mar_adentro)), 2) if mar_adentro.size else None,
                    "dataset": str(d["spm_dataset"]), "doi": str(d["spm_doi"]), "rio": zoom_rio(d, cfg, mar, solo_dia=(costa or {}).get("indice")) if costa else zoom_rio(d, cfg, mar),
                    "costa": costa},
            "escala": [0, float(max(8, np.ceil(np.nanmax(max_vista))))]}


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
    if cfg and cfg.get("modo") == "lubina":
        out.update(lubina(z, datos, cfg))
    elif cfg and cfg.get("modo") == "fondo":
        out.update(fondo(z, datos, cfg))
    elif cfg:
        out.update(costa(z, datos, cfg))
    with open(a.salida, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    print(json.dumps({k: out[k] for k in ("pico", "inicio_costa", "max_mar_adentro", "escala")}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
