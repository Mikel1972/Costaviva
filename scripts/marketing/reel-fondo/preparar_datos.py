#!/usr/bin/env python3
"""Datos del reel «¿Qué hay bajo...?» (scripts/marketing/reel-fondo.mjs).

Sin IA y sin servicios de pago. Descarga la batimetría y el relieve de tierra
de la caja de una región (regiones/<id>.json), los junta en una rejilla
métrica (paso_m, por defecto 100 m) y calcula dónde van las etiquetas y a qué
profundidad están DE VERDAD (lo que se pinta sale de aquí, no de la memoria).

Fuentes (gratis, con atribución):
  mar  "emodnet": EMODnet Bathymetry DTM 2024 por WCS (emodnet__mean,
        1/960 de grado ~115 m, CC BY 4.0). Solo aguas europeas, Canarias,
        Madeira y Azores. Es la misma que usa la vista 3D de la app.
       "gebco": GEBCO_2026 (15", ~460 m, dominio público, atribución pedida)
        por OPeNDAP de CEDA, como scripts/batimetria/batimetria.mjs.
        Para Nueva Zelanda (Hauraki) y cualquier sitio fuera de Europa.
  tierra "copernicus": Copernicus DEM GLO-90 (AWS Open Data, 3", ~90 m).
        "Produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and
        © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS
        by the European Union and ESA; all rights reserved". Uso libre con
        esa atribución.
         "mar": la tierra del mismo DTM del mar (sin descarga aparte).

Uso: python3 -I preparar_datos.py <region.json> <carpeta_salida>
Deja en la carpeta: alturas.f32 (float32 little endian, filas de N a S),
datos.json (tamaño, km, estadísticas y etiquetas con su profundidad) y
cache/ con lo descargado (se reutiliza).
"""
import io
import json
import math
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
import tifffile
from scipy import ndimage

UA = {"User-Agent": "Costaviva-reel-fondo/1.0 (+https://costaviva.org)"}
WCS_EMODNET = ("https://ows.emodnet-bathymetry.eu/wcs?service=WCS&version=2.0.1&request=GetCoverage"
               "&coverageId=emodnet__mean&format=image/tiff&subset=Lat({s},{n})&subset=Long({o},{e})")
GEBCO_DAP = ("https://dap.ceda.ac.uk/thredds/dodsC/bodc/gebco/global/gebco_2026/"
             "ice_surface_elevation/netcdf/GEBCO_2026.nc")
COP = "https://copernicus-dem-90m.s3.amazonaws.com/{n}/{n}.tif"
MARGEN = 0.05  # grados de más al descargar, para remuestrear sin bordes


def baja(url, ruta):
    if os.path.exists(ruta):
        with open(ruta, "rb") as f:
            return f.read()
    for intento in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                datos = r.read()
            with open(ruta, "wb") as f:
                f.write(datos)
            return datos
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if intento == 3:
                raise
        except Exception:
            if intento == 3:
                raise
        print(f"  reintento {intento + 1}: {url[:90]}", flush=True)


class Rejilla:
    """Rejilla lon/lat regular: v[fila, col], fila 0 al norte."""

    def __init__(self, v, lon0, lat0, dlon, dlat):
        self.v, self.lon0, self.lat0, self.dlon, self.dlat = v, lon0, lat0, dlon, dlat

    def muestrea(self, lon, lat, orden=1):
        col = (lon - self.lon0) / self.dlon - 0.5
        fila = (self.lat0 - lat) / self.dlat - 0.5
        return ndimage.map_coordinates(self.v, [fila, col], order=orden, mode="nearest")


