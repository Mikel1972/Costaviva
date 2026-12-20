"""Vídeo de «El miércoles es día de lubina» (2026-12-20): después del temporal.

Sobre la base del temporal de costa (temporal/costa.py: máscaras, estelas,
cámara): toda la costa que sufrió el temporal con la ola PREVISTA bajando
(IBI de Copernicus Marine) y la ola de cada ciudad → acercamiento al golfo de
Bizkaia → la turbidez MEDIDA por satélite (SPM, la última imagen sin nubes de
cada punto): agua tomada junto a las desembocaduras, limpia mar adentro →
vuelta a toda la costa → el día bueno, del amanecer al atardecer, con los
pueblos que se encienden (ola ≤ calma y bajando, calculado en
formatos/temporal.mjs) → cierre de 2 s. El sello cambia de «PREVISIÓN
OFICIAL» (arriba a la derecha) a «DATOS REALES» (arriba a la izquierda) con
la turbidez, y vuelve (`selloTramos` del guion).
"""
import math

import numpy as np
from PIL import Image, ImageDraw

import comun
import video
from pluma.analizar import compuesto
from temporal.costa import TemporalCosta, suave, num_es, BLANCO, TIERRA, COSTA_LINEA

W, H, Y0, MH = comun.W, comun.H, comun.MAP_Y0, comun.MAP_H
ORO = (255, 206, 84)
ORO_CLARO = (255, 236, 170)


