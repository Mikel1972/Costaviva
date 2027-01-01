#!/usr/bin/env python3
"""scripts/fuentes/climatologia-agua.py

Climatología diaria de la temperatura del agua en superficie de cada spot,
para el aviso de «ola de calor marina» / «agua más fría de lo normal»
(assets/js/avisos-agua.js, CLAUDE.md «Avisos del agua»). Sin IA, sin API de
pago y SIN Open-Meteo: solo reanálisis de Copernicus Marine (uso comercial
permitido citando «Generated using E.U. Copernicus Marine Service
Information» y el DOI del producto).

Productos (comprobados con `copernicusmarine describe`, toolbox 2.5.0, el
2026-12-09):
  España y Portugal (--region es):
    IBI_MULTIYEAR_PHY_005_002 (DOI 10.48670/moi-00029)
    dataset cmems_mod_ibi_phy-temp_my_0.027deg_P1D-m, variable thetao (°C),
    medias diarias, 1993-01-01 .. 2026-09-08 (con la extensión «interim»),
    rejilla 1/36° (la misma del IBI de cada día), primer nivel 0,494 m.
    arco-time-series: trozos de 16x16 celdas y 2381 días.
  Nueva Zelanda (--region nz):
    GLOBAL_MULTIYEAR_PHY_001_030 (DOI 10.48670/moi-00021)
    dataset cmems_mod_glo_phy_my_0.083deg_P1D-m, variable thetao (°C),
    medias diarias, 1993-01-01 .. 2026-10-27, rejilla 1/12°, primer nivel
    0,494 m. arco-time-series: trozos de 16x16 celdas y 2081 días.

Periodo de referencia: los 10 últimos años completos que tienen los dos
productos, 2016-01-01 .. 2025-12-31 (--desde-anio / --hasta-anio).

Cálculo (Hobday et al. 2016, Progress in Oceanography 141: 227-238): para
cada día del año (calendario de 366 días: el 29 de febrero tiene su sitio y
en los años no bisiestos esa fecha cae en el 1 de marzo), todos los valores
diarios de los años de referencia a ± VENTANA (5) días de esa fecha (ventana
de 11 días); de ahí la media, el percentil 10 y el 90 (interpolación lineal,
como numpy y el tipo 7 de R). Después, como Hobday, se suavizan las tres
curvas con una media móvil circular de SUAVIZADO (31) días. Un año cuenta
para un día si tiene al menos MIN_DIAS_ANIO de los 11 días; sin MIN_ANIOS
años, ese día queda null (nunca se adivina).

Salida (pequeña, ~7 kB por spot): <salida>/climatologia-agua/<slug>.json
  {v, region, fuentes: {agua}, producto, dataset, doi, dois, atribucion,
   periodo: [2016, 2025], ventana_dias, suavizado_dias, celda: [lat, lon],
   media: [366], p10: [366], p90: [366]}   (°C con 2 decimales; null = sin dato)
Índice 0 = 1 de enero, 59 = 29 de febrero, 365 = 31 de diciembre.

Cómo se descarga: como descargar-ibi.py, el servicio arco-time-series y solo
los bloques de 16x16 celdas que tienen la celda de algún spot, con indexado
vectorial de puntos (cada trozo del Zarr se baja una vez). La celda de cada
spot es la de mar más cercana (≤ RADIO_SPOT°) según UN día del servicio
arco-geo-series. Va por tandas de --lote-spots spots: cada tanda se escribe
en cuanto acaba, así que si el job se corta, lo escrito se sube igual. Con
--existentes-url se saltan los spots que ya están en Storage con el mismo
periodo (reanudar sin repetir); --rehacer lo ignora.

Credenciales: COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD (como
descargar-ibi.py; en el workflow, de los secrets COPERNICUSMARINE_USERNAME /
_PASSWORD). Sin ellas, en rojo.

Uso:
  python -I climatologia-agua.py --puntos puntos.json --salida dir [--region es]
       [--existentes-url URL] [--max-spots N] [--lote-spots 25] [--rehacer]
  python -I climatologia-agua.py --prueba --puntos puntos.json --salida dir
       (datos sintéticos, sin red ni cuenta: comprueba el formato)
"""
import argparse
import json
import math
import os
import time
import urllib.request
from datetime import date, datetime, timedelta, timezone

import numpy as np

