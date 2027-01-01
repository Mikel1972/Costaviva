"""Vídeo del temporal de costa (2026-12-17): «¿Cuándo pega más fuerte el
temporal en tu costa?».

Toda la costa norte (de Galicia a Gipuzkoa) con la ola prevista hora a hora
(IBI de Copernicus Marine, color de azul profundo a rojo y morado) y estelas
hacia donde avanzan las olas; las boyas de mar abierto, con su nombre; la
«hora peligrosa» de cada ciudad (ola grande + pleamar, calculada en
formatos/temporal.mjs con el nivel del mar de IBI) como un resplandor rojo
mientras el reloj pasa por ella; la cámara que se acerca al golfo de Bizkaia;
cierre de 2 s. Todo lo que se ve sale de los datos: el reloj solo va hacia
delante y el número grande es la ola más alta a la vista en esa hora.

Tramos (TRAMOS_COSTA del guion, en segundos): gancho (pregunta + «Olas de
hasta X m» desde el fotograma 0) → olas mar adentro y boyas → hora peligrosa
en la costa norte → acercamiento → hora peligrosa en el golfo → final → cierre.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import comun
import video

W, H, Y0, MH = comun.W, comun.H, comun.MAP_Y0, comun.MAP_H
ROJO = (255, 59, 46)
ROJO_CLARO = (255, 120, 90)
BLANCO = (255, 255, 255)
TIERRA = (30, 34, 48)
COSTA_LINEA = (150, 166, 200)


def suave(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def num_es(x, dec=1):
    return f"{x:.{dec}f}".replace(".", ",")


class TemporalCosta(video.Video):
    musica_animo = "temporal"  # ACE-Step: más empuje, igual de melódica y en mayor
    paleta = "temporal"
    con_estado = True
    fondo_tierra = TIERRA

    def __init__(self, datos, guion):
        super().__init__(guion)
        g = guion
        self.T = g["tramos"]
        self.t_fin = self.T["final"] + float(g.get("cierreSegundos", 2))
        # Hoja: gancho, olas mar adentro, mitad de cada «hora peligrosa», final y cierre.
        T = self.T
        # (Las variantes con otros tramos, como temporal/lubina.py, ponen las suyas.)
        if "boyas" in T:
            self.marcas_hoja = [0.4, 5.5, (T["boyas"] + T["norte"]) / 2, (T["zoom"] + T["golfo"]) / 2, T["golfo"] + 1.0, T["final"] + 1.0]
        d = np.load(datos, allow_pickle=False)
        horas = [str(h) for h in d["horas"]]
        i0 = horas.index(g["ventana"]["desde"])
        sl = slice(i0, i0 + self.n)
        assert horas[sl][-1] == g["ventana"]["hasta"], "el guion y los datos no casan"
        self.lats, self.lons = d["lats"], d["lons"]
        olas = d["olas"][sl]
        hacia = np.radians(d["dir"][sl] + 180.0)
        self.Hc = np.stack([video.rellenar_tierra(x) for x in olas])
        self.Uc = np.stack([video.rellenar_tierra(x) for x in np.sin(hacia)])
        self.Vc = np.stack([video.rellenar_tierra(x) for x in np.cos(hacia)])
        self.modelo_mar = video.rellenar_tierra(np.where(np.isfinite(olas[0]), 1.0, 0.0).astype(np.float32))
        # Vistas: toda la caja de la zona y el golfo (mismo aspecto).
        self.norte = tuple(float(x) for x in self.c)
        lon0, lat0, lon1, lat1 = self.norte
        zl0, zl1, zlat1 = g["zoom"]
        alto = (lat1 - lat0) * (zl1 - zl0) / (lon1 - lon0)
        self.golfo = (zl0, zlat1 - alto, zl1, zlat1)
        self.fina = Image.open(os.path.join(comun.AQUI, "mascaras", f"{self.z['id']}-x4.png"))
        self.gruesa = Image.open(os.path.join(comun.AQUI, "mascaras", f"{self.z['id']}.png"))
        self._vistas = {}
        self.vista = None
        self.p = None
        self.L2 = {k: {} for k in ("titulo", "negrita", "normal")}
        self.fijo_leyenda = self._leyenda()
        self.resplandor = self._resplandor()
        self.reiniciar()

    # --- utilidades --------------------------------------------------------
    def f(self, tipo, tam):
        tam = int(tam)
        if tam not in self.L2[tipo]:
            self.L2[tipo][tam] = ImageFont.truetype(self.L[tipo], tam)
        return self.L2[tipo][tam]

    def reloj(self, t):
        k = self.g["reloj"]
        if t <= k[0][0]:
            return float(k[0][1])
        for (s0, h0), (s1, h1) in zip(k, k[1:]):
            if t <= s1:
                return h0 + (h1 - h0) * (t - s0) / (s1 - s0)
        return float(k[-1][1])

    def caja_en(self, t):
        T = self.T
        if t < T["norte"]:
            return self.norte, 0.0
        if t >= T["zoom"]:
            return self.golfo, 1.0
        u = suave((t - T["norte"]) / (T["zoom"] - T["norte"]))
        a, b = self.norte, self.golfo
        wa, wb = a[2] - a[0], b[2] - b[0]
        w = math.exp(math.log(wa) + (math.log(wb) - math.log(wa)) * u)
        # El centro se mueve en proporción a cuánto se ha cerrado el encuadre (sin derivas).
        v = (wa - w) / (wa - wb)
        cx = (a[0] + a[2]) / 2 + ((b[0] + b[2]) / 2 - (a[0] + a[2]) / 2) * v
        cy = (a[1] + a[3]) / 2 + ((b[1] + b[3]) / 2 - (a[1] + a[3]) / 2) * v
        hgt = (a[3] - a[1]) * w / wa
        return (cx - w / 2, cy - hgt / 2, cx + w / 2, cy + hgt / 2), u

    def a_pixel(self, caja, lon, lat):
        return comun.a_pixel(caja, lon, lat)

    def preparar_vista(self, caja, u):
        clave = tuple(round(x, 6) for x in caja)
        if clave in self._vistas:
            return self._vistas[clave]
        if u == 0:
            m = self.gruesa
            mf = np.asarray(m, np.float32) / 255
        else:
            lon0, lat0, lon1, lat1 = self.norte
            fw, fh = self.fina.size
            x0 = (caja[0] - lon0) / (lon1 - lon0) * fw
            x1 = (caja[2] - lon0) / (lon1 - lon0) * fw
            y0 = (lat1 - caja[3]) / (lat1 - lat0) * fh
            y1 = (lat1 - caja[1]) / (lat1 - lat0) * fh
            x0, y0, x1, y1 = max(0.0, x0), max(0.0, y0), min(float(fw), x1), min(float(fh), y1)
            m = self.fina.resize((W, MH), Image.BILINEAR, box=(x0, y0, x1, y1), reducing_gap=2.0)
            mf = np.asarray(m, np.float32) / 255
        a = np.clip((mf - 0.35) / 0.3, 0, 1)
        tierra = (a * a * (3 - 2 * a))[..., None]
        borde = np.asarray(m.filter(ImageFilter.GaussianBlur(1.4)), np.float32) / 255
        costa = (np.clip(1 - np.abs(borde - 0.5) / 0.3, 0, 1) * 0.9)[..., None]
        rej = video.Rejilla(caja, self.lats, self.lons)
        mar = (mf < 0.5) & (rej.ampliar(self.modelo_mar) > 0.5)
        v = {"caja": caja, "tierra": tierra, "costa": costa, "mar": mar, "rej": rej}
        if u in (0.0, 1.0):
            self._vistas[clave] = v
        return v

    # --- piezas fijas ------------------------------------------------------
    def _leyenda(self):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([60, 1448, W - 60, 1622], radius=22, fill=comun.NAVY + (225,))
        x0, x1, yb, hb = 170, 870, 1500, 26
        barra = self.lut[np.clip(np.linspace(0, len(self.lut) - 1, x1 - x0).astype(int), 0, len(self.lut) - 1)]
        im.paste(Image.fromarray(np.repeat(barra[None], hb, 0).astype(np.uint8)), (x0, yb))
        ft = self.f("negrita", 30)
        span = self.vmax - self.vmin
        v = self.vmin
        while v <= self.vmax + 1e-6:
            x = x0 + (v - self.vmin) / span * (x1 - x0)
            d.text((x, yb - 8), f"{v:g}", font=ft, fill=comun.CREMA + (255,), anchor="md")
            v += 2
        d.text((x1 + 16, yb + hb / 2), "m de ola", font=ft, fill=comun.CREMA + (255,), anchor="lm")
        fc = self.f("normal", 24)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((W / 2, 1560 + i * 32), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")
        return im

    def _resplandor(self):
        r = 110
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
        dist = np.hypot(xx, yy) / r
        a = np.clip(1 - dist, 0, 1) ** 1.6
        im = np.zeros((2 * r + 1, 2 * r + 1, 4), np.uint8)
        im[..., 0], im[..., 1], im[..., 2] = ROJO
        im[..., 3] = (a * 255).astype(np.uint8)
        return Image.fromarray(im, "RGBA")

    # --- mar ---------------------------------------------------------------
    def reiniciar(self):
        v = self.preparar_vista(self.norte, 0.0)
        self.vista = v
        self.p = video.Particulas(v["mar"], 2800, vida=(45, 110), decaimiento=0.92, grosor=2)

    def mover_vista(self, v):
        """Cambia de encuadre: las partículas y sus estelas siguen en su sitio del mapa."""
        a, b = self.vista["caja"], v["caja"]
        if a != b:
            sx = (a[2] - a[0]) / (b[2] - b[0])
            sy = (a[3] - a[1]) / (b[3] - b[1])
            ox = (a[0] - b[0]) / (b[2] - b[0]) * W
            oy = (b[3] - a[3]) / (b[3] - b[1]) * MH
            self.p.x = self.p.x * sx + ox
            self.p.y = self.p.y * sy + oy
            est = Image.fromarray(np.clip(self.p.estela, 0, 255).astype(np.uint8))
            # Para cada píxel nuevo, de dónde venía: x_a = (x_b - ox) / sx.
            est = est.transform((W, MH), Image.AFFINE, (1 / sx, 0, -ox / sx, 0, 1 / sy, -oy / sy), Image.BILINEAR)
            self.p.estela = np.asarray(est, np.float32).copy()
            self.p.mar = v["mar"]
            ys, xs = np.nonzero(v["mar"])
            self.p.cand = np.stack([xs, ys], 1)
        self.vista = v

    def capa(self, fi):
        v = self.vista
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, self.n - 1)
        w = fi - i0
        rej = v["rej"]
        h = rej.ampliar((1 - w) * self.Hc[i0] + w * self.Hc[i1])
        u = rej.ampliar((1 - w) * self.Uc[i0] + w * self.Uc[i1])
        vv = rej.ampliar((1 - w) * self.Vc[i0] + w * self.Vc[i1])
        nrm = np.hypot(u, vv) + 1e-6
        rap = 0.9 + 0.45 * h
        estela = self.p.paso(u / nrm * rap, -vv / nrm * rap,
                             lambda s: np.clip(150 + 26 * s, 150, 255)[:, None] * np.array([[0.95, 0.98, 1.0]]))
        base = self.colorear(h) * 0.86
        rgb = 255 - (255 - base) * (255 - estela * 0.9) / 255
        rgb = rgb * (1 - v["tierra"]) + np.array(TIERRA, np.float32) * v["tierra"]
        rgb = rgb * (1 - v["costa"]) + np.array(COSTA_LINEA, np.float32) * v["costa"]
        return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

    # --- bandas de arriba ----------------------------------------------------
    def banda_gancho(self, t):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        late = 1.0 + 0.045 * (0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.3))
        fq, ls = video.bloque(d, self.g["pregunta"], self.L["titulo"], int(80 * late), W - 90, 2)
        video.texto_centrado(d, ls, fq, 160, comun.CREMA)
        fc = self.f("titulo", 92)
        d.text((W / 2, 340), self.g["cifraGancho"], font=fc, fill=ROJO_CLARO, anchor="mm")
        return im

    def banda_mar(self, fi):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        d.text((W / 2, 92), self.g["textos"]["olasMar"], font=self.f("negrita", 52), fill=comun.CREMA, anchor="mm")
        mv = self.g["maxVista"]
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, len(mv) - 1)
        val = mv[i0] + (mv[i1] - mv[i0]) * (fi - i0)
        col = tuple(int(c) for c in self.colorear(np.array([max(val, 4.0)]))[0])
        d.text((W / 2, 270), f"{num_es(val)} m", font=self.f("titulo", 200), fill=col, anchor="mm",
               stroke_width=3, stroke_fill=(5, 10, 30))
        return im

    def banda_peligro(self, t, sub):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.6)
        col = tuple(int(a + (b - a) * late) for a, b in zip(ROJO, (255, 150, 120)))
        fp, lp = video.bloque(d, self.g["textos"]["peligro"], self.L["titulo"], 120, W - 70, 1)
        d.text((W / 2, 170), lp[0], font=fp, fill=col, anchor="mm")
        fs, ls = video.bloque(d, sub, self.L["negrita"], 50, W - 100, 1)
        video.texto_centrado(d, ls, fs, 330, comun.CREMA)
        return im

    # --- encima del mapa -----------------------------------------------------
    def pastilla_reloj(self, d, fi):
        txt = self.g["relojTexto"][int(round(fi))]
        fd = self.f("negrita", 60)
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([36, Y0 + 28, 36 + ancho + 56, Y0 + 124], radius=26, fill=comun.NAVY + (230,))
        d.text((64, Y0 + 76), txt, font=fd, fill=comun.CREMA, anchor="lm")

    def boyas(self, im, d, caja, t, con_texto):
        t0 = self.T["gancho"] + 0.6
        for k, (nombre, lon, lat) in enumerate(self.g["boyas"]):
            s = t - (t0 + 0.35 * k)
            if s < 0:
                continue
            esc = 1.0 + 0.35 * math.sin(min(s, 0.35) / 0.35 * math.pi) if s < 0.35 else 1.0
            x, y = self.a_pixel(caja, lon, lat)
            if not (0 <= x <= W and Y0 <= y <= H):
                continue
            r = 17 * esc
            cy = y - 36 * esc
            d.polygon([(x - r * 0.82, cy + r * 0.55), (x + r * 0.82, cy + r * 0.55), (x, y)], fill=(255, 214, 0, 255))
            d.ellipse([x - r, cy - r, x + r, cy + r], fill=(255, 214, 0, 255), outline=(20, 20, 30, 255), width=3)
            d.ellipse([x - r * 0.4, cy - r * 0.4, x + r * 0.4, cy + r * 0.4], fill=(20, 20, 30, 255))
            if con_texto:
                ft = self.f("negrita", 30)
                txt = nombre
                tw = d.textlength(txt, font=ft)
                tx = min(max(x, tw / 2 + 16), W - tw / 2 - 16)
                d.text((tx, cy - r - 26), txt, font=ft, fill=BLANCO, anchor="mm", stroke_width=6, stroke_fill=(10, 14, 30))

    def ciudades(self, im, caja, fi, t, vista, con_etiqueta):
        d = ImageDraw.Draw(im, "RGBA")
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.6)
        fn, fv = self.f("negrita", 34), self.f("titulo", 38)
        puntos, etiquetas = [], []
        # Fila de las etiquetas: bajo la costa (la más al sur de las ciudades de la vista).
        ys = [self.a_pixel(caja, c["lon"], c["lat"])[1] for c in self.g["ciudades"] if c["vista"] == vista]
        y_costa = max(ys) if ys else 0
        for c in self.g["ciudades"]:
            x, y = self.a_pixel(caja, c["lon"], c["lat"])
            if not (0 <= x <= W and Y0 <= y <= comun.VISIBLE_Y[1]):
                continue
            p = c["peligro"]
            activa = p is not None and p["a"] - 0.5 <= fi <= p["b"] + 0.5
            if activa:
                s = 0.75 + 0.45 * late
                g = self.resplandor.resize((int(220 * s), int(220 * s)), Image.BILINEAR)
                im.alpha_composite(g, (int(x - g.width / 2), int(y - g.height / 2)))
            if c["vista"] != vista:
                puntos.append((x, y, 6, BLANCO + (200,), None))
                continue
            r = 11 if activa else 9
            puntos.append((x, y, r, (ROJO if activa else BLANCO) + (255,), (10, 14, 30, 255)))
            if not con_etiqueta:
                continue
            e = c["etiqueta"]
            l1, l2 = c["nombre"], (p["texto"] if p else None)
            tw = max(d.textlength(l1, font=fn), d.textlength(l2, font=fv) if l2 else 0) + 24
            th = 94 if l2 else 54
            ax = x + e.get("dx", 0)
            bx0 = ax if e["ancla"] == "l" else ax - tw if e["ancla"] == "r" else ax - tw / 2
            bx0 = min(max(bx0, 12), W - 12 - tw)
            by0 = min(y_costa + 44 + 118 * e.get("fila", 0), comun.VISIBLE_Y[1] - th)
            etiquetas.append((x, y, r, bx0, by0, tw, th, l1, l2, activa, p is not None))
        for x, y, r, bx0, by0, tw, *_ in etiquetas:
            d.line([(x, y), (bx0 + tw / 2, by0 + 4)], fill=BLANCO + (230,), width=3)
        for x, y, r, col, borde in puntos:
            d.ellipse([x - r, y - r, x + r, y + r], fill=col, outline=borde, width=3 if borde else 0)
        for x, y, r, bx0, by0, tw, th, l1, l2, activa, peligro in etiquetas:
            fondo = (170, 20, 28, 240) if activa else (10, 16, 40, 230)
            d.rounded_rectangle([bx0, by0, bx0 + tw, by0 + th], radius=16, fill=fondo, outline=(ROJO if peligro else BLANCO) + (255,), width=3)
            d.text((bx0 + tw / 2, by0 + 27), l1, font=fn, fill=BLANCO, anchor="mm")
            if l2:
                d.text((bx0 + tw / 2, by0 + 70), l2, font=fv, fill=(255, 228, 150) if activa else ROJO_CLARO, anchor="mm")

    # --- fotograma ---------------------------------------------------------
    def fotograma(self, t):
        T = self.T
        if t >= T["final"]:
            return self.cierre
        fi = min(self.reloj(t), self.n - 1)
        caja, u = self.caja_en(t)
        self.mover_vista(self.preparar_vista(caja, u))
        mapa = self.capa(fi)
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(mapa, (0, Y0))
        d = ImageDraw.Draw(im, "RGBA")
        en_golfo = t >= T["zoom"]
        self.ciudades(im, caja, fi, t, "golfo" if t >= T["norte"] else "norte",
                      con_etiqueta=(T["boyas"] <= t < T["norte"]) or t >= T["zoom"])
        self.boyas(im, d, caja, t, con_texto=T["gancho"] <= t < T["boyas"])
        im.alpha_composite(self.fijo_leyenda)
        self.pastilla_reloj(d, fi)
        video.dibujar_sellos(im, self.L, self.g, t)
        if t < T["gancho"]:
            banda = self.banda_gancho(t)
        elif t < T["boyas"]:
            banda = self.banda_mar(fi)
        elif t < T["norte"]:
            banda = self.banda_peligro(t, self.g["textos"]["peligroSub"])
        elif not en_golfo:
            banda = self.banda_mar(fi)
        else:
            banda = self.banda_peligro(t, self.g["textos"]["golfoSub"])
        im.paste(banda, (0, 0))
        return im.convert("RGB")

    def antes(self):
        caja, u = self.caja_en(0.0)
        self.mover_vista(self.preparar_vista(caja, u))
        for _ in range(30):
            self.capa(0.0)  # estelas ya visibles en el primer fotograma
