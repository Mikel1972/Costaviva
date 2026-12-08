#!/usr/bin/env python3
"""scripts/fuentes/descargar-radar-hf.py

Corrientes de superficie MEDIDAS por los radares HF de la costa ibérica
(2026-12-08, Mikel: «ok, hazlo también»). Sin IA, sin cuenta y sin clave.
Las usa el planificador en barco («corriente medida hace 4 h») y la matriz
de momentos (`corriente_radar`). La previsión de corriente sigue siendo la
del modelo IBI; esto es lo medido hace poco.

Fuente (comprobada el 2026-12-08): producto In Situ de Copernicus Marine
INSITU_GLO_PHY_UV_DISCRETE_NRT_013_048 (DOI 10.48670/moi-00041), dataset
cmems_obs-ins_glo_phy-cur_nrt_radar-total_irr_202211. Un NetCDF por red y
día UTC, público en S3 sin cuenta:
  https://s3.waw3-1.cloudferro.com/mdl-native-03/native/<producto>/<dataset>/
    latest/AAAAMMDD/GL_TV_HF_HFR-<RED>-Total_AAAAMMDD.nc
Rejilla regular (LATITUDE, LONGITUDE), horaria, ~4-5 h de retraso; el
fichero del día crece a lo largo del día. EWCT/NSCT en m/s (hacia el este y
hacia el norte). Solo se guarda una celda-hora si QCflag, GDOP_QC y VART_QC
valen 1 (good_data). Las celdas pegadas a la costa no tienen dato.

Licencia: SOLO la copia de Copernicus Marine (licencia CMEMS: uso comercial
y productos derivados permitidos, con atribución «Generated using E.U.
Copernicus Marine Service Information» + DOI). NO usar las copias de
erddap.hfrnode.eu ni de EMODnet EUHFR («contact PI prior to commercial
use»). Cada red guarda su `institution` y `citation` para citarla.

Redes ibéricas con copia en Copernicus (galicia, sin datos desde el
2026-10-20): EUSKOOS (AZTI, Euskadi), DeltaEbro, ICATMAR (Cataluña), Ibiza,
Gibraltar, Lisboa, South (Cádiz-Algarve) y PLOCAN (Gran Canaria).

Salida (la sube subir-storage.mjs al bucket público fuentes-gratuitas):
  corrientes-radar/indice.json             redes, cajas, hora del último dato
  corrientes-radar/<RED>/ultimo.json       por celda, la última hora buena de
                                           hoy y ayer (UTC)
  corrientes-radar/<RED>/<AAAA-MM-DD>.json todas las horas buenas del día
                                           (para la matriz de momentos)
Velocidades en cm/s (enteros). Si una red falla o no tiene fichero, no se
escribe nada de esa red (lo que hay en el bucket sigue valiendo) y el índice
conserva su entrada anterior. Formato: lo lee assets/js/corrientes-radar.js.

Uso:
  python -I descargar-radar-hf.py --salida dir [--redes EUSKOOS,Lisboa]
      [--puntos puntos.json [--radio-km 30]] [--anterior-url URL_BASE_DEL_BUCKET]
      [--fecha AAAA-MM-DD]
Con --puntos (el robot lo pasa) solo se guardan las celdas a <= 30 km de
algún spot o boya: ~3-4 MB al día en vez de ~11.
Necesita netCDF4 y numpy (versión fija en requirements-radar.txt).
"""
import argparse
import datetime as dt
import html
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request

import numpy as np

BASE = ("https://s3.waw3-1.cloudferro.com/mdl-native-03/native/"
        "INSITU_GLO_PHY_UV_DISCRETE_NRT_013_048/"
        "cmems_obs-ins_glo_phy-cur_nrt_radar-total_irr_202211/latest")
REDES = ["EUSKOOS", "DeltaEbro", "ICATMAR", "Ibiza", "Gibraltar", "Lisboa", "South", "PLOCAN"]
PREFIJO = "corrientes-radar"
FUENTE = "Copernicus Marine In Situ (INSITU_GLO_PHY_UV_DISCRETE_NRT_013_048)"
DOI = "10.48670/moi-00041"
ATRIBUCION = "Generated using E.U. Copernicus Marine Service Information"
LICENCIA = "https://marine.copernicus.eu/user-corner/service-commitments-and-licence"
USER_AGENT = "Costaviva/1.0 (+https://costaviva.org; corrientes radar HF)"
RADIO_KM = 30.0         # celdas a <= 30 km de algún spot o boya (--puntos)
MAX_MS = 3.0            # más de 3 m/s (casi 6 nudos) en superficie: dato roto
EPOCA = dt.datetime(1950, 1, 1, tzinfo=dt.timezone.utc)
UTC = dt.timezone.utc


def url_red(red, fecha):
    d = fecha.strftime("%Y%m%d")
    return f"{BASE}/{d}/GL_TV_HF_HFR-{red}-Total_{d}.nc"


def pedir(url, intentos=3):
    for k in range(1, intentos + 1):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=90) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404):
                return None
            if k == intentos:
                raise
        except (urllib.error.URLError, IOError, TimeoutError):
            if k == intentos:
                raise
        time.sleep(5 * k)
    return None