def emodnet(c, cache):
    s, n, o, e = c["sur"] - MARGEN, c["norte"] + MARGEN, c["oeste"] - MARGEN, c["este"] + MARGEN
    datos = baja(WCS_EMODNET.format(s=s, n=n, o=o, e=e), os.path.join(cache, f"emodnet_{s}_{n}_{o}_{e}.tif"))
    p = tifffile.TiffFile(io.BytesIO(datos)).pages[0]
    m = p.tags["ModelTransformationTag"].value
    a = p.asarray().astype(np.float32)
    a[(a < -12000) | (a > 9000)] = np.nan
    return Rejilla(a, m[3], m[7], m[0], -m[5])


def gebco(c, cache):
    f0, f1 = math.floor((c["sur"] - MARGEN + 90) * 240), math.ceil((c["norte"] + MARGEN + 90) * 240)
    c0, c1 = math.floor((c["oeste"] - MARGEN + 180) * 240), math.ceil((c["este"] + MARGEN + 180) * 240)
    r = f"[{f0}:1:{f1}][{c0}:1:{c1}]"
    q = urllib.parse.quote
    url = f"{GEBCO_DAP}.ascii?elevation{q(r)}"
    texto = baja(url, os.path.join(cache, f"gebco_{f0}_{f1}_{c0}_{c1}.txt")).decode()
    filas = [l for l in texto.split("\n") if l.startswith("[")]
    a = np.array([[float(x) for x in l.split(",")[1:]] for l in filas], dtype=np.float32)[::-1]  # N arriba
    # Celda k centrada en -90 + (k + 0.5)/240.
    return Rejilla(a, -180 + c0 / 240, -90 + (f1 + 1) / 240, 1 / 240, 1 / 240)


def copernicus(c, cache):
    """Mosaico de las teselas de 1x1 grados (las que no existen son mar: 0)."""
    la0, la1 = math.floor(c["sur"] - MARGEN), math.floor(c["norte"] + MARGEN)
    lo0, lo1 = math.floor(c["oeste"] - MARGEN), math.floor(c["este"] + MARGEN)
    n = 1200  # 3" en latitud; en longitud depende de la latitud (se remuestrea a 1200)
    a = np.zeros(((la1 - la0 + 1) * n, (lo1 - lo0 + 1) * n), np.float32)
    for la in range(la0, la1 + 1):
        for lo in range(lo0, lo1 + 1):
            nombre = (f"Copernicus_DSM_COG_30_{'N' if la >= 0 else 'S'}{abs(la):02d}_00_"
                      f"{'E' if lo >= 0 else 'W'}{abs(lo):03d}_00_DEM")
            datos = baja(COP.format(n=nombre), os.path.join(cache, nombre + ".tif"))
            if datos is None:
                continue
            t = tifffile.imread(io.BytesIO(datos)).astype(np.float32)
            if t.shape[1] != n:
                t = ndimage.zoom(t, (n / t.shape[0], n / t.shape[1]), order=1)
            f = (la1 - la) * n
            k = (lo - lo0) * n
            a[f:f + n, k:k + n] = t
    return Rejilla(a, lo0, la1 + 1, 1 / n, 1 / n)


def cerca_isobata(alt, X, Y, x, y, nivel):
    """Punto de la isóbata `nivel` más cercano a (x, y): celda de mar por
    debajo del nivel con una vecina por encima."""
    abajo = alt <= nivel
    borde = abajo & ~ndimage.binary_erosion(abajo, border_value=1)
    f, k = np.nonzero(borde)
    if not len(f):
        return None
    i = np.argmin((X[k] - x) ** 2 + (Y[f] - y) ** 2)
    return int(f[i]), int(k[i])


