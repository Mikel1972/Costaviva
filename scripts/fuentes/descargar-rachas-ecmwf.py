#!/usr/bin/env python3
"""scripts/fuentes/descargar-rachas-ecmwf.py

Rachas de viento a 10 m de ECMWF Open Data (modelo IFS, 0,25°) para los
spots de España, Portugal y Nueva Zelanda (2026-12-06, pedido de Mikel).
Sin IA. Desde la PR #773 (sin Open-Meteo) las rachas salían null: MET Norway
solo las da en Escandinavia.

Qué se baja (comprobado en los .index del portal el 2026-12-06):
  https://data.ecmwf.int/forecasts/<AAAAMMDD>/<HH>z/ifs/0p25/oper/
    <AAAAMMDDHH>0000-<paso>h-oper-fc.grib2 (+ .index con offset y longitud
    de cada campo). Ejecuciones de 00 y 12 UTC, pasos 3..144 cada 3 h.
  Parámetro:
    10fg  (paramId 49) "Maximum 10 metre wind gust since previous
          post-processing", pasos 3..90. stepRange "2-3": la racha máxima de
          la ÚLTIMA HORA antes del paso (igual que wind_gusts_10m de
          Open-Meteo, "maximum of the preceding hour").
    10fg3 (paramId 228028) "Maximum 10 metre wind gust in the last 3 hours",
          pasos 93..144 (stepRange "90-93"): la máxima de las 3 h anteriores.
  El paso 0 no tiene racha (campo constante) y no se usa.
  Solo se baja ese campo de cada paso con una petición HTTP Range (~0,5-0,65
  MB): ~29 MB por ejecución, una sola vez para las dos regiones.

Condiciones de uso de ECMWF (www.ecmwf.int/en/forecasts/datasets/open-data,
leído el 2026-12-06):
  - Licencia: "Their use is governed by the Creative Commons CC-BY-4.0
    licence and the ECMWF Terms of Use. This means that the data may be
    redistributed and used commercially, subject to appropriate
    attribution." Crédito en la app: «ECMWF Open Data (CC BY 4.0)»
    (functions/_lib/rachas-ecmwf.js y assets/js/meteo.js).
  - "access to the Open-Data Portal is currently limited to between 500 and
    2000 simultaneous connections": aquí UNA conexión a la vez, con pausa
    entre peticiones, y solo dos veces al día (después de que se publiquen
    las 00 y 12 UTC). Si la última ejecución ya está en el bucket, no se baja
    nada.
  - "Data are retained for the most recent 12 forecast runs": se mira como
    mucho 2 días atrás.

Salida: una instantánea JSON por zona, atmosfera/rachas-es.json y
atmosfera/rachas-nz.json, en el bucket público fuentes-gratuitas (la sube
subir-storage.mjs). Formato (lo lee functions/_lib/rachas-ecmwf.js):
  { v, fuente: "ecmwf", ejecucion, generado_en, inicio, paso_horas: 3, n,
    escala: 10, unidad: "m/s", rejilla: { paso: 0.25 },
    celdas: { "<lat>_<lon>": [n enteros: racha en m/s x 10, o null] },
    tierra: [claves de las celdas con lsm >= 0,5] }
En la costa, la racha de una celda de tierra es mucho menor que la del mar
de al lado (en Cádiz y Getaria la bilineal con tierra daba rachas por debajo
del viento medio de MET): si alguna de las 4 celdas de un punto es de mar,
rachas-ecmwf.js interpola solo con las de mar.
Solo las celdas de 0,25° a menos de MARGEN celdas de algún spot (o boya):
así un punto cercano a la costa sale por interpolación bilineal y lo lejano
sale null. `inicio` es la primera hora válida; las ANTERIORES (hasta 24 h)
salen de la instantánea previa si estaba en el bucket, para que las horas
ya pasadas de hoy no se queden en blanco al cambiar de ejecución.

Uso:
  python descargar-rachas-ecmwf.py --puntos-es es.json --puntos-nz nz.json \
      --salida dir [--anterior-url URL_BASE_DEL_BUCKET]
  python descargar-rachas-ecmwf.py --prueba ...   (campos sintéticos, sin red)
Necesita eccodes (versión fija en requirements-rachas.txt) salvo --prueba.
"""
import argparse
import datetime as dt
import json
import math
import os
import sys
import time
import urllib.error
import urllib.request

