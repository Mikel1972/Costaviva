#!/usr/bin/env python3
"""scripts/temporal/grabador/boyas.py

Grabador del temporal (2026-12-17, TEMPORAL: se borra después del 21/12).
Medidas de las boyas de Copernicus Marine In Situ (las mismas de
scripts/oleaje-camaras/boyas-copernicus.py, de donde se reutilizan BASE,
descargar() y serie()) con MÁS variables: Hmax (VZMX), periodo medio
(VTM02), viento y presión de la propia boya, corriente. Sin IA, sin cuenta.

Solo la costa atlántica y cantábrica de España y Portugal (lista PLATAFORMAS
de abajo). Escribe un JSON con las filas de las últimas --horas horas; el
paso de node (grabar.mjs) quita las que ya estaban guardadas.

Uso: python3 boyas.py --salida /tmp/boyas-grabador.json [--horas 4]
"""
import argparse
import importlib.util
import json
import os
import sys
import tempfile
from datetime import datetime, timedelta, timezone

_ruta = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "oleaje-camaras", "boyas-copernicus.py")
_spec = importlib.util.spec_from_file_location("boyas_copernicus", _ruta)
bc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(bc)

# id de Copernicus -> nombre. Variables de cada una comprobadas en
# index_latest.txt el 2026-12-17 (las exteriores 6200xxx traen viento y
# presión; Villano, Silleiro, Bares y Cádiz además Hmax).
PLATAFORMAS = {
    "PasaiaII-coast-buoy": "Pasaia II (costera)",
    "Pasaia-station": "Pasaia (estación)",
    "Donostia-buoy": "Donostia (Euskalmet, exterior)",
    "Bilbao-coast-buoy": "Bilbao II (costera)",
    "Bilbao-station": "Bilbao (estación)",
    "6200024": "Bilbao-Vizcaya (exterior)",
    "Gijon-coast-buoy": "Gijón (costera)",
    "6200025": "Cabo de Peñas (exterior)",
    "6200082": "Estaca de Bares (exterior)",
    "6201070": "Langosteira II (costera)",
    "6200083": "Villano-Sisargas (exterior)",
    "6200084": "Cabo Silleiro (exterior)",
    "Leixoes-coast-buoy": "Leixões (costera, PT)",
    "Sines-coast-buoy": "Sines (costera, PT)",
    "Faro-coast-buoy": "Faro (costera, PT)",
    "6200085": "Golfo de Cádiz (exterior)",
}

# variable de Copernicus -> campo de salida
VARIABLES = {
    "VHM0": "hs", "VZMX": "hmax", "VTPK": "tp", "VTM02": "tm02", "VMDR": "dir",
    "WSPD": "viento_ms", "WDIR": "viento_dir", "GSPD": "racha_ms", "ATMS": "presion",
    "DRYT": "t_aire", "TEMP": "t_agua", "HCSP": "corriente_ms", "HCDT": "corriente_dir",
}


def leer(fichero, horas):
    import netCDF4
    nc = netCDF4.Dataset(fichero)
    t = netCDF4.num2date(nc.variables["TIME"][:], nc.variables["TIME"].units, only_use_cftime_datetimes=False)
    n = len(t)
    series = {campo: bc.serie(nc, var, n) for var, campo in VARIABLES.items()}
    lat = round(float(nc.variables["LATITUDE"][:].mean()), 4)
    lon = round(float(nc.variables["LONGITUDE"][:].mean()), 4)
    limite = datetime.now(timezone.utc) - timedelta(hours=horas)
    filas = []
    for i in range(n):
        ti = t[i].replace(tzinfo=timezone.utc)
        if ti < limite:
            continue
        fila = {campo: s[i] for campo, s in series.items() if s[i] is not None}
        if fila:
            fila["hora"] = ti.isoformat().replace("+00:00", "Z")
            filas.append(fila)
    return lat, lon, filas


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--salida", required=True)
    ap.add_argument("--horas", type=float, default=4)
    args = ap.parse_args()
    hoy = datetime.now(timezone.utc)
    dias = [hoy.strftime("%Y%m%d")]
    if hoy.hour < args.horas + 3:
        dias.insert(0, (hoy - timedelta(days=1)).strftime("%Y%m%d"))
    salida = {}
    with tempfile.TemporaryDirectory() as tmp:
        for pid, nombre in PLATAFORMAS.items():
            res = {"nombre": nombre, "filas": []}
            for dia in dias:
                f = os.path.join(tmp, f"{pid}_{dia}.nc")
                try:
                    bc.descargar(f"{bc.BASE}/{dia}/IR_TS_MO_{pid}_{dia}.nc", f)
                    lat, lon, filas = leer(f, args.horas)
                    res.update(lat=lat, lon=lon)
                    res["filas"] += filas
                except Exception as e:  # noqa: BLE001 — una boya que falla no tumba las demás
                    print(f"  {pid} {dia}: {e}", file=sys.stderr)
            res["filas"].sort(key=lambda p: p["hora"])
            salida[pid] = res
            u = next((p for p in reversed(res["filas"]) if "hs" in p), None)
            print(f"{'✓' if u else '✗'} {nombre}: {u['hs'] if u else '-'} m (Hmax {u.get('hmax', '-') if u else '-'}) {u['hora'] if u else ''}")
    salida["_generado_en"] = hoy.isoformat().replace("+00:00", "Z")
    with open(args.salida, "w", encoding="utf-8") as f:
        json.dump(salida, f, ensure_ascii=False, separators=(",", ":"))


if __name__ == "__main__":
    main()
