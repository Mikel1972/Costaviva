"""Faros y luces de costa de una zona (OpenStreetMap/OpenSeaMap) y relieve
para el formato «faros».

- Luces: etiquetas seamark:light:* de OSM (© OpenStreetMap contributors,
  ODbL). Se guarda una copia por zona en faros/osm/<zona>.json (la base de
  datos derivada se publica también bajo ODbL, como pide la licencia); si ya
  está, no se pregunta a Overpass (el vídeo es de una vez por zona). Overpass
  con espejos; si no responde ninguno (pasa a menudo), la API de OSM
  (/api/0.6/map) por teselas de 0,2° solo donde hay costa, una a una y con
  pausa (unas 10-20 peticiones, una vez por zona).
- Relieve: GEBCO 2026 (dominio público con cita) por OPeNDAP de CEDA, la
  misma lectura que preparar_mascaras.py.

Uso: python descargar.py --zona id --salida x.npz [--refrescar]
"""
import argparse
import json
import os
import sys
import time
import urllib.parse
import urllib.error
import urllib.request

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, ".."))
import comun  # noqa: E402
from preparar_mascaras import gebco  # noqa: E402

ESPEJOS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter",
           "https://maps.mail.ru/osm/tools/overpass/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
USER_AGENT = "Costaviva/1.0 (+https://costaviva.org; reels de datos)"
CLAVES = ("character", "group", "period", "colour", "sequence", "range", "height")


def consulta(caja):
    lon0, lat0, lon1, lat1 = caja
    bb = f"({lat0:.3f},{lon0:.3f},{lat1:.3f},{lon1:.3f})"
    return (f'[out:json][timeout:120];(nwr["seamark:light:character"]{bb};nwr["seamark:light:1:character"]{bb};);out center tags;')


def overpass(caja):
    datos = urllib.parse.urlencode({"data": consulta(caja)}).encode()
    for url in ESPEJOS:
        for intento in range(2):
            try:
                req = urllib.request.Request(url, data=datos, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(req, timeout=180) as r:
                    texto = r.read().decode()
                if texto.lstrip().startswith("{"):
                    return json.loads(texto)
                print(f"{url}: respuesta no JSON ({texto[:80]!r})", file=sys.stderr)
            except Exception as e:  # noqa: BLE001
                print(f"{url}: {e}", file=sys.stderr)
            time.sleep(5)
    raise SystemExit("Overpass no responde en ningún espejo")



def osm_api(caja):
    """Como overpass(), pero con la API de OSM por teselas de costa."""
    lon0, lat0, lon1, lat1 = caja
    paso = 0.2
    elementos, vistos, nodos = [], set(), {}
    lons = np.arange(lon0, lon1, paso)
    lats = np.arange(lat0, lat1, paso)
    for la in lats:
        for lo in lons:
            b = (lo, la, min(lo + paso, lon1), min(la + paso, lat1))
            if not hay_costa(caja, b):
                continue
            els = pedir_tesela(b)
            for e in els:
                if e["type"] == "node":
                    nodos[e["id"]] = (e.get("lon"), e.get("lat"))
            for e in els:
                t = e.get("tags", {})
                if ("seamark:light:character" in t or "seamark:light:1:character" in t) and (e["type"], e["id"]) not in vistos:
                    vistos.add((e["type"], e["id"]))
                    if e["type"] == "way":
                        pts = [nodos[n] for n in e.get("nodes", []) if n in nodos]
                        if pts:
                            e = {**e, "center": {"lon": sum(p[0] for p in pts) / len(pts), "lat": sum(p[1] for p in pts) / len(pts)}}
                    if e["type"] != "relation":
                        elementos.append(e)
    return {"elements": elementos, "osm3s": {"timestamp_osm_base": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}}


def pedir_tesela(b):
    """Elementos de la tesela; si la API dice que es demasiado (400), en cuatro."""
    url = "https://api.openstreetmap.org/api/0.6/map.json?bbox=" + ",".join(f"{x:.4f}" for x in b)
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=180) as r:
            d = json.loads(r.read().decode())
        time.sleep(1.5)
        return d["elements"]
    except urllib.error.HTTPError as e:
        if e.code != 400 or b[2] - b[0] < 0.02:
            raise
    mx, my = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
    out = []
    for q in ((b[0], b[1], mx, my), (mx, b[1], b[2], my), (b[0], my, mx, b[3]), (mx, my, b[2], b[3])):
        out += pedir_tesela(q)
    return out


def hay_costa(caja, b):
    """¿La tesela b tiene a la vez tierra y mar en la máscara de la zona?"""
    if not hasattr(hay_costa, "m"):
        hay_costa.m = {}
    m = hay_costa.m.get(caja)
    if m is None:
        return True
    x0, y0 = comun.a_pixel(caja, b[0], b[3])
    x1, y1 = comun.a_pixel(caja, b[2], b[1])
    sub = m[int(max(0, y0 - comun.MAP_Y0)):int(max(0, y1 - comun.MAP_Y0)) + 1, int(max(0, x0)):int(x1) + 1]
    return sub.size > 0 and sub.min() < 128 and sub.max() > 128


def luz(e):
    t = e.get("tags", {})
    pref = "seamark:light:" if "seamark:light:character" in t else "seamark:light:1:"
    lon = e.get("lon", e.get("center", {}).get("lon"))
    lat = e.get("lat", e.get("center", {}).get("lat"))
    if lon is None:
        return None
    out = {"id": f"{e['type']}/{e['id']}", "lon": round(lon, 5), "lat": round(lat, 5),
           "tipo": t.get("seamark:type", ""), "nombre": t.get("seamark:name") or t.get("name") or ""}
    for k in CLAVES:
        if pref + k in t:
            out[k] = t[pref + k]
    out["sectores"] = sum(1 for k in t if k.startswith("seamark:light:") and k.endswith(":character"))
    return out


def luces(zid, caja, refrescar=False):
    ruta = os.path.join(AQUI, "osm", f"{zid}.json")
    if os.path.exists(ruta) and not refrescar:
        with open(ruta, encoding="utf-8") as f:
            return json.load(f)
    try:
        d = overpass(caja)
    except SystemExit as e:
        print(f"{e}; pruebo la API de OSM por teselas", file=sys.stderr)
        from PIL import Image
        hay_costa.m = {caja: np.asarray(Image.open(os.path.join(comun.AQUI, "mascaras", f"{zid}.png")))}
        d = osm_api(caja)
    ls = sorted(filter(None, (luz(e) for e in d["elements"])), key=lambda x: x["id"])
    out = {"fuente": "© OpenStreetMap contributors, ODbL 1.0 (openstreetmap.org/copyright)",
           "consulta": consulta(caja), "fecha_osm": d.get("osm3s", {}).get("timestamp_osm_base", ""), "luces": ls}
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hasta", default="")
    p.add_argument("--refrescar", action="store_true")
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    c = comun.caja(z)
    osm = luces(a.zona, c, a.refrescar)
    e, lats, lons = gebco(*c)
    np.savez_compressed(a.salida, elev=e[::-1].astype(np.float32), lats=lats[::-1], lons=lons,
                        luces=json.dumps(osm, ensure_ascii=False))
    print(f"{a.zona}: {len(osm['luces'])} luces (OSM {osm['fecha_osm']}), relieve {e.shape}", flush=True)


if __name__ == "__main__":
    main()
