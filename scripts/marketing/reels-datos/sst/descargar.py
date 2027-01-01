"""Temperatura del agua diaria (L4 observada, sin huecos) de una zona.

Sin IA y gratis: Copernicus Marine (producto de zonas.json: ATL 0,02°, MED
0,0083° u OSTIA global 0,05° para NZ). Guarda un .npz compacto con:
  sst      (días, lat, lon) en °C (float32, NaN en tierra), N arriba
  lats, lons, fechas ('AAAA-MM-DD')
  hace_un_ano  media de los 7 días centrados en la misma fecha del año
               anterior (para la anomalía), y sus fechas
Crédito: «Generated using E.U. Copernicus Marine Service Information» + DOI.

Credenciales: COPERNICUSMARINE_SERVICE_USERNAME / _PASSWORD en el entorno.

Uso: python descargar.py --zona galicia-rias-baixas --dias 85 --salida x.npz
"""
import argparse
import datetime as dt
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402

MARGEN = 0.12


def abrir(dataset, c, desde, hasta):
    import copernicusmarine
    lon0, lat0, lon1, lat1 = c
    ds = copernicusmarine.open_dataset(
        dataset_id=dataset, variables=["analysed_sst"],
        minimum_longitude=lon0 - MARGEN, maximum_longitude=lon1 + MARGEN,
        minimum_latitude=lat0 - MARGEN, maximum_latitude=lat1 + MARGEN,
        start_datetime=f"{desde}T00:00:00", end_datetime=f"{hasta}T23:59:59",
    )
    s = ds["analysed_sst"].load()
    if "depth" in s.dims:
        s = s.isel(depth=0)
    v = s.values.astype(np.float32)
    if np.nanmedian(v) > 200:  # Kelvin
        v = v - 273.15
    v[~np.isfinite(v)] = np.nan
    lats = s["latitude"].values
    lons = s["longitude"].values
    if lats[0] < lats[-1]:  # norte arriba
        v = v[:, ::-1]
        lats = lats[::-1]
    fechas = [str(t)[:10] for t in s["time"].values]
    return v, lats, lons, fechas


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--dias", type=int, default=85)
    p.add_argument("--hasta", default="", help="AAAA-MM-DD (vacío = el último día publicado)")
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, prod = comun.zona(a.zona)
    c = comun.caja(z)
    hasta = dt.date.fromisoformat(a.hasta) if a.hasta else dt.date.today()
    desde = hasta - dt.timedelta(days=a.dias + 4)
    v, lats, lons, fechas = abrir(prod["dataset"], c, desde.isoformat(), hasta.isoformat())
    # Solo días completos (el último puede faltar o venir vacío).
    ok = [i for i in range(len(fechas)) if np.isfinite(v[i]).mean() > 0.05]
    v = v[ok][-(a.dias):]
    fechas = [fechas[i] for i in ok][-(a.dias):]
    if len(fechas) < 30:
        sys.exit(f"pocos días con datos ({len(fechas)})")
    fin = dt.date.fromisoformat(fechas[-1])
    hace = fin.replace(year=fin.year - 1) if not (fin.month == 2 and fin.day == 29) else fin - dt.timedelta(days=366)
    try:
        va, _, _, fa = abrir(prod["dataset"], c, (hace - dt.timedelta(days=3)).isoformat(), (hace + dt.timedelta(days=3)).isoformat())
        hace_un_ano = np.nanmean(va, axis=0) if len(fa) >= 5 else np.full(v.shape[1:], np.nan, np.float32)
        if va.shape[1:] != v.shape[1:]:
            hace_un_ano = np.full(v.shape[1:], np.nan, np.float32)
    except Exception as e:  # sin el año anterior no hay anomalía, pero el reel sigue
        print(f"sin datos del año anterior: {e}", file=sys.stderr)
        hace_un_ano, fa = np.full(v.shape[1:], np.nan, np.float32), []
    np.savez_compressed(a.salida, sst=v.astype(np.float32), lats=lats, lons=lons,
                        fechas=np.array(fechas), hace_un_ano=hace_un_ano.astype(np.float32),
                        fechas_hace_un_ano=np.array(fa), dataset=prod["dataset"], doi=prod["doi"])
    print(f"{a.zona}: {len(fechas)} días {fechas[0]} → {fechas[-1]}, rejilla {v.shape[1]}x{v.shape[2]}, "
          f"año anterior {len(fa)} días", flush=True)


if __name__ == "__main__":
    main()
