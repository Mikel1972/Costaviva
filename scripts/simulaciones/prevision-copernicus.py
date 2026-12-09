#!/usr/bin/env python3
"""scripts/simulaciones/prevision-copernicus.py

Lo que las simulaciones (CLAUDE.md «Simulaciones por variable», 2026-12-09)
necesitan de Copernicus Marine y no está ya bajado. Sin IA, sin Open-Meteo.

1. Clorofila del SATÉLITE en cada spot, de los últimos --dias-clorofila días
   (la misma observación que la capa 🌿 Clorofila; descargar-capas.py):
     España y Portugal: OCEANCOLOUR_ATL_BGC_L4_NRT_009_116 (DOI 10.48670/moi-00288)
     Nueva Zelanda:     OCEANCOLOUR_GLO_BGC_L4_NRT_009_102 (DOI 10.48670/moi-00279)
   Punto: la celda de satélite más cercana al spot que esté a costa_km o más
   de tierra (5 km en España, 8 en NZ: la franja donde la capa no se fía del
   satélite, aguas «caso 2») y a menos de 25 km. La previsión (persistencia
   amortiguada) la hace simular.mjs con esta serie.
2. Distancia del spot al FRENTE TÉRMICO más cercano en el campo de
   temperatura PREVISTO de cada día (hoy y los 9 siguientes, lo que llegue
   el modelo), con el cálculo de la capa 〰 Frentes: mediana 3x3, Sobel en
   °C/km, umbral umbral_temp_c_km y fuera los frentes de menos de
   min_celdas_frente celdas, en la misma malla (descargar-capas.py, se
   importa, no se copia). Mismos datasets y hora que la capa:
     España y Portugal: IBI_ANALYSISFORECAST_PHY_005_001 (DOI 10.48670/moi-00027),
       cmems_mod_ibi_phy_anfc_0.027deg-2D_PT1H-m, thetao a las 12 UTC
     Nueva Zelanda: GLOBAL_ANALYSISFORECAST_PHY_001_024 (DOI 10.48670/moi-00016),
       cmems_mod_glo_phy_anfc_0.083deg_PT1H-m, thetao a las 00 UTC
   Más lejos de --max-km: null («sin frente cerca»).

Salida: <salida>/copernicus-<region>.json (lo lee simular.mjs; no se sube).
Credenciales: las de descargar-ibi.py. Uso:
  python prevision-copernicus.py --region es --puntos puntos.json --salida dir
  python prevision-copernicus.py --prueba ...   (sintético, sin red ni cuenta)
"""
import argparse
import importlib.util
import json
import math
import os
import time
from datetime import datetime, timedelta, timezone

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
ATRIBUCION = "Generated using E.U. Copernicus Marine Service Information"
RADIO_CHL_KM = 25.0
MAX_KM = 50.0
DIAS_FRENTE = 10  # hoy + 9


def modulo(nombre, ruta):
    spec = importlib.util.spec_from_file_location(nombre, ruta)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


CAPAS = modulo("descargar_capas", os.path.join(AQUI, "..", "fuentes", "descargar-capas.py"))


def km(lat1, lon1, lat2, lon2):
    """Distancia (km) por haversine; admite arrays en el segundo punto."""
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dp = p2 - p1
    dl = np.radians(np.asarray(lon2) - lon1)
    a = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 6371.0 * 2 * np.arcsin(np.sqrt(np.minimum(1.0, a)))


# ---------------------------------------------------------------------------
# Frentes térmicos previstos
# ---------------------------------------------------------------------------

def malla_lats(filas, paso):
    return CAPAS.CAJA["norte"] - (np.arange(filas) + 0.5) * paso


def mascara_frente_termico(temp, lats, cfg):
    """El frente térmico de la capa 〰 Frentes (calcular_frentes) en una
    malla ya regulada (fila 0 = norte)."""
    g_t = CAPAS.sobel_km(CAPAS.mediana3(temp), lats, cfg["paso"])
    with np.errstate(invalid="ignore"):
        return CAPAS.quitar_pequenos(np.nan_to_num(g_t) >= cfg["umbral_temp_c_km"], cfg["min_celdas_frente"])


def distancias_frente(mascara, lats, lons, spots, max_km=MAX_KM):
    """{slug: km al centro de celda de frente más cercano o None (> max_km)}."""
    fy, fx = np.nonzero(mascara)
    flat, flon = lats[fy], lons[fx]
    out = {}
    for s in spots:
        cerca = (np.abs(flat - s["lat"]) < max_km / 100.0) & (np.abs(flon - s["lon"]) < max_km / (100.0 * max(0.2, math.cos(math.radians(s["lat"])))))
        if not cerca.any():
            out[s["id"]] = None
            continue
        d = float(np.min(km(s["lat"], s["lon"], flat[cerca], flon[cerca])))
        out[s["id"]] = round(d, 1) if d <= max_km else None
    return out


