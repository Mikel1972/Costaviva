"""Vídeo del formato «afloramiento»: la temperatura del agua día a día con el
viento encima (flechas) y, al final, fundido a la clorofila (el plancton
que «se enciende» después).

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import oscuro  # noqa: E402
import video  # noqa: E402

PASO_FLECHA = 150  # px entre flechas


class Afloramiento(oscuro.Oscuro):
    paleta = "sst"

    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        fechas = [str(f) for f in d["fechas"]]
        assert fechas[-1] == guion["ventana"]["hasta"], "el guion y los datos no son del mismo día"
        self.fechas = fechas[-self.n:]
        self.rej = video.Rejilla(self.c, d["lats"], d["lons"])
        self.campos = np.stack([video.rellenar_tierra(s) for s in d["sst"][-self.n:]]).astype(np.float32)
        # Clorofila: para cada día, la última imagen de ese día o anterior.
        cf = [str(f) for f in d["c_fechas"]]
        self.rej_c = video.Rejilla(self.c, d["c_lats"], d["c_lons"])
        self.chl = []
        for f in self.fechas:
            ks = [k for k, x in enumerate(cf) if x <= f]
            k = ks[-1] if ks else 0
            self.chl.append(np.log10(np.clip(video.rellenar_tierra(d["chl"][k]), 0.05, 30)).astype(np.float32))
        self.lut_chl = comun.tabla_colores(paleta="clorofila")
        self.cmin, self.cmax = guion["escala_chl"]
        self.desde_chl = guion["pasoClorofila"]
        # Viento de cada día en las posiciones de las flechas.
        vf = [str(f) for f in d["v_fechas"]]
        self.rej_v = video.Rejilla(self.c, d["v_lats"], d["v_lons"])
        self.U, self.V = [], []
        for f in self.fechas:
            k = vf.index(f) if f in vf else len(vf) - 1
            self.U.append(self.rej_v.ampliar(video.rellenar_tierra(d["u"][k])))
            self.V.append(self.rej_v.ampliar(video.rellenar_tierra(d["v"][k])))

    def color_chl(self, campo):
        lut = self.lut_chl
        idx = np.clip(((campo - self.cmin) / (self.cmax - self.cmin) * (len(lut) - 1)).astype(np.int32), 0, len(lut) - 1)
        return lut[idx]

    def flechas(self, i, alfa):
        im = Image.new("RGB", (comun.W, comun.MAP_H))
        d = ImageDraw.Draw(im)
        for y in range(PASO_FLECHA // 2 + 120, 1000, PASO_FLECHA):
            for x in range(PASO_FLECHA // 2, comun.W, PASO_FLECHA):
                u, v = float(self.U[i][y, x]), float(self.V[i][y, x])
                r = math.hypot(u, v)
                if r < 2:
                    continue
                largo = min(110, 9 * r)
                punta = min(26, 0.35 * largo)
                dx, dy = u / r * largo, -v / r * largo
                x0, y0, x1, y1 = x - dx / 2, y - dy / 2, x + dx / 2, y + dy / 2
                col = tuple(int(c * alfa) for c in comun.CREMA)
                d.line([x0, y0, x1, y1], fill=col, width=6)
                ang = math.atan2(dy, dx)
                for s in (-1, 1):
                    d.line([x1, y1, x1 - punta * math.cos(ang + s * 0.5), y1 - punta * math.sin(ang + s * 0.5)], fill=col, width=6)
        return np.asarray(im, np.float32)

    def capa(self, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        t = self.rej.ampliar((1 - w) * self.campos[i0] + w * self.campos[i1])
        rgb = self.colorear(t) * 0.8
        # Fundido a la clorofila desde el paso `desde_chl` (en 2 pasos).
        mezcla = float(np.clip((fi - self.desde_chl) / 2.0, 0, 1))
        if mezcla > 0:
            c = self.rej_c.ampliar((1 - w) * self.chl[i0] + w * self.chl[i1])
            rgb = (1 - mezcla) * rgb + mezcla * self.color_chl(c)
        i = int(round(fi))
        alfa = 0.95 * (1 - mezcla * 0.6)
        return oscuro.pantalla(rgb, self.flechas(i, alfa) * self.mar[..., None])


    def fotograma(self, t):
        im = super().fotograma(t)
        if t >= video.T_RESPUESTA:
            return im
        fi = min(t / video.T_ANIM, 1.0) * (self.n - 1)
        mezcla = float(np.clip((fi - self.desde_chl) / 2.0, 0, 1))
        if mezcla <= 0.5:
            return im
        # Con la clorofila en pantalla, la leyenda pasa a ser la suya.
        im = im.copy()
        d = ImageDraw.Draw(im)
        from PIL import ImageFont
        d.rounded_rectangle([60, 1436, comun.W - 60, 1532], radius=22, fill=comun.NAVY)
        x0, x1, yb, hb = 190, 890, 1494, 24
        barra = self.lut_chl[np.clip(np.linspace(0, len(self.lut_chl) - 1, x1 - x0).astype(int), 0, len(self.lut_chl) - 1)]
        im.paste(Image.fromarray(np.repeat(barra[None], hb, 0).astype(np.uint8)), (x0, yb))
        ft = ImageFont.truetype(self.L["negrita"], 30)
        es = self.g["idioma"] == "es"
        d.text((comun.W / 2, yb - 10), "Clorofila (plancton), mg/m³" if es else "Chlorophyll (plankton), mg/m³", font=ft, fill=comun.CREMA, anchor="md")
        fmt = lambda v: (f"{v:g}".replace(".", ",") if es else f"{v:g}")  # noqa: E731
        d.text((x0 - 12, yb + hb / 2), fmt(round(10 ** self.cmin, 1)), font=ft, fill=comun.CREMA, anchor="rm")
        d.text((x1 + 12, yb + hb / 2), fmt(round(10 ** self.cmax, 1)), font=ft, fill=comun.CREMA, anchor="lm")
        return im


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Afloramiento(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
