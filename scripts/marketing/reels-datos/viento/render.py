"""Vídeo del formato «viento»: miles de partículas llevadas por el viento
previsto (ECMWF) del viernes al domingo, sobre fondo oscuro; color = nudos.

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

NUDOS = 1.943844


class Viento(oscuro.Oscuro):
    paleta = "viento"
    con_estado = True

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        assert [str(h) for h in d["horas"]] == guion["horas"], "el guion y los datos no casan"
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        self.U = d["u"].astype(np.float32)
        self.V = d["v"].astype(np.float32)
        # Que lo más fuerte de la escala avance ~7 px por fotograma.
        self.K = 7.0 / max(3.0, guion["escala"][1] / NUDOS)
        # Partículas sobre el mar (en tierra las tapa el mapa).
        self.p = video.Particulas(self.mar, 5200, vida=(35, 80), decaimiento=0.92)

    def reiniciar(self):
        self.p.reiniciar()

    def antes(self):
        for _ in range(30):
            self.capa(0.0)

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        u = self.rej.ampliar((1 - w) * self.U[i0] + w * self.U[i1])
        v = self.rej.ampliar((1 - w) * self.V[i0] + w * self.V[i1])
        kn = np.hypot(u, v) * NUDOS
        estela = self.p.paso(u * self.K, -v * self.K, lambda s: self.colorear(s / self.K * NUDOS) + 30)
        base = np.array((8, 14, 32), np.float32) + self.colorear(kn) * 0.18
        return oscuro.pantalla(base, estela)


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Viento(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
