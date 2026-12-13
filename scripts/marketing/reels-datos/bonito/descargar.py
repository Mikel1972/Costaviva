"""Temperatura del agua de las últimas 6 semanas en el golfo de Bizkaia para
el formato «bonito» (agua a la temperatura que suele buscar el bonito).

Uso: python descargar.py --zona golfo-bizkaia --salida x.npz [--hasta AAAA-MM-DD]
(--hasta: ensayos fuera de temporada con un verano pasado).
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import sst_corta  # noqa: E402

DIAS = 43


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hasta", default="")
    a = p.parse_args()
    d = sst_corta.bajar(a.zona, DIAS, a.hasta, minimo=30)
    # 0,02° en 5,5° de alto es mucho para un mapa de 1080 px: se queda 1 de cada 2.
    d["sst"], d["lats"], d["lons"] = d["sst"][:, ::2, ::2], d["lats"][::2], d["lons"][::2]
    np.savez_compressed(a.salida, **d)
    print(f"{a.zona}: {len(d['fechas'])} días {d['fechas'][0]} → {d['fechas'][-1]}, rejilla {d['sst'].shape[1:]}", flush=True)


if __name__ == "__main__":
    main()