import numpy as np

BASE = "https://data.ecmwf.int/forecasts"
PASOS = list(range(3, 145, 3))
PARAMETROS = ("10fg", "10fg3")
RESOLUCION = 0.25
MARGEN = 2              # celdas de 0,25° alrededor de cada punto
HORAS_PREVIAS = 24      # horas pasadas que se conservan de la instantánea anterior
DIAS_ATRAS = 2          # el portal guarda las últimas 12 ejecuciones
PAUSA_S = 0.3           # entre peticiones (una conexión a la vez)
USER_AGENT = "Costaviva/1.0 (+https://costaviva.org; rachas ECMWF Open Data)"
RUTAS = {"es": "atmosfera/rachas-es.json", "nz": "atmosfera/rachas-nz.json"}
ATRIBUCION = "ECMWF Open Data (CC BY 4.0)"
MAX_RACHA_MS = 80.0     # más que esto en un spot es un dato roto


# --- Rejilla -----------------------------------------------------------------

def norm_lon(lon):
    """Longitud en [-180, 180)."""
    return ((lon + 180.0) % 360.0) - 180.0


def clave(qa, qo):
    """Clave de una celda a partir de cuartos de grado (enteros)."""
    qo = ((qo + 720) % 1440) - 720
    return f"{qa / 4 + 0.0:.2f}_{qo / 4 + 0.0:.2f}"


def celdas_para(puntos, margen=MARGEN):
    """Celdas (qa, qo en cuartos de grado) alrededor de cada punto: la de la
    esquina SO y `margen` más a cada lado, para que la bilineal tenga sus 4
    esquinas aunque el punto esté en el borde."""
    out = set()
    for p in puntos:
        qa = math.floor(float(p["lat"]) * 4)
        qo = math.floor(norm_lon(float(p["lon"])) * 4)
        for da in range(-margen, margen + 2):
            for do in range(-margen, margen + 2):
                a = qa + da
                if -360 <= a <= 360:
                    out.add((a, ((qo + do + 720) % 1440) - 720))
    return sorted(out)


def indices_en_campo(celdas, geo):
    """Índices (fila, columna) de cada celda en un campo de la rejilla `geo`
    (lat0, lon0, dlat, dlon, nj, ni; dlat negativo si va de norte a sur)."""
    filas, cols = [], []
    for qa, qo in celdas:
        j = round((qa / 4 - geo["lat0"]) / geo["dlat"])
        i = round(norm_lon(qo / 4 - geo["lon0"]) / geo["dlon"]) % geo["ni"]
        if not 0 <= j < geo["nj"]:
            raise ValueError(f"celda {qa / 4} fuera de la rejilla")
        filas.append(j)
        cols.append(i)
    return np.array(filas), np.array(cols)


# --- Portal de ECMWF ---------------------------------------------------------

def url_paso(fecha, hora, paso, ext):
    d = fecha.strftime("%Y%m%d")
    return f"{BASE}/{d}/{hora:02d}z/ifs/0p25/oper/{d}{hora:02d}0000-{paso}h-oper-fc.{ext}"


def ejecuciones_candidatas(ahora, dias=DIAS_ATRAS):
    """Ejecuciones de 00 y 12 UTC, de la más reciente posible hacia atrás."""
    out = []
    base = ahora.replace(minute=0, second=0, microsecond=0)
    t = base.replace(hour=12 if base.hour >= 12 else 0)
    limite = base - dt.timedelta(days=dias)
    while t >= limite:
        out.append(t)
        t -= dt.timedelta(hours=12)
    return out


