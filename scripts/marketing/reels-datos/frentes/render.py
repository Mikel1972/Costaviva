"""Vídeo del formato «frentes»: el mar de cada día apagado y, encima, las
líneas de frente térmico brillando (día a día, la última semana).

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import oscuro  # noqa: E402
import video  # noqa: E402
from frentes.analizar import frentes  # noqa: E402

LUZ = (255, 196, 70)


class Frentes(oscuro.Oscuro):
    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        fechas = [str(f) for f in d["fechas"]]
        assert fechas[-1] == guion["ventana"]["hasta"], "el guion y los datos no son del mismo día"
        lats, lons = d["lats"], d["lons"]
        self.rej = video.Rejilla(self.c, lats, lons)
        sst = d["sst"][-self.n:]
        self.campos = np.stack([video.rellenar_tierra(s) for s in sst]).astype(np.float32)
        self.lineas = []
        for s in sst:
            f, *_ = frentes(s, lats, lons, guion["umbral"])
            # Ampliada con vecino más cercano y suavizada: líneas finas que brillan.
            self.lineas.append(self.rej.ampliar(f.astype(np.float32)))

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        campo = self.rej.ampliar((1 - w) * self.campos[i0] + w * self.campos[i1])
        base = self.colorear(campo) * 0.55
        linea = (1 - w) * self.lineas[i0] + w * self.lineas[i1]
        nitida = np.clip((linea - 0.25) / 0.35, 0, 1) * self.mar
        return oscuro.pantalla(base, oscuro.resplandor(nitida, LUZ, radio=9, nucleo=0.9, halo=1.4))


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Frentes(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