VENTANA = 5          # ± días (ventana de 11, Hobday)
SUAVIZADO = 31       # media móvil circular de 31 días (Hobday)
MIN_DIAS_ANIO = 8    # de los 11 días de la ventana, para contar ese año
MIN_ANIOS = 7        # de los 10 años de referencia
BLOQUE = 16          # trozo espacial del servicio arco-time-series
RADIO_SPOT = 0.25    # grados: celda de mar más cercana al spot
ATRIBUCION = "Generated using E.U. Copernicus Marine Service Information"
VERSION = 1

REGIONES = {
    "es": {
        "producto": "IBI_MULTIYEAR_PHY_005_002",
        "dataset": "cmems_mod_ibi_phy-temp_my_0.027deg_P1D-m",
        "doi": "10.48670/moi-00029",
        # El dato de cada día (agua-diaria.mjs) sale de IBI_ANALYSISFORECAST_PHY_005_001.
        "dois": ["10.48670/moi-00029", "10.48670/moi-00027"],
        "fuente": "copernicus-ibi-my",
        "caja": None,  # todo el dominio de IBI (los trozos quedan alineados)
        "prueba": {"lat": (26.0, 46.0), "lon": (-19.0, 5.0), "paso": 0.0277786},
    },
    "nz": {
        "producto": "GLOBAL_MULTIYEAR_PHY_001_030",
        "dataset": "cmems_mod_glo_phy_my_0.083deg_P1D-m",
        "doi": "10.48670/moi-00021",
        # El dato de cada día sale de GLOBAL_ANALYSISFORECAST_PHY_001_024.
        "dois": ["10.48670/moi-00021", "10.48670/moi-00016"],
        "fuente": "copernicus-glo-my",
        # Caja de los spots de NZ (GLOBAL es mundial: no se abre entero).
        "caja": (-48.0, -33.0, 165.0, 179.5),
        "prueba": {"lat": (-48.0, -33.0), "lon": (165.0, 179.5), "paso": 1 / 12},
    },
}


# ---------------------------------------------------------------------------
# Lógica pura (test/climatologia_agua_test.py)
# ---------------------------------------------------------------------------
def indice_dia(d):
    """Índice 0..365 del día en el calendario de 366 días (año 2000)."""
    return (date(2000, d.month, d.day) - date(2000, 1, 1)).days


def fecha_en(anio, i):
    """Fecha del índice i en el año dado; el 29-F de un año no bisiesto
    cae en el 1 de marzo (igual que mismaFechaEn de avisos-agua.js)."""
    md = date(2000, 1, 1) + timedelta(days=i)
    try:
        return date(anio, md.month, md.day)
    except ValueError:
        return date(anio, 3, 1)


def percentil(valores, p):
    """Interpolación lineal (tipo 7), como percentil() de avisos-agua.js."""
    v = np.sort(np.asarray([x for x in valores if np.isfinite(x)], dtype=np.float64))
    if not len(v):
        return math.nan
    h = (len(v) - 1) * p
    lo, hi = int(math.floor(h)), int(math.ceil(h))
    return float(v[lo] + (v[hi] - v[lo]) * (h - lo))


def suavizar_circular(arr, ancho=SUAVIZADO):
    """Media móvil circular (366 días). Un día se queda NaN si en su ventana
    hay menos de 2/3 de valores."""
    a = np.asarray(arr, dtype=np.float64)
    if ancho <= 1:
        return a.copy()
    n, r = len(a), ancho // 2
    out = np.full(n, np.nan)
    for i in range(n):
        idx = [(i + k) % n for k in range(-r, r + 1)]
        w = a[idx]
        ok = np.isfinite(w)
        if ok.sum() * 3 >= len(w) * 2:
            out[i] = float(w[ok].mean())
    return out