def frentes(spots, emision, prueba, region):
    cfg = CAPAS.FRENTES
    d = CAPAS.CAPAS["temperatura-agua"]
    hora = CAPAS.REGION_ACTUAL["hora_utc_temperatura"]
    instantes = [emision + timedelta(days=k, hours=hora) for k in range(DIAS_FRENTE)]
    if prueba:
        _, lats_n, lons_n, v0 = CAPAS.prueba("temperatura-agua")
        campos = [(t, np.roll(v0, -2 * k, axis=0)) for k, t in enumerate(instantes)]
    else:
        ds = CAPAS.abrir(d["dataset"], d["variable"], instantes[0].strftime("%Y-%m-%dT%H:%M:%S"), instantes[-1].strftime("%Y-%m-%dT%H:%M:%S"))
        lats_n, lons_n = ds["latitude"].values, ds["longitude"].values
        tiempos = set(np.asarray(ds["time"].values).astype("datetime64[h]").tolist())
        campos = []
        for t in instantes:
            t64 = np.datetime64(t.replace(tzinfo=None), "h")
            if t64.tolist() not in tiempos:
                continue  # más allá de la previsión: no se inventa
            v = CAPAS.superficie(ds[d["variable"]]).sel(time=np.datetime64(t.replace(tzinfo=None), "ns")).load().values
            if np.isfinite(v).mean() < 0.2:
                continue
            campos.append((t, v))
    paso = cfg["paso"]
    fechas, por_spot, estad = [], {s["id"]: [] for s in spots}, []
    for t, v in campos:
        temp = CAPAS.rejilla(lats_n, lons_n, v, paso)
        lats = malla_lats(temp.shape[0], paso)
        lons = CAPAS.CAJA["oeste"] + (np.arange(temp.shape[1]) + 0.5) * paso
        m = mascara_frente_termico(temp, lats, cfg)
        mar = np.isfinite(temp)
        estad.append(round(100 * float((m & mar).sum()) / max(1, int(mar.sum())), 2))
        dist = distancias_frente(m, lats, lons, spots)
        fechas.append(t.strftime("%Y-%m-%d"))
        for s in spots:
            por_spot[s["id"]].append(dist[s["id"]])
    print(f"Frentes {region}: {len(fechas)} días previstos ({fechas[0] if fechas else '—'}..{fechas[-1] if fechas else '—'}); % del mar con frente térmico: {estad}", flush=True)
    return {
        "producto": d["producto"], "dataset": d["dataset"], "doi": d["doi"], "hora_utc": hora,
        "metodo": "sobel-frente-termico (descargar-capas.py)",
        "umbral_temp_c_km": cfg["umbral_temp_c_km"], "min_celdas_frente": cfg["min_celdas_frente"], "paso": paso,
        "max_km": MAX_KM, "pct_mar_frente": estad, "fechas": fechas, "spots": por_spot,
    }


# ---------------------------------------------------------------------------
# Clorofila del satélite en los spots
# ---------------------------------------------------------------------------

def celdas_clorofila(lats, lons, valores, spots, costa_km):
    """Celda de satélite de cada spot: la más cercana con dato a costa_km o
    más de tierra (sin dato = tierra) y a menos de RADIO_CHL_KM."""
    tierra = ~np.isfinite(valores)
    paso = abs(float(lats[1] - lats[0]))
    # cerca_de trabaja con fila 0 = norte: se le da la máscara en ese orden.
    norte_primero = lats[0] > lats[-1]
    lat_n = lats if norte_primero else lats[::-1]
    t_n = tierra if norte_primero else tierra[::-1]
    costa = CAPAS.cerca_de(t_n, lat_n, paso, costa_km)
    if not norte_primero:
        costa = costa[::-1]
    valida = ~tierra & ~costa
    out = {}
    for s in spots:
        n = int(math.ceil((RADIO_CHL_KM / 111.0) / paso)) + 1
        iy0, ix0 = int(np.argmin(np.abs(lats - s["lat"]))), int(np.argmin(np.abs(lons - s["lon"])))
        y0, y1, x0, x1 = max(0, iy0 - n), min(len(lats), iy0 + n + 1), max(0, ix0 - n), min(len(lons), ix0 + n + 1)
        yy, xx = np.nonzero(valida[y0:y1, x0:x1])
        if not len(yy):
            continue
        d = km(s["lat"], s["lon"], lats[y0 + yy], lons[x0 + xx])
        k = int(np.argmin(d))
        if d[k] <= RADIO_CHL_KM:
            out[s["id"]] = (int(y0 + yy[k]), int(x0 + xx[k]))
    return out


