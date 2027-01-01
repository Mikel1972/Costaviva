"""Vídeo del formato «faros»: noche sobre el relieve, cada luz de costa
destellando a su ritmo real (en segundos reales: el vídeo va a tiempo real)
y la luna de esa noche con su fase y su reflejo en el mar.

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import math
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw, ImageFont

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import oscuro  # noqa: E402
import video  # noqa: E402

MAR = np.array((6, 10, 24), np.float32)
TIERRA = np.array((14, 17, 28), np.float32)
CANDIDATOS_LUNA = [(150, 230), (930, 230), (540, 230), (150, 520), (930, 520)]  # en el mapa
LUNA_R = 44
FUNDIDO = 0.08  # s de subida y bajada de cada destello


def sombreado(elev, lats, lons):
    """Relieve sombreado (luz del noroeste), 0..1, solo para tierra."""
    dy = abs(float(lats[1] - lats[0])) * 111320
    dx = abs(float(lons[1] - lons[0])) * 111320 * math.cos(math.radians(float(np.mean(lats))))
    e = np.where(elev > 0, elev, 0).astype(np.float32)
    gy, gx = np.gradient(e, dy, dx)
    gy = -gy  # filas hacia el sur
    pend = np.arctan(np.hypot(gx, gy) * 2.5)
    asp = np.arctan2(-gx, gy)
    az, alt = math.radians(315), math.radians(40)
    s = math.sin(alt) * np.cos(pend) + math.cos(alt) * np.sin(pend) * np.cos(az - asp)
    return np.clip(s, 0, 1)


def nivel(fases, periodo, t):
    """0..1: luz encendida en el segundo t, con bordes suaves."""
    x = t % periodo
    acc = 0.0
    for e, d in fases:
        if x < acc + d:
            if not e:
                return 0.0
            return min(1.0, (x - acc) / FUNDIDO, (acc + d - x) / FUNDIDO) if d > 2 * FUNDIDO else 1.0
        acc += d
    return 0.0


def sprite(r):
    y, x = np.mgrid[-r:r + 1, -r:r + 1]
    d = np.hypot(x, y) / r
    return (np.exp(-d * d * 9) * 1.0 + np.exp(-d * 3.2) * 0.35).astype(np.float32)


class Faros(oscuro.Oscuro):
    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        rej = video.Rejilla(self.c, d["lats"], d["lons"])
        s = rej.ampliar(sombreado(d["elev"], d["lats"], d["lons"]).astype(np.float32))
        self.fondo = (MAR * (1 - self.tierra) + (TIERRA + 34 * s[..., None] ** 1.5) * self.tierra).astype(np.float32)
        self.luces = []
        for l in guion["luces"]:
            x, y = comun.a_pixel(self.c, l["lon"], l["lat"])
            des = (zlib.crc32(l["id"].encode()) % 1000) / 1000 * l["periodo"]
            self.luces.append({**l, "px": x, "py": y - comun.MAP_Y0, "des": des})
        self.sp = {True: sprite(64), False: sprite(24)}
        self.punto = sprite(64) * 0
        self.punto[64 - 5:64 + 6, 64 - 5:64 + 6] = sprite(5)
        self.luna = guion["luna"]
        self.luna_xy = self.sitio_luna()
        self.t = 0.0
        # Columna de reflejo de la luna sobre el mar (estática; el brillo titila).
        yy, xx = np.mgrid[0:comun.MAP_H, 0:comun.W].astype(np.float32)
        k = self.luna["iluminacion"] / 100
        lx, ly = self.luna_xy
        ancho = 30 + 50 * (yy - ly) / comun.MAP_H
        col = np.exp(-((xx - lx) / np.maximum(ancho, 10)) ** 2) * (yy > ly + LUNA_R)
        self.reflejo = (col * self.mar * k).astype(np.float32)
        self.rng = np.random.default_rng(3)
        self.grano = self.rng.random((comun.MAP_H // 4 + 1, comun.W // 4 + 1)).astype(np.float32)

    def sitio_luna(self):
        """El hueco de mar sin luces ni rótulos donde cabe la luna."""
        mejor, nota = CANDIDATOS_LUNA[0], -1
        for x, y in CANDIDATOS_LUNA:
            mar = float(self.mar[y - 70:y + 70, x - 70:x + 70].mean())
            cerca = sum(1 for l in self.luces if abs(l["px"] - x) < 120 and abs(l["py"] - y) < 120)
            n = mar - 0.3 * cerca
            if n > nota:
                mejor, nota = (x, y), n
        return mejor

    def etiqueta_escala(self, v):
        return ""

    def _capa_fija(self):
        """Pueblos y placa de créditos, sin barra de colores (aquí no hay escala)."""
        im = Image.new("RGBA", (comun.W, comun.H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        fl = ImageFont.truetype(self.L["negrita"], 34)
        faros = [comun.a_pixel(self.c, l["lon"], l["lat"]) for l in self.g["luces"] if l.get("nombre")]
        for nombre, lon, lat, lado in self.z["lugares"]:
            x, y = comun.a_pixel(self.c, lon, lat)
            if not comun.visible(x, y) or any(abs(x - fx) < 160 and abs(y + 26 - fy) < 50 for fx, fy in faros):
                continue
            pos = (x + 14, y + 26) if lado == "d" else (x - 14, y + 26)
            d.text(pos, nombre, font=fl, fill=(150, 160, 190, 255), anchor="lm" if lado == "d" else "rm", stroke_width=4, stroke_fill=(10, 14, 28, 230))
        d.rounded_rectangle([60, 1500, comun.W - 60, 1628], radius=22, fill=comun.NAVY + (215,))
        fc = ImageFont.truetype(self.L["normal"], 25)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((comun.W / 2, 1540 + i * 40), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")
        return im

    def dibujar_luna(self, rgb):
        (cx, cy), r = self.luna_xy, LUNA_R
        k = self.luna["iluminacion"] / 100
        y, x = np.mgrid[-r:r + 1, -r:r + 1].astype(np.float32)
        dentro = np.hypot(x, y) <= r
        xn = x / r
        borde = np.sqrt(np.clip(1 - (y / r) ** 2, 0, 1))
        # Terminador: elipse en x = (1 - 2k) * borde; iluminada a la derecha si crece (hemisferio norte).
        lado = 1 if self.luna["crece"] else -1
        if self.z["centro"][1] < 0:
            lado = -lado
        luz = (lado * xn) >= (1 - 2 * k) * borde
        tono = np.where(luz, 1.0, 0.07) * dentro
        bloque = rgb[cy - r:cy + r + 1, cx - r:cx + r + 1]
        bloque[:] = bloque * (1 - dentro[..., None] * 0.9) + tono[..., None] * np.array((246, 238, 214), np.float32) * dentro[..., None]
        halo = oscuro.resplandor(np.pad(dentro * (0.25 + 0.5 * k), 40), (160, 170, 200), radio=22, nucleo=0, halo=0.9)
        y0, x0 = cy - r - 40, cx - r - 40
        h, w = halo.shape[:2]
        rgb[y0:y0 + h, x0:x0 + w] = oscuro.pantalla(rgb[y0:y0 + h, x0:x0 + w], halo)

    def mapa(self, fi):
        t = self.t
        rgb = self.fondo.copy()
        # Reflejo de la luna que titila.
        g = np.asarray(Image.fromarray((self.grano * 255).astype(np.uint8)).resize((comun.W, comun.MAP_H), Image.NEAREST), np.float32) / 255
        tit = 0.75 + 0.25 * np.sin(g * 40 + t * 3.0)
        rgb += (self.reflejo * tit * 45)[..., None] * np.array((1.0, 0.97, 0.85), np.float32)
        rgb = rgb * (1 - self.costa * 0.6) + np.array((60, 74, 110), np.float32) * self.costa * 0.6
        luz = np.zeros_like(rgb)
        for l in self.luces:
            # Un punto tenue siempre (dónde está cada luz) y el destello encima.
            a = 0.22 + nivel(l["fases"], l["periodo"], t + l["des"])
            sp = self.sp[l["mayor"]] if a > 0.25 else self.punto
            r = sp.shape[0] // 2
            x, y = int(round(l["px"])), int(round(l["py"]))
            x0, y0 = max(0, x - r), max(0, y - r)
            x1, y1 = min(comun.W, x + r + 1), min(comun.MAP_H, y + r + 1)
            if x1 <= x0 or y1 <= y0:
                continue
            trozo = sp[y0 - (y - r):y1 - (y - r), x0 - (x - r):x1 - (x - r)]
            luz[y0:y1, x0:x1] += trozo[..., None] * a * np.array(l["color"], np.float32) * (2.6 if l["mayor"] else 1.4)
        rgb = oscuro.pantalla(rgb, luz)
        self.dibujar_luna(rgb)
        im = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))
        d = ImageDraw.Draw(im)
        fn = ImageFont.truetype(self.L["negrita"], 34)
        i = min(int(round(fi)), len(self.g["destacados"]) - 1)
        actual = self.g["destacados"][i] if self.t < video.T_ANIM else None
        for l in self.luces:
            if not l["nombre"]:
                continue
            x, y = l["px"], l["py"]
            col = comun.OCRE if l["id"] == actual else (215, 220, 235)
            if l["id"] == actual:
                d.ellipse([x - 34, y - 34, x + 34, y + 34], outline=comun.OCRE, width=4)
            lado = 1 if x < comun.W - 330 else -1
            d.text((x + lado * 44, y), l["nombre"], font=fn, fill=col, anchor="lm" if lado > 0 else "rm", stroke_width=5, stroke_fill=(8, 12, 26))
        return im

    def fotograma(self, t):
        self.t = t
        return super().fotograma(t)


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Faros(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