def main():
    ruta_region, salida = sys.argv[1], sys.argv[2]
    with open(ruta_region, encoding="utf-8") as fh:
        R = json.load(fh)
    cache = os.path.join(salida, "cache")
    os.makedirs(cache, exist_ok=True)
    c = R["caja"]
    paso = R.get("paso_m", 100) / 1000
    latc, lonc = (c["sur"] + c["norte"]) / 2, (c["oeste"] + c["este"]) / 2
    kx, ky = 111.32 * math.cos(math.radians(latc)), 110.57  # km por grado
    ancho, alto = (c["este"] - c["oeste"]) * kx, (c["norte"] - c["sur"]) * ky
    nx, ny = int(round(ancho / paso)), int(round(alto / paso))
    X = (np.arange(nx) + 0.5) * paso - ancho / 2          # km, oeste -> este
    Y = alto / 2 - (np.arange(ny) + 0.5) * paso           # km, norte -> sur
    LON, LAT = np.meshgrid(lonc + X / kx, latc + Y / ky)

    print(f"Rejilla {nx}x{ny} ({ancho:.0f} x {alto:.0f} km, {paso * 1000:.0f} m)", flush=True)
    mar = (emodnet if R.get("mar", "emodnet") == "emodnet" else gebco)(c, cache)
    h = mar.muestrea(LON.ravel(), LAT.ravel()).reshape(ny, nx)
    if R.get("tierra", "copernicus") == "copernicus":
        t = copernicus(c, cache).muestrea(LON.ravel(), LAT.ravel()).reshape(ny, nx)
        tierra = t > 0.5
        # La costa manda Copernicus (90 m): tierra suya con su altura; donde
        # dice mar y el DTM marino da tierra, mar muy somero.
        h = np.where(tierra, np.maximum(t, 0.5), np.minimum(h, -0.5))
    h = np.nan_to_num(h, nan=0.0).astype(np.float32)
    # Lagos, ríos y marismas por debajo de 0 que no tocan el mar abierto no
    # son mar: se quedan en tierra a 1 m (si no, se pintarían como fondo).
    etiq, n = ndimage.label(h < 0)
    if n > 1:
        tam = ndimage.sum(np.ones_like(h), etiq, index=np.arange(1, n + 1))
        mar_abierto = np.argmax(tam) + 1
        h[(etiq > 0) & (etiq != mar_abierto)] = 1.0

    etiquetas = []
    for et in R.get("etiquetas", []):
        x, y = (et["lon"] - lonc) * kx, (et["lat"] - latc) * ky
        f = int(np.clip(round((alto / 2 - y) / paso - 0.5), 0, ny - 1))
        k = int(np.clip(round((x + ancho / 2) / paso - 0.5), 0, nx - 1))
        if "isobata" in et:
            fk = cerca_isobata(h, X, Y, x, y, et["isobata"])
            if fk:
                f, k = fk
        elif "minimo_radio_km" in et:  # lo más hondo cerca (fondo de un cañón)
            r = int(et["minimo_radio_km"] / paso)
            f0, k0 = max(f - r, 0), max(k - r, 0)
            sub = h[f0:f + r + 1, k0:k + r + 1]
            df, dk = np.unravel_index(np.argmin(sub), sub.shape)
            f, k = f0 + df, k0 + dk
        z = float(h[f, k])
        etiquetas.append({**et, "x": float(X[k]), "y": float(Y[f]), "alt_m": round(z, 1),
                          "lon_real": round(float(LON[f, k]), 4), "lat_real": round(float(LAT[f, k]), 4)})
        print(f"  {et['texto']!r:55} {z:8.0f} m  ({LON[f, k]:.3f}, {LAT[f, k]:.3f})", flush=True)

    h.tofile(os.path.join(salida, "alturas.f32"))
    mar_h = h[h < 0]
    datos = {"nx": nx, "ny": ny, "paso_km": paso, "ancho_km": ancho, "alto_km": alto,
             "min_m": float(h.min()), "max_m": float(h.max()),
             "p99_hondo_m": float(np.percentile(mar_h, 0.5)) if mar_h.size else 0.0,
             "etiquetas": etiquetas}
    with open(os.path.join(salida, "datos.json"), "w", encoding="utf-8") as fh:
        json.dump(datos, fh, ensure_ascii=False, indent=1)
    print(f"Alturas de {h.min():.0f} a {h.max():.0f} m", flush=True)


if __name__ == "__main__":
    main()