def climatologia(inicio, valores, desde_anio, hasta_anio, ventana=VENTANA, suavizado=SUAVIZADO,
                 min_dias_anio=MIN_DIAS_ANIO, min_anios=MIN_ANIOS):
    """Media, p10 y p90 por día del año (arrays de 366, NaN = sin dato).

    inicio: date del valores[0]; valores: medias diarias seguidas (NaN = sin
    dato). Solo cuentan los años desde_anio..hasta_anio."""
    v = np.asarray(valores, dtype=np.float64)
    media, p10, p90 = (np.full(366, np.nan) for _ in range(3))
    for i in range(366):
        junt = []
        anios = 0
        for a in range(desde_anio, hasta_anio + 1):
            c = (fecha_en(a, i) - inicio).days
            lo, hi = c - ventana, c + ventana + 1
            if lo < 0 or hi > len(v):
                continue
            w = v[lo:hi]
            w = w[np.isfinite(w)]
            if len(w) >= min_dias_anio:
                junt.extend(w.tolist())
                anios += 1
        if anios < min_anios:
            continue
        media[i] = float(np.mean(junt))
        p10[i] = percentil(junt, 0.1)
        p90[i] = percentil(junt, 0.9)
    return suavizar_circular(media, suavizado), suavizar_circular(p10, suavizado), suavizar_circular(p90, suavizado)


def redondear(arr, dec=2):
    return [None if not np.isfinite(x) else round(float(x), dec) for x in arr]


def fichero_spot(region, slug, celda, desde_anio, hasta_anio, media, p10, p90, prueba=False):
    r = REGIONES[region]
    return {
        "v": VERSION,
        "region": region,
        "spot": slug,
        "fuentes": {"agua": r["fuente"]},
        "producto": r["producto"],
        "dataset": r["dataset"],
        "doi": r["doi"],
        "dois": r["dois"],
        "atribucion": ATRIBUCION,
        "periodo": [desde_anio, hasta_anio],
        "ventana_dias": VENTANA,
        "suavizado_dias": SUAVIZADO,
        "celda": celda,
        "generado_en": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "prueba": bool(prueba),
        "media": redondear(media),
        "p10": redondear(p10),
        "p90": redondear(p90),
    }


def completo(j, desde_anio, hasta_anio):
    """¿Un fichero ya subido vale (misma versión y periodo, con datos)?"""
    return (isinstance(j, dict) and j.get("v") == VERSION and j.get("periodo") == [desde_anio, hasta_anio]
            and not j.get("prueba") and isinstance(j.get("p90"), list) and len(j["p90"]) == 366
            and sum(1 for x in j["p90"] if x is not None) >= 300)


def celda_cercana(lats, lons, masc, lat, lon, radio=RADIO_SPOT):
    """Índices (iy, ix) de la celda con dato más cercana dentro de `radio`°
    (igual que descargar-ibi.py)."""
    iy0 = int(np.argmin(np.abs(lats - lat)))
    ix0 = int(np.argmin(np.abs(lons - lon)))
    paso = abs(float(lats[1] - lats[0]))
    n = int(math.ceil(radio / paso)) + 1
    y0, y1 = max(0, iy0 - n), min(len(lats), iy0 + n + 1)
    x0, x1 = max(0, ix0 - n), min(len(lons), ix0 + n + 1)
    sub = masc[y0:y1, x0:x1]
    if not sub.any():
        return None
    yy, xx = np.nonzero(sub)
    la, lo = lats[y0 + yy], lons[x0 + xx]
    d2 = (la - lat) ** 2 + ((lo - lon) * math.cos(math.radians(lat))) ** 2
    k = int(np.argmin(d2))
    if math.sqrt(d2[k]) > radio:
        return None
    return int(y0 + yy[k]), int(x0 + xx[k])


# ---------------------------------------------------------------------------
# Red
# ---------------------------------------------------------------------------
def leer_existente(base, slug):
    if not base:
        return None
    try:
        with urllib.request.urlopen(f"{base.rstrip('/')}/{slug}.json?v={int(time.time())}", timeout=30) as r:
            return json.load(r)
    except Exception:
        return None


def abrir(region, servicio, inicio, fin):
    import copernicusmarine
    r = REGIONES[region]
    caja = r["caja"] or (None, None, None, None)
    return copernicusmarine.open_dataset(
        dataset_id=r["dataset"], variables=["thetao"], service=servicio,
        start_datetime=inicio, end_datetime=fin,
        minimum_depth=0, maximum_depth=1,
        minimum_latitude=caja[0], maximum_latitude=caja[1],
        minimum_longitude=caja[2], maximum_longitude=caja[3],
    )


def superficie(da):
    for d in ("depth", "elevation"):
        if d in da.dims:
            da = da.isel({d: 0})
    return da


