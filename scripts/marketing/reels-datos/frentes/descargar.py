"""Temperatura del agua de los últimos 9 días para el formato «frentes».

Uso: python descargar.py --zona id --salida x.npz [--hasta AAAA-MM-DD]
"""
import argparse
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import sst_corta  # noqa: E402

DIAS = 9


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--zona", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hasta", default="")
    a = p.parse_args()
    d = sst_corta.bajar(a.zona, DIAS, a.hasta, minimo=8)
    np.savez_compressed(a.salida, **d)
    print(f"{a.zona}: {len(d['fechas'])} días {d['fechas'][0]} → {d['fechas'][-1]}, rejilla {d['sst'].shape[1:]}", flush=True)


if __name__ == "__main__":
    main()
