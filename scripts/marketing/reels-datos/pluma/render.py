"""Vídeo del formato «pluma»: el agua turbia (SPM del satélite) día a día,
con la pluma unida a la desembocadura resaltada. Donde el satélite no ve
(nubes más de 4 días seguidos) el mar queda oscuro, sin inventar nada.

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import oscuro  # noqa: E402
import video  # noqa: E402
from pluma.analizar import compuesto, distancias, pluma  # noqa: E402

SIN_DATO = np.array((12, 18, 34), np.float32)
LUZ = (255, 214, 140)


class Pluma(oscuro.Oscuro):
    paleta = "turbidez"

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        fechas = [str(f) for f in d["fechas"]]
        assert fechas[-1] == guion["ventana"]["hasta"], "el guion y los datos no son del mismo día"
        lats, lons = d["lats"], d["lons"]
        campos, _ = compuesto(d["spm"])
        campos = campos[-self.n:]
        dist = distancias(lats, lons, *guion["boca"])
        self.rej = video.Rejilla(self.c, lats, lons)
        self.log, self.vale, self.pl = [], [], []
        for c in campos:
            ok = np.isfinite(c)
            self.log.append(self.rej.ampliar(np.where(ok, np.log10(np.clip(c, 0.3, 100)), -0.5).astype(np.float32)))
            self.vale.append(self.rej.ampliar(ok.astype(np.float32)))
            m = pluma(c, dist)
            self.pl.append(self.rej.ampliar((m if m is not None else np.zeros_like(ok)).astype(np.float32)))

    def etiqueta_escala(self, v):
        x = 10 ** v
        t = f"{x:.1f}" if x < 1 else f"{round(x):d}"
        return t.replace(".", ",") if self.g["idioma"] == "es" else t

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        lg = (1 - w) * self.log[i0] + w * self.log[i1]
        vale = np.clip(((1 - w) * self.vale[i0] + w * self.vale[i1] - 0.3) / 0.4, 0, 1)[..., None]
        rgb = vale * self.colorear(lg) + (1 - vale) * SIN_DATO
        p = (1 - w) * self.pl[i0] + w * self.pl[i1]
        borde = np.clip(p * (1 - p) * 4, 0, 1) * self.mar
        return oscuro.pantalla(rgb, oscuro.resplandor(borde * 0.8, LUZ, radio=6, nucleo=0.7, halo=0.8))


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Pluma(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
