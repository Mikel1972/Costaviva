"""Vídeo del formato «corrientes»: el agua moviéndose hora a hora (estilo mapped.earth).

Miles de partículas arrastradas por la corriente prevista (con marea); su
color y el del fondo, la rapidez en nudos. Montaje común en video.py.
Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import video  # noqa: E402

NUDOS = 1.943844


class Corrientes(video.Video):
    paleta = "corrientes"
    con_estado = True
    fondo_tierra = (28, 36, 58)

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        horas = [str(h) for h in d["horas"]]
        assert horas == guion["horas"], "el guion y los datos no casan"
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        self.U = np.stack([video.rellenar_tierra(x) for x in d["u"]])
        self.V = np.stack([video.rellenar_tierra(x) for x in d["v"]])
        modelo_mar = np.isfinite(d["u"][0])
        fm = self.rej.ampliar(video.rellenar_tierra(np.where(modelo_mar, 1.0, 0.0).astype(np.float32)))
        self.mar_modelo = np.clip((fm - 0.45) / 0.1, 0, 1)[..., None]
        # Píxeles por fotograma por m/s: que lo más rápido avance ~6 px por fotograma.
        self.K = 6.0 / max(0.3, guion["escala"][1] / NUDOS)
        self.p = video.Particulas(self.mar & (fm > 0.5), 4200, vida=(40, 90), decaimiento=0.93)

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
        nudos = np.hypot(u, v) * NUDOS
        estela = self.p.paso(u * self.K, -v * self.K, lambda s: self.colorear(s / self.K * NUDOS) + 40)
        base = np.array(comun.NAVY, np.float32) * 0.7 + self.colorear(nudos) * 0.22 * self.mar_modelo
        return 255 - (255 - base) * (255 - estela) / 255


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Corrientes(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
