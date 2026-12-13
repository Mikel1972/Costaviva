"""Vídeo del formato «bonito»: el mar oscuro y, brillando, la franja de agua
a 16-18 °C (la que suele buscar el bonito) avanzando día a día.

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import oscuro  # noqa: E402
import video  # noqa: E402

LUZ = (120, 235, 215)


class Bonito(oscuro.Oscuro):
    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        fechas = [str(f) for f in d["fechas"]]
        assert fechas[-1] == guion["ventana"]["hasta"], "el guion y los datos no son del mismo día"
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        self.campos = np.stack([video.rellenar_tierra(s) for s in d["sst"][-self.n:]]).astype(np.float32)
        self.lo, self.hi = guion["rango"]

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        t = self.rej.ampliar((1 - w) * self.campos[i0] + w * self.campos[i1])
        base = self.colorear(t) * 0.6
        # Dentro del rango brilla entera; fuera se apaga en medio grado.
        dentro = np.clip(1 - np.maximum(self.lo - t, t - self.hi) / 0.5, 0, 1) * self.mar
        return oscuro.pantalla(base, oscuro.resplandor(dentro * 0.5, LUZ, radio=10, nucleo=0.7, halo=0.5))


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Bonito(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
