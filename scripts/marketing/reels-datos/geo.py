"""Utilidades puras de los formatos nuevos (2026-12-13), solo con numpy
(test/reels_datos_test.py): configuración por zona (formatos-zonas.json),
distancias, lugar rotulado más cercano y manchas unidas.
"""
import json
import math
import os

import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))


def config(formato, zid=None):
    with open(os.path.join(AQUI, "formatos-zonas.json"), encoding="utf-8") as f:
        c = json.load(f).get(formato, {})
    return c if zid is None else c.get(zid)


def km(lon1, lat1, lon2, lat2):
    x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
    return 6371 * math.hypot(x, math.radians(lat2 - lat1))


def cercano(lugares, lon, lat):
    """(nombre, km) del lugar rotulado más cercano."""
    mejor = min(lugares, key=lambda l: km(lon, lat, l[1], l[2]))
    return mejor[0], round(km(lon, lat, mejor[1], mejor[2]), 1)


def componentes(mascara):
    """Etiqueta las manchas unidas (8 vecinos). Devuelve (etiquetas, tamaños);
    0 = fuera; la mancha k tiene tamaños[k] celdas."""
    m = np.asarray(mascara, bool)
    et = np.zeros(m.shape, np.int32)
    tam = [0]
    h, w = m.shape
    k = 0
    for y0, x0 in zip(*np.nonzero(m)):
        if et[y0, x0]:
            continue
        k += 1
        pila = [(y0, x0)]
        et[y0, x0] = k
        n = 0
        while pila:
            y, x = pila.pop()
            n += 1
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    yy, xx = y + dy, x + dx
                    if 0 <= yy < h and 0 <= xx < w and m[yy, xx] and not et[yy, xx]:
                        et[yy, xx] = k
                        pila.append((yy, xx))
        tam.append(n)
    return et, np.array(tam)