class TemporalLubina(TemporalCosta):
    def __init__(self, datos, guion):
        super().__init__(datos, guion)
        T = self.T
        self.marcas_hoja = [0.4, 5.0, T["golfo"] + 2.5, (T["vuelta"] + 1.0), T["final"] - 0.6, T["final"] + 1.0]
        d = np.load(datos, allow_pickle=False)
        campos, _ = compuesto(d["spm"], edad_max=len(d["spm_fechas"]))
        ultimo = campos[-1]
        self.spm_rej = video.Rejilla(self.golfo, d["spm_lats"], d["spm_lons"])
        ok = np.isfinite(ultimo)
        self.spm_log = self.spm_rej.ampliar(np.where(ok, np.log10(np.clip(ultimo, 0.05, 50)), np.nan).astype(np.float32))
        self.spm_ok = self.spm_rej.ampliar(ok.astype(np.float32))
        self.lut_spm = comun.tabla_colores(paleta="turbia")
        self.esc_spm = guion["turbidez"]["escala"]
        self.leyenda_spm = self._leyenda_spm()
        self.resplandor_oro = self._resplandor_oro()

    # --- cámara: toda la costa → golfo → toda la costa ------------------------
    def _entre(self, a, b, u):
        wa, wb = a[2] - a[0], b[2] - b[0]
        w = math.exp(math.log(wa) + (math.log(wb) - math.log(wa)) * u)
        v = (wa - w) / (wa - wb) if wa != wb else u
        cx = (a[0] + a[2]) / 2 + ((b[0] + b[2]) / 2 - (a[0] + a[2]) / 2) * v
        cy = (a[1] + a[3]) / 2 + ((b[1] + b[3]) / 2 - (a[1] + a[3]) / 2) * v
        hgt = (a[3] - a[1]) * w / wa
        return (cx - w / 2, cy - hgt / 2, cx + w / 2, cy + hgt / 2)

    def caja_en(self, t):
        T = self.T
        if t < T["zoom"] or t >= T["vuelta"]:
            return self.norte, 0.0
        if T["golfo"] <= t < T["turbia"]:
            return self.golfo, 1.0
        if t < T["golfo"]:
            u = suave((t - T["zoom"]) / (T["golfo"] - T["zoom"]))
            return self._entre(self.norte, self.golfo, u), u
        u = suave((t - T["turbia"]) / (T["vuelta"] - T["turbia"]))
        return self._entre(self.golfo, self.norte, u), 1.0 - u

    def peso_spm(self, t):
        """0 = solo olas, 1 = solo turbidez (fundido en la vista del golfo)."""
        T = self.T
        if t < T["golfo"] or t >= T["turbia"]:
            return 0.0
        return suave(min((t - T["golfo"]) / 1.2, (T["turbia"] - t) / 0.6, 1.0))

    # --- piezas fijas ----------------------------------------------------------
    def _leyenda_spm(self):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([60, 1448, W - 60, 1622], radius=22, fill=comun.NAVY + (225,))
        x0, x1, yb, hb = 170, 910, 1500, 26
        barra = self.lut_spm[np.clip(np.linspace(0, len(self.lut_spm) - 1, x1 - x0).astype(int), 0, len(self.lut_spm) - 1)]
        im.paste(Image.fromarray(np.repeat(barra[None], hb, 0).astype(np.uint8)), (x0, yb))
        ft = self.f("negrita", 30)
        izq, der = self.g["textos"]["leyendaSpm"]
        d.text((x0, yb - 10), izq, font=ft, fill=comun.CREMA + (255,), anchor="ld")
        d.text((x1, yb - 10), der, font=ft, fill=comun.CREMA + (255,), anchor="rd")
        fc = self.f("normal", 24)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((W / 2, 1560 + i * 32), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")
        return im

    def _resplandor_oro(self):
        r = 110
        yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
        a = np.clip(1 - np.hypot(xx, yy) / r, 0, 1) ** 1.5
        im = np.zeros((2 * r + 1, 2 * r + 1, 4), np.uint8)
        im[..., 0], im[..., 1], im[..., 2] = ORO
        im[..., 3] = (a * 255).astype(np.uint8)
        return Image.fromarray(im, "RGBA")

    def _cierre(self):
        im = Image.new("RGB", (W, H), comun.COBALTO)
        d = ImageDraw.Draw(im)
        c = self.g["cierre"]
        fa, la = video.bloque(d, c["arriba"], self.L["negrita"], 56, W - 140, 2)
        video.texto_centrado(d, la, fa, 520, comun.CREMA)
        fg, ls = video.bloque(d, c["grande"], self.L["titulo"], 104, W - 180, 3)
        video.texto_centrado(d, ls, fg, 800, comun.OCRE)
        fw = video.ImageFont.truetype(self.L["titulo"], 84)
        d.rounded_rectangle([160, 1010, W - 160, 1150], radius=30, outline=comun.CREMA, width=5)
        d.text((W / 2, 1080), c["web"], font=fw, fill=comun.CREMA, anchor="mm")
        f1 = video.ImageFont.truetype(self.L["negrita"], 50)
        d.text((W / 2, 1250), c["pie"], font=f1, fill=comun.CREMA, anchor="mm")
        return im

    # --- mar -------------------------------------------------------------------
    def capa_spm(self):
        v = self.vista
        idx = np.clip(((np.nan_to_num(self.spm_log, nan=self.esc_spm[0]) - self.esc_spm[0]) / (self.esc_spm[1] - self.esc_spm[0])
                       * (len(self.lut_spm) - 1)).astype(np.int32), 0, len(self.lut_spm) - 1)
        rgb = self.lut_spm[idx].astype(np.float32)
        ok = np.clip((self.spm_ok - 0.3) / 0.4, 0, 1)[..., None]
        rgb = rgb * ok + np.array((22, 32, 58), np.float32) * (1 - ok)
        rgb = rgb * (1 - v["tierra"]) + np.array(TIERRA, np.float32) * v["tierra"]
        rgb = rgb * (1 - v["costa"]) + np.array(COSTA_LINEA, np.float32) * v["costa"]
        return rgb

    # --- bandas ----------------------------------------------------------------
    def banda_gancho(self, t):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        fq, ls = video.bloque(d, self.g["pregunta"], self.L["titulo"], 82, W - 80, 2)
        video.texto_centrado(d, ls, fq, 150, comun.CREMA)
        late = 1.0 + 0.04 * (0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.3))
        fc, lc = video.bloque(d, self.g["cifraGancho"], self.L["titulo"], int(78 * late), W - 70, 1)
        d.text((W / 2, 340), lc[0], font=fc, fill=ORO, anchor="mm")
        return im

    def banda_mar(self, fi):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        d.text((W / 2, 80), self.g["textos"]["olasMar"], font=self.f("negrita", 56), fill=comun.CREMA, anchor="mm")
        mv = self.g["maxVista"]
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, len(mv) - 1)
        val = mv[i0] + (mv[i1] - mv[i0]) * (fi - i0)
        col = tuple(int(c) for c in self.colorear(np.array([max(val, 3.0)]))[0])
        d.text((W / 2, 238), f"{num_es(val)} m", font=self.f("titulo", 180), fill=col, anchor="mm", stroke_width=3, stroke_fill=(5, 10, 30))
        d.text((W / 2, 372), self.g["textos"]["olasSub"], font=self.f("normal", 36), fill=(205, 212, 230), anchor="mm")
        return im

    def banda_turbia(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fq, ls = video.bloque(d, tx["turbia"], self.L["titulo"], 84, W - 80, 2)
        video.texto_centrado(d, ls, fq, 165, ORO_CLARO)
        d.text((W / 2, 345), tx["turbiaSub"], font=self.f("negrita", 54), fill=comun.CREMA, anchor="mm")
        return im

    def banda_dia(self, t):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.2)
        col = tuple(int(a + (b - a) * late) for a, b in zip(ORO, ORO_CLARO))
        fp, lp = video.bloque(d, self.g["textos"]["dia"], self.L["titulo"], 130, W - 70, 1)
        d.text((W / 2, 165), lp[0], font=fp, fill=col, anchor="mm")
        fs, ls = video.bloque(d, self.g["textos"]["diaSub"], self.L["negrita"], 52, W - 90, 1)
        video.texto_centrado(d, ls, fs, 330, comun.CREMA)
        return im

    # --- encima del mapa ---------------------------------------------------------
    def pastilla(self, d, txt):
        fd = self.f("negrita", 56)
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([36, Y0 + 28, 36 + ancho + 56, Y0 + 120], radius=26, fill=comun.NAVY + (230,))
        d.text((64, Y0 + 74), txt, font=fd, fill=comun.CREMA, anchor="lm")

    @staticmethod
    def ola_en(serie, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, len(serie) - 1)
        return serie[i0] + (serie[i1] - serie[i0]) * (fi - i0)

    def ciudades_lubina(self, im, caja, fi, t, dia):
        d = ImageDraw.Draw(im, "RGBA")
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.5)
        fn, fv = self.f("negrita", 32), self.f("titulo", 34)
        ys = [self.a_pixel(caja, c["lon"], c["lat"])[1] for c in self.g["ciudades"]]
        # Fila 0 bajo la costa (no cabe otra antes de la leyenda); filas negativas, en el mar, sobre la costa.
        y_costa, y_mar = max(ys), min(ys)
        puntos, etiquetas = [], []
        for c in self.g["ciudades"]:
            x, y = self.a_pixel(caja, c["lon"], c["lat"])
            if not (0 <= x <= W and Y0 <= y <= comun.VISIBLE_Y[1]):
                continue
            activa = None
            if dia:
                for w in c["ventanas"]:
                    if w["a"] - 0.5 <= fi <= w["b"] + 0.5:
                        activa = w
                hecha = [w for w in c["ventanas"] if fi > w["b"] + 0.5]
            if activa:
                s = 0.8 + 0.45 * late
                g = self.resplandor_oro.resize((int(230 * s), int(230 * s)), Image.BILINEAR)
                im.alpha_composite(g, (int(x - g.width / 2), int(y - g.height / 2)))
            r = 12 if activa else 9
            puntos.append((x, y, r, (ORO if activa else BLANCO) + (255,)))
            e = c["etiqueta"]
            l1 = c["nombre"]
            if dia:
                w = activa or (hecha[-1] if hecha else None)
                l2 = f"{w['momento']} {w['olaTexto']}" if w else None
            else:
                l2 = f"{num_es(self.ola_en(c['ola'], fi))} m"
            tw = max(d.textlength(l1, font=fn), d.textlength(l2, font=fv) if l2 else 0, 150) + 24
            th = 88 if l2 else 52
            ax = x + e.get("dx", 0)
            bx0 = ax if e["ancla"] == "l" else ax - tw if e["ancla"] == "r" else ax - tw / 2
            bx0 = min(max(bx0, 12), W - 12 - tw)
            fila = e.get("fila", 0)
            by0 = min(y_costa + 40, comun.VISIBLE_Y[1] - th) if fila >= 0 else y_mar - 70 - th - 100 * (-fila - 1)
            etiquetas.append((x, y, bx0, by0, tw, th, l1, l2, activa is not None))
        for x, y, bx0, by0, tw, *_ in etiquetas:
            ancla_y = by0 + 4 if by0 > y else by0 + th - 4
            d.line([(x, y), (bx0 + tw / 2, ancla_y)], fill=BLANCO + (220,), width=3)
        for x, y, r, col in puntos:
            d.ellipse([x - r, y - r, x + r, y + r], fill=col, outline=(10, 14, 30, 255), width=3)
        for x, y, bx0, by0, tw, th, l1, l2, activa in etiquetas:
            fondo = (120, 84, 10, 240) if activa else (10, 16, 40, 230)
            d.rounded_rectangle([bx0, by0, bx0 + tw, by0 + th], radius=16, fill=fondo, outline=(ORO if l2 else BLANCO) + (255,), width=3)
            d.text((bx0 + tw / 2, by0 + 26), l1, font=fn, fill=BLANCO, anchor="mm")
            if l2:
                d.text((bx0 + tw / 2, by0 + 64), l2, font=fv, fill=ORO_CLARO if activa else ORO, anchor="mm")

    def rios(self, im, caja, alfa):
        d = ImageDraw.Draw(im, "RGBA")
        fn = self.f("negrita", 34)
        a = int(255 * alfa)
        for rr in self.g["rios"]:
            x, y = self.a_pixel(caja, rr["lon"], rr["lat"])
            if not (0 <= x <= W and Y0 <= y <= comun.VISIBLE_Y[1] + 60):
                continue
            e = rr["etiqueta"]
            col = (ORO if rr["tomada"] else BLANCO)
            d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=col + (a,), outline=(10, 14, 30, a), width=3)
            ty = y + e.get("dy", -60)
            anchor = {"l": "lm", "r": "rm"}.get(e["ancla"], "mm")
            d.line([(x, y), (x, ty + (18 if e.get("dy", -60) < 0 else -18))], fill=BLANCO + (int(a * 0.85),), width=2)
            d.text((x, ty), rr["nombre"], font=fn, fill=BLANCO + (a,), anchor=anchor, stroke_width=6, stroke_fill=(10, 14, 30, a))

    # --- fotograma -----------------------------------------------------------------
    def fotograma(self, t):
        T = self.T
        if t >= T["final"]:
            return self.cierre
        fi = min(self.reloj(t), self.n - 1)
        caja, u = self.caja_en(t)
        self.mover_vista(self.preparar_vista(caja, u))
        b = self.peso_spm(t)
        if b < 1.0:
            mapa = np.asarray(self.capa(fi), np.float32)
        if b > 0.0:
            spm = self.capa_spm()
            mapa = spm if b >= 1.0 else mapa * (1 - b) + spm * b
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(Image.fromarray(np.clip(mapa, 0, 255).astype(np.uint8)), (0, Y0))
        d = ImageDraw.Draw(im, "RGBA")
        dia = t >= T["vuelta"]
        if t < T["zoom"] or t >= T["vuelta"]:
            self.ciudades_lubina(im, caja, fi, t, dia)
        if b > 0.0:
            self.rios(im, caja, b)
        leyenda = self.fijo_leyenda if b < 0.5 else self.leyenda_spm
        im.alpha_composite(leyenda)
        if b >= 0.5:
            self.pastilla(d, self.g["textos"]["turbiaFecha"])
        else:
            self.pastilla_reloj(d, fi)
        video.dibujar_sellos(im, self.L, self.g, t)
        video.dibujar_compartir(im, self.L, self.g, t)
        if t < T["gancho"]:
            banda = self.banda_gancho(t)
        elif dia:
            banda = self.banda_dia(t)
        elif b >= 0.5:
            banda = self.banda_turbia()
        else:
            banda = self.banda_mar(fi)
        im.paste(banda, (0, 0))
        return im.convert("RGB")