def datos_prueba(region, puntos, inicio, dias):
    """Dataset sintético (dask, perezoso) con la forma del real: estación
    senoidal + ruido; tierra en un cuadrado al lado de cada punto."""
    import dask.array as da_
    import xarray as xr
    pr = REGIONES[region]["prueba"]
    lats = np.arange(pr["lat"][0], pr["lat"][1], pr["paso"])
    lons = np.arange(pr["lon"][0], pr["lon"][1], pr["paso"])
    t = np.array([np.datetime64(inicio + timedelta(days=k), "ns") for k in range(dias)])
    tierra = np.zeros((len(lats), len(lons)), dtype=bool)
    for p in puntos:
        iy = int(np.argmin(np.abs(lats - p["lat"])))
        ix = int(np.argmin(np.abs(lons - p["lon"])))
        tierra[max(0, iy - 3):iy + 1, ix:ix + 4] = True
    doy = np.array([(inicio + timedelta(days=k)).timetuple().tm_yday for k in range(dias)])
    estacion = 16 + 4 * np.sin(2 * np.pi * (doy - 120) / 365.25)
    ruido = da_.random.default_rng(1).normal(0, 0.6, (dias, len(lats), len(lons)), chunks=(dias, BLOQUE, BLOQUE))
    a = (ruido + da_.from_array(estacion[:, None, None])).astype(np.float32)
    a = da_.where(da_.from_array(~tierra, chunks=(BLOQUE, BLOQUE))[None], a, np.float32(np.nan))
    return xr.Dataset({"thetao": (("time", "latitude", "longitude"), a)},
                      coords={"time": t, "latitude": lats, "longitude": lons})


