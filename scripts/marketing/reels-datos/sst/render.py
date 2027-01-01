"""Vídeo del formato «temperatura del agua»: la temperatura diaria animada.

Montaje común en video.py (pregunta → cifra del día → respuesta → cierre).
Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import video  # noqa: E402


class Temperatura(video.Video):
    paleta = "sst"

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        fechas = [str(f) for f in d["fechas"]]
        assert fechas[-1] == guion["ventana"]["hasta"], "el guion y los datos no son del mismo día"
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        self.campos = np.stack([video.rellenar_tierra(s) for s in d["sst"][-self.n:]]).astype(np.float32)

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        return self.colorear(self.rej.ampliar((1 - w) * self.campos[i0] + w * self.campos[i1]))


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Temperatura(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