def hora_iso(dias):
    t = EPOCA + dt.timedelta(days=float(dias))
    t = (t + dt.timedelta(seconds=30)).replace(second=0, microsecond=0)
    return t.strftime("%Y-%m-%dT%H:%MZ")


def procesar(lat, lon, dias, u, v, qc, gdop, vart):
    """Arrays de la red -> horas y celdas buenas. Lógica pura (test sin red).

    lat (Y), lon (X), dias (T: días desde 1950), u/v/qc/gdop/vart (T, Y, X)
    como arrays enmascarados o con NaN. Devuelve
      {"horas": [iso...], "datos": [[iHora, iLat, iLon, u_cms, v_cms], ...]}
    solo con celdas cuyos tres indicadores valen 1 y velocidad razonable.
    """
    u = np.ma.filled(np.ma.asarray(u, dtype=float), np.nan)
    v = np.ma.filled(np.ma.asarray(v, dtype=float), np.nan)
    bueno = np.ones(u.shape, dtype=bool)
    for f in (qc, gdop, vart):
        bueno &= np.ma.filled(np.ma.asarray(f), -1) == 1
    bueno &= np.isfinite(u) & np.isfinite(v)
    bueno &= np.hypot(np.where(bueno, u, 0), np.where(bueno, v, 0)) <= MAX_MS
    t, y, x = np.nonzero(bueno)
    datos = [[int(a), int(b), int(c), int(round(u[a, b, c] * 100)), int(round(v[a, b, c] * 100))]
             for a, b, c in zip(t, y, x)]
    return {"horas": [hora_iso(d) for d in np.asarray(dias, dtype=float)], "datos": datos}


def leer_nc(ruta):
    import netCDF4  # solo en el robot; los tests usan procesar()
    with netCDF4.Dataset(ruta) as d:
        d.set_auto_maskandscale(True)
        lat = np.asarray(d["LATITUDE"][:], dtype=float)
        lon = np.asarray(d["LONGITUDE"][:], dtype=float)
        dias = np.asarray(d["TIME"][:], dtype=float)

        def campo(n):
            a = d[n][:]
            return a[:, 0] if a.ndim == 4 else a  # (T, DEPTH, Y, X) -> (T, Y, X)

        res = procesar(lat, lon, dias, campo("EWCT"), campo("NSCT"), campo("QCflag"), campo("GDOP_QC"), campo("VART_QC"))
        meta = {
            "institucion": html.unescape(str(getattr(d, "institution", "") or "")).strip(),
            "cita": html.unescape(str(getattr(d, "citation", "") or "")).strip(),
            "licencia": str(getattr(d, "license", "") or LICENCIA),
        }
    res.update(meta)
    res["lat"] = [round(float(a), 4) for a in lat]
    res["lon"] = [round(float(a), 4) for a in lon]
    return res


def cerca_de_puntos(dia, puntos, radio_km):
    """Deja solo las celdas a <= radio_km de algún spot o boya (planificador
    y matriz trabajan junto a la costa; mar adentro serían MB sin uso)."""
    if not puntos:
        return dia
    la = np.radians(np.asarray(dia["lat"]))[:, None, None]
    lo = np.radians(np.asarray(dia["lon"]))[None, :, None]
    pla = np.radians(np.array([p["lat"] for p in puntos]))[None, None, :]
    plo = np.radians(np.array([p["lon"] for p in puntos]))[None, None, :]
    a = np.sin((pla - la) / 2) ** 2 + np.cos(la) * np.cos(pla) * np.sin((plo - lo) / 2) ** 2
    km = 2 * 6371 * np.arcsin(np.sqrt(np.minimum(a, 1))).min(axis=2)
    dentro = km <= radio_km
    return {**dia, "datos": [x for x in dia["datos"] if dentro[x[1], x[2]]]}


def caja(dia):
    return [min(dia["lat"]), max(dia["lat"]), min(dia["lon"]), max(dia["lon"])]


def fichero_dia(red, fecha, dia):
    """JSON de un día (todas las horas buenas): lo lee la matriz."""
    return {
        "v": 1, "red": red, "fecha": fecha.isoformat(), "unidad": "cm/s",
        "fuente": FUENTE, "doi": DOI, "atribucion": ATRIBUCION,
        "institucion": dia["institucion"], "cita": dia["cita"], "licencia": dia["licencia"],
        "caja": caja(dia), "lat": dia["lat"], "lon": dia["lon"], "horas": dia["horas"],
        # [iHora, iLat, iLon, u, v]: u hacia el este y v hacia el norte, cm/s
        "datos": dia["datos"],
    }