def extraer(ds, celdas, inicio, dias, lote_bloques=30):
    """Medias diarias (n_celdas, dias) en inicio..inicio+dias-1 (NaN = sin
    dato), por tandas de bloques de 16x16 vecinos (como descargar-ibi.py)."""
    import xarray as xr
    n = len(celdas)
    out = np.full((n, dias), np.nan, dtype=np.float32)
    grupos = {}
    for k, (iy, ix) in enumerate(celdas):
        grupos.setdefault((iy // BLOQUE, ix // BLOQUE), []).append(k)
    claves = sorted(grupos)
    t0 = np.datetime64(inicio, "ns")
    t1 = np.datetime64(inicio + timedelta(days=dias - 1), "ns")
    base = np.datetime64(inicio, "D")
    t_ini = time.time()
    for a in range(0, len(claves), lote_bloques):
        ks = [k for c in claves[a:a + lote_bloques] for k in grupos[c]]
        iys = [celdas[k][0] for k in ks]
        ixs = [celdas[k][1] for k in ks]
        for intento in range(3):
            try:
                sel = superficie(ds["thetao"]).isel(
                    latitude=xr.DataArray(iys, dims="p"), longitude=xr.DataArray(ixs, dims="p")
                ).sel(time=slice(t0, t1)).load()
                break
            except Exception as e:  # red: reintento con espera
                if intento == 2:
                    raise
                print(f"::warning::tanda {a}: {e}; reintento", flush=True)
                time.sleep(15 * (intento + 1))
        idx = (sel["time"].values.astype("datetime64[D]") - base).astype(int)
        ok = (idx >= 0) & (idx < dias)
        arr = sel.transpose("p", "time").values
        out[np.ix_(ks, idx[ok])] = arr[:, ok]
        print(f"  {min(a + lote_bloques, len(claves))}/{len(claves)} bloques, {time.time() - t_ini:.0f} s", flush=True)
    return out, len(claves)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--puntos", required=True, help="JSON [{id, tipo, lat, lon}] (scripts/fuentes/puntos.mjs)")
    ap.add_argument("--salida", required=True)
    ap.add_argument("--region", choices=sorted(REGIONES), default="es")
    ap.add_argument("--desde-anio", type=int, default=2016)
    ap.add_argument("--hasta-anio", type=int, default=2025)
    ap.add_argument("--existentes-url", default="", help="base pública de climatologia-agua/ para saltar lo hecho")
    ap.add_argument("--rehacer", action="store_true")
    ap.add_argument("--max-spots", type=int, default=0, help="como mucho N spots en esta ejecución (0 = todos)")
    ap.add_argument("--lote-spots", type=int, default=25)
    ap.add_argument("--prueba", action="store_true")
    a = ap.parse_args()
    t_inicio = time.time()

    puntos = [p for p in json.load(open(a.puntos, encoding="utf-8")) if p.get("tipo", "spot") == "spot"]
    pendientes = []
    for p in puntos:
        if not a.rehacer and not a.prueba and completo(leer_existente(a.existentes_url, p["id"]), a.desde_anio, a.hasta_anio):
            continue
        pendientes.append(p)
    print(f"Climatología del agua ({a.region}): {len(puntos)} spots, {len(puntos) - len(pendientes)} ya hechos, "
          f"{len(pendientes)} pendientes; periodo {a.desde_anio}-{a.hasta_anio}", flush=True)
    if a.max_spots > 0:
        pendientes = pendientes[:a.max_spots]
    if not pendientes:
        print("Nada que hacer.")
        return

    # Un año de margen a cada lado para la ventana de 11 días.
    inicio = date(a.desde_anio, 1, 1) - timedelta(days=VENTANA + 1)
    fin = date(a.hasta_anio, 12, 31) + timedelta(days=VENTANA + 1)
    dias = (fin - inicio).days + 1
    if a.prueba:
        ds_ts = ds_geo = datos_prueba(a.region, pendientes, inicio, dias)
        instante = np.datetime64(inicio, "ns")
    else:
        if not (os.environ.get("COPERNICUSMARINE_SERVICE_USERNAME") and os.environ.get("COPERNICUSMARINE_SERVICE_PASSWORD")):
            print("::error::Faltan COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD (cuenta gratuita de Copernicus Marine)")
            raise SystemExit(1)
        ini_s, fin_s = f"{inicio.isoformat()}T00:00:00", f"{fin.isoformat()}T00:00:00"
        ds_ts = abrir(a.region, "arco-time-series", ini_s, fin_s)
        dia_m = f"{a.hasta_anio}-07-01T00:00:00"
        ds_geo = abrir(a.region, "arco-geo-series", dia_m, dia_m)
        instante = np.datetime64(dia_m)
        print(f"Trozos dask: {ds_ts['thetao'].chunks}", flush=True)

    lats, lons = ds_ts["latitude"].values, ds_ts["longitude"].values
    masc = np.isfinite(np.asarray(superficie(ds_geo["thetao"]).sel(time=instante, method="nearest").values))
    assert masc.shape == (len(lats), len(lons)), "rejilla distinta entre arco-geo-series y arco-time-series"

    dir_sal = os.path.join(a.salida, "climatologia-agua")
    os.makedirs(dir_sal, exist_ok=True)
    hechos, sin_celda, sin_datos, bytes_tot, bloques = 0, [], [], 0, 0
    for l in range(0, len(pendientes), a.lote_spots):
        lote = pendientes[l:l + a.lote_spots]
        con_celda = []
        for p in lote:
            c = celda_cercana(lats, lons, masc, p["lat"], p["lon"])
            if c is None:
                sin_celda.append(p["id"])
                print(f"::warning::sin celda de mar a ≤ {RADIO_SPOT}° para {p['id']}")
                continue
            con_celda.append((p, c))
        if not con_celda:
            continue
        print(f"Tanda {l // a.lote_spots + 1}: {len(con_celda)} spots", flush=True)
        valores, nb = extraer(ds_ts, [c for _, c in con_celda], inicio, dias)
        bloques += nb
        for k, (p, c) in enumerate(con_celda):
            media, p10, p90 = climatologia(inicio, valores[k], a.desde_anio, a.hasta_anio)
            if np.isfinite(p90).sum() < 300:
                sin_datos.append(p["id"])
                print(f"::warning::{p['id']}: la celda no tiene datos suficientes; no se escribe")
                continue
            celda = [round(float(lats[c[0]]), 4), round(float(lons[c[1]]), 4)]
            j = fichero_spot(a.region, p["id"], celda, a.desde_anio, a.hasta_anio, media, p10, p90, a.prueba)
            ruta = os.path.join(dir_sal, f"{p['id']}.json")
            with open(ruta, "w", encoding="utf-8") as fh:
                json.dump(j, fh, separators=(",", ":"))
            bytes_tot += os.path.getsize(ruta)
            hechos += 1

    print(f"Climatología del agua ({a.region}): {hechos} spots escritos ({bytes_tot / 1e3:.0f} kB), "
          f"{bloques} bloques leídos, {time.time() - t_inicio:.0f} s; sin celda: {len(sin_celda)}; sin datos: {len(sin_datos)}")
    if len(sin_celda) + len(sin_datos) > max(2, len(pendientes) * 0.1):
        print("::error::demasiados spots sin climatología")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
