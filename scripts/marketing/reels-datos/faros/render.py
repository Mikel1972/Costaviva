"""Vídeo del formato «faros»: noche sobre el relieve, cada luz de costa
destellando a su ritmo real (en segundos reales: el vídeo va a tiempo real)
y la luna de esa noche con su fase y su reflejo en el mar.

Storyboard (17/12, Mikel, Issue #873; `escenas` y `baile` del guion, ver
formatos/faros.mjs): título con todo apagado y la costa a la luz de la luna
(tierra gris azulada y una línea de costa clara, para que en el móvil se
distingan tierra y mar); luego cada faro destacado, solo, con su grupo de
destellos y su nombre; luego todas las luces a la vez («el baile»).

Uso: python render.py --datos x.npz --guion guion.json --salida v.mp4 --hoja h.jpg
"""
import json
import math
import os
import sys
import zlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import comun  # noqa: E402
import oscuro  # noqa: E402
import video  # noqa: E402

MAR = np.array((6, 11, 28), np.float32)
TIERRA = np.array((40, 48, 68), np.float32)   # gris azulado, a la luz de la luna
LINEA_COSTA = np.array((236, 222, 184), np.float32)  # blanco dorado, fina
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
    # Cae a cero en el borde: con la tierra clara se veía el cuadrado del halo.
    return ((np.exp(-d * d * 9) * 1.0 + np.exp(-d * 3.2) * 0.35) * np.clip(1 - d * d, 0, 1)).astype(np.float32)