def clorofila(spots, emision, dias, prueba):
    d = CAPAS.CAPAS["clorofila"]
    costa_km = CAPAS.FRENTES["costa_km"]
    inicio = emision - timedelta(days=dias)
    if prueba:
        rng = np.random.default_rng(11)
        fechas = [(inicio + timedelta(days=k)).strftime("%Y-%m-%d") for k in range(dias - 1)]
        serie, celdas = {}, {}
        for s in spots:
            x, base = [], rng.normal(-0.3, 0.3)
            v = base
            for _ in fechas:
                v = base + 0.7 * (v - base) + rng.normal(0, 0.1)
                x.append(round(float(10 ** v), 3))
            serie[s["id"]] = x
            celdas[s["id"]] = [round(s["lat"] + 0.05, 4), round(s["lon"], 4)]
    else:
        import copernicusmarine
        import xarray as xr
        geo = CAPAS.abrir(d["dataset"], d["variable"], (emision - timedelta(days=6)).strftime("%Y-%m-%dT00:00:00"), emision.strftime("%Y-%m-%dT00:00:00"))
        # Máscara de tierra: el último día con datos de verdad.
        lats, lons = geo["latitude"].values, geo["longitude"].values
        ultimo = None
        for t in geo["time"].values[::-1]:
            v = CAPAS.superficie(geo[d["variable"]]).sel(time=t).load().values
            if np.isfinite(v).mean() > 0.2:
                ultimo = v
                break
        if ultimo is None:
            raise SystemExit("::error::clorofila: ningún día reciente con datos")
        idx = celdas_clorofila(lats, lons, ultimo, spots, costa_km)
        ts = copernicusmarine.open_dataset(
            dataset_id=d["dataset"], variables=[d["variable"]],
            start_datetime=inicio.strftime("%Y-%m-%dT00:00:00"), end_datetime=emision.strftime("%Y-%m-%dT00:00:00"),
            service="arco-time-series",
        )
        lat_ts, lon_ts = ts["latitude"].values, ts["longitude"].values
        ids = list(idx)
        iy = [int(np.argmin(np.abs(lat_ts - lats[idx[i][0]]))) for i in ids]
        ix = [int(np.argmin(np.abs(lon_ts - lons[idx[i][1]]))) for i in ids]
        sel = CAPAS.superficie(ts[d["variable"]]).isel(latitude=xr.DataArray(iy, dims="p"), longitude=xr.DataArray(ix, dims="p")).load()
        fechas = [str(np.datetime_as_string(t, unit="D")) for t in sel["time"].values]
        arr = sel.transpose("p", "time").values
        serie = {i: [None if not np.isfinite(x) or x <= 0 else round(float(x), 3) for x in arr[k]] for k, i in enumerate(ids)}
        celdas = {i: [round(float(lats[idx[i][0]]), 4), round(float(lons[idx[i][1]]), 4)] for i in ids}
        # Días sin ningún dato (el NRT publica a veces un día vacío): fuera.
        con = [k for k in range(len(fechas)) if any(serie[i][k] is not None for i in ids)]
        fechas = [fechas[k] for k in con]
        serie = {i: [serie[i][k] for k in con] for i in ids}
    print(f"Clorofila: {len(serie)} spots, {len(fechas)} días ({fechas[0] if fechas else '—'}..{fechas[-1] if fechas else '—'})", flush=True)
    return {"producto": d["producto"], "dataset": d["dataset"], "doi": d["doi"], "costa_km": costa_km,
            "fechas": fechas, "celdas": celdas, "spots": serie}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--region", choices=["es", "nz"], default="es")
    ap.add_argument("--puntos", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--dias-clorofila", type=int, default=30)
    ap.add_argument("--prueba", action="store_true")
    a = ap.parse_args()
    t0 = time.time()
    CAPAS.usar_region(a.region)
    spots = [p for p in json.load(open(a.puntos, encoding="utf-8")) if p.get("tipo", "spot") == "spot"]
    if not a.prueba and not (os.environ.get("COPERNICUSMARINE_SERVICE_USERNAME") and os.environ.get("COPERNICUSMARINE_SERVICE_PASSWORD")):
        print("::error::Faltan COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD")
        raise SystemExit(1)
    emision = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    chl = clorofila(spots, emision, a.dias_clorofila, a.prueba)
    fr = frentes(spots, emision, a.prueba, a.region)
    salida = {
        "v": 1, "region": a.region, "emision": emision.strftime("%Y-%m-%d"),
        "generado_en": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "prueba": bool(a.prueba),
        "atribucion": ATRIBUCION, "dois": sorted({chl["doi"], fr["doi"]}),
        "clorofila": chl, "frentes": fr,
    }
    os.makedirs(a.salida, exist_ok=True)
    ruta = os.path.join(a.salida, f"copernicus-{a.region}.json")
    with open(ruta, "w", encoding="utf-8") as fh:
        json.dump(salida, fh, separators=(",", ":"))
    print(f"Simulaciones (Copernicus {a.region}): {ruta} {os.path.getsize(ruta) / 1e3:.0f} kB en {time.time() - t0:.0f} s")
    if not fr["fechas"]:
        print("::error::sin ningún día previsto de temperatura para los frentes")
        raise SystemExit(1)


if __name__ == "__main__":
    main()