def linea_racha(texto_index, paso, parametros=PARAMETROS):
    """(offset, longitud, parámetro) del campo de racha de `paso` en el
    .index (una línea JSON por campo)."""
    for linea in texto_index.splitlines():
        if not linea.strip():
            continue
        e = json.loads(linea)
        if e.get("param") in parametros and str(e.get("step")) == str(paso) and e.get("levtype") == "sfc":
            return int(e["_offset"]), int(e["_length"]), e["param"]
    return None


def pedir(url, rango=None, intentos=3):
    cab = {"User-Agent": USER_AGENT}
    if rango:
        cab["Range"] = f"bytes={rango[0]}-{rango[0] + rango[1] - 1}"
    for k in range(1, intentos + 1):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=cab), timeout=90) as r:
                datos = r.read()
            time.sleep(PAUSA_S)
            if rango and len(datos) != rango[1]:
                raise IOError(f"rango incompleto ({len(datos)} de {rango[1]} bytes)")
            return datos
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if k == intentos or e.code < 500 and e.code != 429:
                raise
        except (urllib.error.URLError, IOError, TimeoutError):
            if k == intentos:
                raise
        time.sleep(5 * k)
    return None


def ejecucion_completa(ahora):
    """La ejecución más reciente que ya tiene publicado el paso 144."""
    for t in ejecuciones_candidatas(ahora):
        if pedir(url_paso(t, t.hour, PASOS[-1], "index")):
            return t
    return None


def decodificar(grib):
    """GRIB2 de un campo -> (matriz nj x ni en m/s, geo, stepRange, nombre)."""
    import eccodes  # solo aquí: los tests no lo necesitan
    h = eccodes.codes_new_from_message(grib)
    try:
        ni = eccodes.codes_get(h, "Ni")
        nj = eccodes.codes_get(h, "Nj")
        if eccodes.codes_get(h, "jScansPositively") != 0 or eccodes.codes_get(h, "iScansNegatively") != 0:
            raise ValueError("orden de la rejilla inesperado")
        geo = {
            "lat0": eccodes.codes_get(h, "latitudeOfFirstGridPointInDegrees"),
            "lon0": eccodes.codes_get(h, "longitudeOfFirstGridPointInDegrees"),
            "dlat": -eccodes.codes_get(h, "jDirectionIncrementInDegrees"),
            "dlon": eccodes.codes_get(h, "iDirectionIncrementInDegrees"),
            "nj": nj,
            "ni": ni,
        }
        valores = eccodes.codes_get_values(h).astype("float64")
        if eccodes.codes_get(h, "bitmapPresent"):
            valores[valores == eccodes.codes_get(h, "missingValue")] = np.nan
        return valores.reshape(nj, ni), geo, eccodes.codes_get(h, "stepRange"), eccodes.codes_get(h, "shortName")
    finally:
        eccodes.codes_release(h)


# --- Instantánea -------------------------------------------------------------

def a_entero(v):
    if v is None or not np.isfinite(v) or v < 0 or v > MAX_RACHA_MS:
        return None
    return int(round(float(v) * 10))


def recortar(matriz, geo, celdas):
    """Campo global -> {clave: valor} solo de las celdas pedidas (así no se
    guardan en memoria 48 campos globales)."""
    filas, cols = indices_en_campo(celdas, geo)
    return {clave(qa, qo): float(matriz[j, i]) for (qa, qo), j, i in zip(celdas, filas, cols)}