def ultimo(red, dias, generado):
    """Por celda, la última hora buena de los días dados (ayer, hoy)."""
    mejor = {}
    for dia in dias:
        for ih, iy, ix, uu, vv in dia["datos"]:
            h = dia["horas"][ih]
            k = (dia["lat"][iy], dia["lon"][ix])
            if k not in mejor or mejor[k][0] < h:
                mejor[k] = (h, uu, vv)
    horas = sorted({h for h, _, _ in mejor.values()})
    idx = {h: i for i, h in enumerate(horas)}
    puntos = [[la, lo, uu, vv, idx[h]] for (la, lo), (h, uu, vv) in sorted(mejor.items())]
    ref = dias[-1]
    return {
        "v": 1, "red": red, "generado_en": generado, "unidad": "cm/s",
        "fuente": FUENTE, "doi": DOI, "atribucion": ATRIBUCION,
        "institucion": ref["institucion"], "cita": ref["cita"], "licencia": ref["licencia"],
        "caja": [min(caja(d)[0] for d in dias), max(caja(d)[1] for d in dias), min(caja(d)[2] for d in dias), max(caja(d)[3] for d in dias)],
        "hora_ultima": horas[-1] if horas else None,
        "horas": horas,
        # [lat, lon, u, v, iHora]
        "puntos": puntos,
    }


def indice(redes_nuevas, anterior, generado):
    redes = dict((anterior or {}).get("redes") or {})
    for red, u in redes_nuevas.items():
        redes[red] = {"caja": u["caja"], "institucion": u["institucion"], "hora_ultima": u["hora_ultima"],
                      "n_puntos": len(u["puntos"]), "subido_en": generado}
    return {"v": 1, "generado_en": generado, "fuente": FUENTE, "doi": DOI, "atribucion": ATRIBUCION,
            "licencia": LICENCIA, "redes": redes}


def leer_anterior(url):
    try:
        datos = pedir(f"{url}?t={int(time.time())}", intentos=2)
        return json.loads(datos) if datos else None
    except Exception as e:  # sin el índice anterior solo se pierden las redes caídas
        print(f"::warning::sin índice anterior ({url}): {e}")
        return None


def escribir(ruta, obj):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(obj, f, separators=(",", ":"), ensure_ascii=False)
    return os.path.getsize(ruta)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", required=True)
    ap.add_argument("--redes", default=",".join(REDES))
    ap.add_argument("--anterior-url", default=None, help="URL base del bucket público")
    ap.add_argument("--fecha", default=None, help="día UTC «hoy» (AAAA-MM-DD); por defecto, hoy")
    ap.add_argument("--puntos", default=None, help="JSON de puntos.mjs: solo celdas cerca de spots y boyas")
    ap.add_argument("--radio-km", type=float, default=RADIO_KM)
    a = ap.parse_args()
    puntos = None
    if a.puntos:
        with open(a.puntos, encoding="utf-8") as f:
            puntos = [p for p in json.load(f) if isinstance(p.get("lat"), (int, float)) and isinstance(p.get("lon"), (int, float))]
    hoy = dt.date.fromisoformat(a.fecha) if a.fecha else dt.datetime.now(UTC).date()
    fechas = [hoy - dt.timedelta(days=1), hoy]
    generado = dt.datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
    nuevas, fallos, total = {}, [], 0
    with tempfile.TemporaryDirectory() as tmp:
        for red in [r.strip() for r in a.redes.split(",") if r.strip()]:
            dias = []
            for f in fechas:
                try:
                    nc = pedir(url_red(red, f))
                    if not nc:
                        print(f"{red} {f}: sin fichero")
                        continue
                    ruta = os.path.join(tmp, f"{red}-{f}.nc")
                    with open(ruta, "wb") as fh:
                        fh.write(nc)
                    dia = cerca_de_puntos(leer_nc(ruta), puntos, a.radio_km)
                except Exception as e:  # una red rota no tumba a las demás
                    print(f"::warning::{red} {f}: {e}")
                    continue
                if not dia["datos"]:
                    print(f"{red} {f}: sin celdas buenas")
                    continue
                total += escribir(os.path.join(a.salida, PREFIJO, red, f"{f.isoformat()}.json"), fichero_dia(red, f, dia))
                dias.append(dia)
                print(f"{red} {f}: {len(dia['horas'])} horas, {len(dia['datos'])} celdas-hora buenas, hasta {dia['horas'][-1]}")
            if not dias:
                fallos.append(red)
                continue
            u = ultimo(red, dias, generado)
            total += escribir(os.path.join(a.salida, PREFIJO, red, "ultimo.json"), u)
            nuevas[red] = u
            print(f"{red}: último dato {u['hora_ultima']}, {len(u['puntos'])} celdas")
    if not nuevas:
        print(f"::error::Ninguna red de radar HF con datos ({', '.join(fallos)}): no se sube nada y sigue lo anterior")
        return 1
    anterior = leer_anterior(f"{a.anterior_url.rstrip('/')}/{PREFIJO}/indice.json") if a.anterior_url else None
    total += escribir(os.path.join(a.salida, PREFIJO, "indice.json"), indice(nuevas, anterior, generado))
    if fallos:
        print(f"::notice::Sin datos nuevos de: {', '.join(fallos)} (se conserva lo anterior)")
    print(f"Escrito: {len(nuevas)} redes, {total / 1e6:.2f} MB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
