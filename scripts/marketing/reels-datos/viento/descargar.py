"""Viento a 10 m previsto para el fin de semana (formato «viento»).

ECMWF Open Data, IFS 0,25° (data.ecmwf.int/forecasts; licencia CC BY 4.0 y
condiciones de ECMWF: «may be redistributed and used commercially, subject
to appropriate attribution»). La ejecución más reciente de 00 o 12 UTC que ya
tenga el paso que llega al final del domingo; de cada paso (cada 3 h) solo
se bajan los campos 10u y 10v con una petición HTTP Range (el .index dice
dónde están), una conexión a la vez, como scripts/fuentes/descargar-rachas-ecmwf.py
(se reutilizan sus funciones de red y de GRIB).

--fecha: el viernes (día de publicación). Ventana: de las 00 del viernes a
las 24 del domingo, hora local de la zona.

Uso: python descargar.py --zona id --fecha AAAA-MM-DD --salida x.npz
"""
import argparse
import datetime as dt
import importlib.util
import json
import os
import sys
from zoneinfo import ZoneInfo

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, ".."))
import comun  # noqa: E402

_spec = importlib.util.spec_from_file_location("rachas", os.path.join(comun.RAIZ, "scripts", "fuentes", "descargar-rachas-ecmwf.py"))
rachas = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rachas)

MARGEN = 0.5
DIAS = 3


def campos_del_paso(t, paso):
    """{'10u': (matriz, geo), '10v': ...} del paso, o None si no está publicado."""
    idx = rachas.pedir(rachas.url_paso(t, t.hour, paso, "index"))
    if not idx:
        return None
    out = {}
    for linea in idx.decode().splitlines():
        if not linea.strip():
            continue
        e = json.loads(linea)
        if e.get("param") in ("10u", "10v") and e.get("levtype") == "sfc" and str(e.get("step")) == str(paso):
            grib = rachas.pedir(rachas.url_paso(t, t.hour, paso, "grib2"), (int(e["_offset"]), int(e["_length"])))
            m, geo, _, _ = rachas.decodificar(grib)
            out[e["param"]] = (m, geo)
    return out if len(out) == 2 else None


def recorte(m, geo, caja):
    lon0, lat0, lon1, lat1 = caja
    lats = geo["lat0"] + geo["dlat"] * np.arange(geo["nj"])
    lons = rachas.norm_lon(geo["lon0"] + geo["dlon"] * np.arange(geo["ni"]))
    fj = np.nonzero((lats >= lat0 - MARGEN) & (lats <= lat1 + MARGEN))[0]
    orden = np.argsort(lons)
    lo = lons[orden]
    fi = orden[(lo >= lon0 - MARGEN) & (lo <= lon1 + MARGEN)]
    return m[np.ix_(fj, fi)].astype(np.float32), lats[fj], lons[fi]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--fecha", required=True, help="viernes del fin de semana (día de publicación)")
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    tz = ZoneInfo(comun.zona_horaria(z))
    ini = dt.datetime.fromisoformat(a.fecha).replace(tzinfo=tz).astimezone(dt.timezone.utc).replace(tzinfo=None)
    fin = ini + dt.timedelta(days=DIAS)
    caja = comun.caja(z)
    ahora = dt.datetime.utcnow()
    for t in rachas.ejecuciones_candidatas(ahora, dias=2):
        primero = max(0, int(np.ceil((ini - t).total_seconds() / 3600 / 3)) * 3)
        ultimo = int(np.ceil((fin - t).total_seconds() / 3600 / 3)) * 3
        if ultimo > 144 or primero > ultimo:
            continue
        if not rachas.pedir(rachas.url_paso(t, t.hour, ultimo, "index")):
            continue
        U, V, horas = [], [], []
        for paso in range(primero, ultimo + 1, 3):
            c = campos_del_paso(t, paso)
            if c is None:
                break
            u, lats, lons = recorte(*c["10u"], caja)
            v, _, _ = recorte(*c["10v"], caja)
            U.append(u), V.append(v)
            horas.append((t + dt.timedelta(hours=paso)).strftime("%Y-%m-%dT%H:%M"))
        else:
            np.savez_compressed(a.salida, u=np.stack(U), v=np.stack(V), lats=lats, lons=lons, horas=np.array(horas),
                                ejecucion=t.strftime("%Y-%m-%dT%H:%M"), tz=comun.zona_horaria(z))
            print(f"{a.zona}: ejecución {t:%Y-%m-%d %H} UTC, {len(horas)} pasos {horas[0]} → {horas[-1]}, rejilla {U[0].shape}", flush=True)
            return
    sys.exit(f"{a.zona}: ninguna ejecución de ECMWF publicada llega al final del domingo")


if __name__ == "__main__":
    main()
