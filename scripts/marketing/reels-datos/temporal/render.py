"""Vídeo del formato «temporal»: la ola prevista, hora a hora, con estelas.

Color = altura significativa; líneas blancas = hacia dónde avanzan las olas
(como el reel del temporal del 2026-12-12). Montaje común en video.py.
Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import video  # noqa: E402


class Temporal(video.Video):
    musica_animo = "temporal"  # ACE-Step: más empuje, igual de melódica y en mayor
    paleta = "olas"
    con_estado = True

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        horas = [str(h) for h in d["horas"]]
        i0 = horas.index(guion["ventana"]["desde"])
        sl = slice(i0, i0 + self.n)
        assert horas[sl][-1] == guion["ventana"]["hasta"], "el guion y los datos no casan"
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        olas = d["olas"][sl]
        hacia = np.radians(d["dir"][sl] + 180.0)
        self.H = np.stack([video.rellenar_tierra(x) for x in olas])
        self.U = np.stack([video.rellenar_tierra(x) for x in np.sin(hacia)])
        self.V = np.stack([video.rellenar_tierra(x) for x in np.cos(hacia)])
        modelo_mar = np.isfinite(olas[0])
        fm = self.rej.ampliar(video.rellenar_tierra(np.where(modelo_mar, 1.0, 0.0).astype(np.float32)))
        self.p = video.Particulas(self.mar & (fm > 0.5), 3200, vida=(35, 80), decaimiento=0.88)

    def reiniciar(self):
        self.p.reiniciar()

    def antes(self):
        for _ in range(25):
            self.capa(0.0)  # estelas ya visibles en el primer fotograma

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        h = self.rej.ampliar((1 - w) * self.H[i0] + w * self.H[i1])
        u = self.rej.ampliar((1 - w) * self.U[i0] + w * self.U[i1])
        v = self.rej.ampliar((1 - w) * self.V[i0] + w * self.V[i1])
        nrm = np.hypot(u, v) + 1e-6
        rap = 0.8 + 0.42 * h
        estela = self.p.paso(u / nrm * rap, -v / nrm * rap,
                             lambda s: np.clip(140 + 22 * s, 140, 255)[:, None] * np.array([[0.93, 0.97, 1.0]]))
        base = self.colorear(h) * 0.82
        return 255 - (255 - base) * (255 - estela * 0.85) / 255


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    if g.get("modo") == "lubina":
        # «El miércoles es día de lubina» (2026-12-20): ola bajando, turbidez medida y pueblos que se encienden.
        from temporal.lubina import TemporalLubina
        TemporalLubina(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)
        return
    if g.get("modo") == "fondo":
        # «La ola de la previsión no es la que rompe en tu orilla» (2026-12-20): vídeo propio + mar de fondo.
        from temporal.fondo import TemporalFondo
        TemporalFondo(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)
        return
    if g.get("modo") == "costa":
        # Temporal de costa (2026-12-17): toda la costa norte, boyas, hora peligrosa y acercamiento al golfo.
        from temporal.costa import TemporalCosta
        TemporalCosta(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)
        return
    Temporal(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