def armar(ejecucion, campos, celdas, anterior=None, generado=None, tierra=None):
    """campos: lista de (paso, {clave: racha m/s}) en orden de paso (ver
    recortar). Devuelve el JSON de la instantánea con las celdas pedidas. Con
    `anterior` (la instantánea previa de la misma zona) añade delante las
    horas válidas que la nueva no tiene, como mucho HORAS_PREVIAS. `tierra`:
    {clave: lsm} del paso 0; las celdas con lsm >= 0,5 van en la lista
    "tierra" (rachas-ecmwf.js usa las de mar cuando un spot tiene alguna
    alrededor)."""
    pasos = [p for p, _ in campos]
    if not pasos or pasos != list(range(pasos[0], pasos[0] + 3 * len(pasos), 3)):
        raise ValueError("faltan pasos: la serie tiene que ir cada 3 h sin huecos")
    inicio = ejecucion + dt.timedelta(hours=pasos[0])
    claves = [clave(qa, qo) for qa, qo in celdas]
    columnas = {k: [a_entero(c.get(k)) for _, c in campos] for k in claves}
    lista_tierra = [k for k in claves if tierra is not None and (tierra.get(k) or 0) >= 0.5]
    previas = 0
    if anterior and anterior.get("paso_horas") == 3 and anterior.get("celdas"):
        ini_ant = dt.datetime.fromisoformat(anterior["inicio"].replace("Z", "+00:00"))
        desde = max(ini_ant, inicio - dt.timedelta(hours=HORAS_PREVIAS))
        dif = (inicio - ini_ant).total_seconds() / 3600
        if dif > 0 and dif % 3 == 0:
            k0 = int((desde - ini_ant).total_seconds() // 3600 // 3)
            k1 = int(dif // 3)
            previas = max(0, k1 - k0)
            if previas:
                inicio = inicio - dt.timedelta(hours=3 * previas)
                for k, serie in columnas.items():
                    vieja = anterior["celdas"].get(k)
                    trozo = vieja[k0:k1] if vieja else []
                    trozo = list(trozo) + [None] * (previas - len(trozo))
                    columnas[k] = trozo + serie
    return {
        "v": 1,
        "fuente": "ecmwf",
        "modelo": "IFS HRES 0,25° (oper), ECMWF Open Data",
        "parametro": "10fg (pasos 3-90: racha máx. de la hora anterior) y 10fg3 (93-144: de las 3 h anteriores)",
        "atribucion": ATRIBUCION,
        "ejecucion": ejecucion.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "generado_en": (generado or dt.datetime.now(dt.timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "inicio": inicio.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "paso_horas": 3,
        "n": len(campos) + previas,
        "horas_previas": 3 * previas,
        "escala": 10,
        "unidad": "m/s",
        "rejilla": {"paso": RESOLUCION, "margen_celdas": MARGEN},
        "celdas": columnas,
        "tierra": lista_tierra,
    }


def leer_anterior(url):
    try:
        datos = pedir(f"{url}?t={int(time.time())}", intentos=2)
        return json.loads(datos) if datos else None
    except urllib.error.HTTPError as e:
        if e.code in (400, 404):  # Supabase Storage da 400 si el objeto no existe
            print(f"Sin instantánea anterior en {url} (primera pasada)")
            return None
        print(f"::warning::sin instantánea anterior ({url}): {e}")
        return None
    except Exception as e:  # sin la anterior solo se pierden horas pasadas
        print(f"::warning::sin instantánea anterior ({url}): {e}")
        return None


def campo_sintetico(paso):
    """Para --prueba: un campo de 0,25° global con rachas de 5 a 25 m/s."""
    lat = 90 - np.arange(721) * 0.25
    lon = -180 + np.arange(1440) * 0.25
    m = 12 + 6 * np.sin(np.radians(lat))[:, None] * np.cos(np.radians(lon + paso * 5))[None, :] + paso / 36
    geo = {"lat0": 90.0, "lon0": -180.0, "dlat": -0.25, "dlon": 0.25, "nj": 721, "ni": 1440}
    return m, geo


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--puntos-es", required=True)
    ap.add_argument("--puntos-nz", required=True)
    ap.add_argument("--salida", required=True)
    ap.add_argument("--anterior-url", default="", help="base pública del bucket para leer la instantánea previa")
    ap.add_argument("--forzar", action="store_true", help="bajar aunque la ejecución ya esté en el bucket")
    ap.add_argument("--prueba", action="store_true", help="campos sintéticos, sin red")
    a = ap.parse_args()

    zonas = {}
    for zona, ruta in (("es", a.puntos_es), ("nz", a.puntos_nz)):
        with open(ruta, encoding="utf-8") as f:
            zonas[zona] = celdas_para(json.load(f))

    ahora = dt.datetime.now(dt.timezone.utc)
    if a.prueba:
        ejecucion = ejecuciones_candidatas(ahora - dt.timedelta(hours=8))[0]
        todas = sorted(set().union(*zonas.values()))
        campos = [(p, recortar(*campo_sintetico(p), todas)) for p in PASOS]
        anteriores = {}
        tierra = None
    else:
        ejecucion = ejecucion_completa(ahora)
        if not ejecucion:
            print("::error::ECMWF Open Data: ninguna ejecución completa en los últimos 2 días")
            sys.exit(1)
        anteriores = {z: leer_anterior(f"{a.anterior_url.rstrip('/')}/{RUTAS[z]}") for z in zonas} if a.anterior_url else {}
        marca = ejecucion.strftime("%Y-%m-%dT%H:%M:%SZ")
        if not a.forzar and anteriores and all((anteriores.get(z) or {}).get("ejecucion") == marca for z in zonas):
            print(f"La ejecución {marca} ya está en el bucket: nada que bajar.")
            return
        t0 = time.time()
        todas = sorted(set().union(*zonas.values()))
        # Máscara de tierra (lsm, paso 0): un campo de ~1 MB por ejecución.
        idx0 = pedir(url_paso(ejecucion, ejecucion.hour, 0, "index"))
        l0 = linea_racha(idx0.decode("utf-8"), 0, ("lsm",)) if idx0 else None
        tierra = None
        if l0:
            m0, g0, _, _ = decodificar(pedir(url_paso(ejecucion, ejecucion.hour, 0, "grib2"), rango=l0[:2]))
            tierra = recortar(m0, g0, todas)
        else:
            print("::warning::sin máscara de tierra (lsm): las celdas de tierra cuentan como de mar")
        campos, total, vistos = [], 0, {}
        for paso in PASOS:
            idx = pedir(url_paso(ejecucion, ejecucion.hour, paso, "index"))
            linea = linea_racha(idx.decode("utf-8"), paso) if idx else None
            if not linea:
                print(f"::error::ECMWF {marca}: sin racha (10fg/10fg3) en el paso {paso}")
                sys.exit(1)
            grib = pedir(url_paso(ejecucion, ejecucion.hour, paso, "grib2"), rango=linea[:2])
            total += len(grib)
            m, geo, rango, nombre = decodificar(grib)
            vistos[nombre] = vistos.get(nombre, []) + [f"{paso}:{rango}"]
            campos.append((paso, recortar(m, geo, todas)))
        print(f"ECMWF {marca}: {len(campos)} pasos, {total / 1e6:.1f} MB en {time.time() - t0:.0f} s")
        for nombre, lista in vistos.items():
            print(f"  {nombre}: {lista[0]} ... {lista[-1]} ({len(lista)} pasos)")

    for zona, celdas in zonas.items():
        inst = armar(ejecucion, campos, celdas, anteriores.get(zona), tierra=tierra)
        vacias = sum(1 for s in inst["celdas"].values() if all(v is None for v in s))
        if vacias > len(celdas) * 0.1:
            print(f"::error::{zona}: {vacias} de {len(celdas)} celdas sin ninguna racha")
            sys.exit(1)
        destino = os.path.join(a.salida, RUTAS[zona])
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        texto = json.dumps(inst, separators=(",", ":"))
        with open(destino, "w", encoding="utf-8") as f:
            f.write(texto)
        print(f"{RUTAS[zona]}: {len(celdas)} celdas ({len(inst['tierra'])} de tierra), {inst['n']} pasos de 3 h "
              f"(desde {inst['inicio']}, {inst['horas_previas']} h de la anterior), {len(texto) / 1e3:.0f} kB")


if __name__ == "__main__":
    main()