class Faros(oscuro.Oscuro):
    marcas = [1.5, 4.6, 6.6, 8.6, 10.6, 12.5]  # hoja: título, los 4 faros con su nombre, el baile
    def __init__(self, datos, guion):
        super().__init__(guion)
        d = np.load(datos, allow_pickle=False)
        rej = video.Rejilla(self.c, d["lats"], d["lons"])
        s = rej.ampliar(sombreado(d["elev"], d["lats"], d["lons"]).astype(np.float32))
        # Costa a la luz de la luna (17/12): la máscara GEBCO va a escalones, que
        # con la tierra clara se notan; se suaviza y se le pone una línea fina clara.
        m = Image.open(os.path.join(comun.AQUI, "mascaras", f"{self.z['id']}.png"))
        b = np.asarray(m.filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
        a = np.clip((b - 0.4) / 0.2, 0, 1)
        tierra = (a * a * (3 - 2 * a))[..., None]
        linea = (np.exp(-((b - 0.5) / 0.1) ** 2) * 0.7)[..., None]
        self.fondo = (MAR * (1 - tierra) + (TIERRA + 48 * s[..., None] ** 1.5) * tierra).astype(np.float32)
        self.fondo = self.fondo * (1 - linea) + LINEA_COSTA * linea
        self.luces = []
        for l in guion["luces"]:
            x, y = comun.a_pixel(self.c, l["lon"], l["lat"])
            des = (zlib.crc32(l["id"].encode()) % 1000) / 1000 * l["periodo"]
            self.luces.append({**l, "px": x, "py": y - comun.MAP_Y0, "des": des})
        self.sp = {True: sprite(64), False: sprite(24)}
        self.punto = sprite(64) * 0
        self.punto[64 - 5:64 + 6, 64 - 5:64 + 6] = sprite(5)
        self.capa_sin = self._capa_fija(pueblos=False)
        self.escenas = guion.get("escenas") or []
        self.baile = guion.get("baile") or {"desde": video.T_PREGUNTA, "hasta": video.T_RESPUESTA}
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

    def _capa_fija(self, pueblos=True):
        """Pueblos y placa de créditos, sin barra de colores (aquí no hay escala)."""
        im = Image.new("RGBA", (comun.W, comun.H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        fl = ImageFont.truetype(self.L["negrita"], 34)
        faros = [comun.a_pixel(self.c, l["lon"], l["lat"]) for l in self.g["luces"] if l.get("nombre")]
        for nombre, lon, lat, lado in self.z["lugares"] if pueblos else []:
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

    def escena(self, t):
        """La escena del faro destacado que toca en t (o None)."""
        return next((e for e in self.escenas if e["desde"] <= t < e["hasta"]), None)

    def niveles(self, t):
        """{id: brillo} de las luces que se ven en t (el resto, apagadas)."""
        if t >= self.baile["desde"]:
            return {l["id"]: 0.22 + nivel(l["fases"], l["periodo"], t + l["des"]) for l in self.luces}
        e = self.escena(t)
        if not e:
            return {}
        u = t - e["desde"] - e["entrada"]
        dur = sum(d for _, d in e["fases"])
        brillo = nivel(e["fases"], dur, u) if 0 <= u < dur else float(e["fuera"])
        return {e["id"]: 0.22 + brillo}

    def mapa(self, fi):
        t = self.t
        rgb = self.fondo.copy()
        # Reflejo de la luna que titila (se mueve desde el primer fotograma).
        g = np.asarray(Image.fromarray((self.grano * 255).astype(np.uint8)).resize((comun.W, comun.MAP_H), Image.NEAREST), np.float32) / 255
        tit = 0.75 + 0.25 * np.sin(g * 40 + t * 3.0)
        rgb += (self.reflejo * tit * 45)[..., None] * np.array((1.0, 0.97, 0.85), np.float32)
        luz = np.zeros_like(rgb)
        niveles = self.niveles(t)
        for l in self.luces:
            if l["id"] not in niveles:
                continue
            # Un punto tenue (dónde está la luz) y el destello encima.
            a = niveles[l["id"]]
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
        return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

    def nombre_en_mapa(self, d, l, actual):
        fn = ImageFont.truetype(self.L["negrita"], 38 if actual else 34)
        x, y = l["px"], l["py"] + comun.MAP_Y0
        col = comun.OCRE if actual else (215, 220, 235)
        if actual:
            d.ellipse([x - 38, y - 38, x + 38, y + 38], outline=comun.OCRE, width=4)
        lado = 1 if x < comun.W - 330 else -1
        d.text((x + lado * 48, y), l["nombre"], font=fn, fill=col, anchor="lm" if lado > 0 else "rm", stroke_width=5, stroke_fill=(8, 12, 26))

    def banda_faro(self, e):
        def f(d):
            fv, ls = video.bloque(d, e["nombre"].replace("\u00a0", " "), self.L["titulo"], 120, comun.W - 100, 1)
            d.text((comun.W / 2, 200), ls[0], font=fv, fill=comun.OCRE, anchor="mm")
            fs, l2 = video.bloque(d, e["texto"].replace("\u00a0", " "), self.L["negrita"], 56, comun.W - 120, 1)
            d.text((comun.W / 2, 330), l2[0], font=fs, fill=comun.CREMA, anchor="mm")
        return self._banda(f"faro-{e['id']}", f)

    def fotograma(self, t):
        self.t = t
        T = video.T_RESPUESTA
        if t >= T:
            fundido = min(1.0, (t - T) / 0.25)
            if fundido >= 1:
                return self.cierre
            return Image.blend(self.fotograma(T - 1e-3), self.cierre, fundido)
        im = Image.new("RGB", (comun.W, comun.H), comun.NAVY)
        im.paste(self.mapa(0), (0, comun.MAP_Y0))
        baile = t >= self.baile["desde"]
        capa = self.capa_fija if baile else self.capa_sin
        im.paste(capa, (0, 0), capa)
        e = None if baile else self.escena(t)
        if baile:
            d = ImageDraw.Draw(im)
            for l in self.luces:
                if l["nombre"]:
                    self.nombre_en_mapa(d, l, False)
            im.paste(self.banda_respuesta(), (0, 0))
        elif e:
            # El nombre y el ritmo salen tras el primer destello, con un fundido corto.
            a = min(1.0, max(0.0, (t - e["rotuloDesde"]) / 0.2))
            if a > 0:
                con = im.copy()
                d = ImageDraw.Draw(con)
                l = next(x for x in self.luces if x["id"] == e["id"])
                self.nombre_en_mapa(d, {**l, "nombre": e["nombre"].replace("\u00a0", " ")}, True)
                con.paste(self.banda_faro(e), (0, 0))
                vacia = Image.new("RGB", (comun.W, comun.MAP_Y0), comun.NAVY)
                im.paste(vacia, (0, 0))
                im = Image.blend(im, con, a) if a < 1 else con
            else:
                im.paste(Image.new("RGB", (comun.W, comun.MAP_Y0), comun.NAVY), (0, 0))
        else:
            im.paste(self.banda_pregunta(), (0, 0))
        return im


def main():
    a = video.argumentos()
    with open(a.guion, encoding="utf-8") as f:
        g = json.load(f)
    Faros(a.datos, g).montar(a.salida, a.hoja, a.semilla, a.solo_hoja)


if __name__ == "__main__":
    main()
