"""Corriente en superficie (con marea) de un día, para el formato «corrientes».

Copernicus Marine: IBI (0,027°, medias horarias) en España, global
merged-uv (1/12°, horaria, con marea) en NZ. Previsión del día de
publicación, de 00 a 24 h en la hora local de la zona.

Uso: python descargar.py --zona id --fecha AAAA-MM-DD --salida x.npz
"""
import argparse
import datetime as dt
import os
import sys
from zoneinfo import ZoneInfo

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import descarga  # noqa: E402


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--fecha", required=True)
    p.add_argument("--salida", required=True)
    a = p.parse_args()
    z, _ = comun.zona(a.zona)
    prod = comun.zonas()["productos"]["corr-glo" if z["mercado"] == "nz" else "corr-ibi"]
    tz = ZoneInfo(comun.zona_horaria(z))
    ini = dt.datetime.fromisoformat(a.fecha).replace(tzinfo=tz).astimezone(dt.timezone.utc)
    fin = ini + dt.timedelta(hours=24)
    d = descarga.abrir(prod, comun.caja(z), ini.strftime("%Y-%m-%dT%H:%M:%S"), fin.strftime("%Y-%m-%dT%H:%M:%S"))
    u, v = d[prod["variables"][0]], d[prod["variables"][1]]
    if len(d["horas"]) < 20:
        sys.exit(f"{a.zona}: faltan horas de previsión para el {a.fecha} ({len(d['horas'])})")
    np.savez_compressed(a.salida, u=u, v=v, lats=d["lats"], lons=d["lons"], horas=d["horas"],
                        dataset=prod["dataset"], doi=prod["doi"], modelo=prod["modelo"], tz=comun.zona_horaria(z))
    print(f"{a.zona}: {len(d['horas'])} horas {d['horas'][0]} → {d['horas'][-1]}, máx {np.nanmax(np.hypot(u, v)):.2f} m/s", flush=True)


if __name__ == "__main__":
    main()
