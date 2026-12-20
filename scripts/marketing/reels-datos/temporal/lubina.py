"""Vídeo de «Después de la tormenta, el miércoles es día de lubina» (v2, 2026-12-20).

Mikel vio la v1 (mucho mapa con números que cambian) y pidió: tiempo para
leer los datos, zoom en UNA boca de río para que se entienda el agua turbia y
un solo mensaje claro. Tramos (TRAMOS_LUBINA del guion, formatos/temporal.mjs):

  0 - video      vídeo propio de Plentzia en el temporal (temporal/clips/, sin
                 metadatos ni personas; sin sello, solo «Vídeo: lugar, fecha»)
                 con la frase entera desde el fotograma 0, que sigue en la
                 banda hasta `gancho` (no se repite después).
  gancho-porque  «La mar baja y el agua sale tomada: la lubina entra a comer»
                 mientras la cámara se acerca a la boca del río.
  porque-rio     la boca del río con la turbidez MEDIDA por satélite (una sola
                 imagen, con su fecha; «DATOS REALES»): «AGUA TOMADA» junto a
                 la boca, «agua limpia» mar adentro y «Ahí busca la lubina».
  tarjetas       el día bueno: un pueblo cada vez, letra grande, con la ola
                 PREVISTA mar adentro (IBI; «PREVISIÓN OFICIAL») y el mapa
                 quieto en una hora (solo se mueven las estelas).
  final          cierre de 2 s con la llamada de CIERRE_CTA.
"""
import math
import os

import numpy as np
from PIL import Image, ImageDraw

import comun
import video
from temporal.costa import TemporalCosta, suave, BLANCO, TIERRA, COSTA_LINEA

W, H, Y0, MH = comun.W, comun.H, comun.MAP_Y0, comun.MAP_H
ORO = (255, 206, 84)
ORO_CLARO = (255, 236, 170)
SOMBRA = (8, 12, 28)
NUBES = (96, 102, 116)


class TemporalLubina(TemporalCosta):
    def __init__(self, datos, guion):
        super().__init__(datos, guion)
        from temporal.fondo import Clip  # (fondo.py importa este módulo)
        T = self.T
        self.marcas_hoja = [0.4, 4.0, (T["porque"] + T["rio"]) / 2, T["tarjetas"][0] + 1.3, T["tarjetas"][-1] + 1.3, T["final"] + 1.0]
        g = guion
        d = np.load(datos, allow_pickle=False)
        rio = g["rio"]
        fechas = [str(f) for f in d["spm_fechas"]]
        assert fechas[rio["indice"]] == rio["fecha"], "la imagen del satélite y el guion no casan"
        campo = d["spm"][rio["indice"]].astype(np.float32)
        ok = np.isfinite(campo)
        self.spm_log = video.rellenar_tierra(np.where(ok, np.log10(np.clip(campo, 0.05, 50)), np.nan).astype(np.float32), vueltas=60)
        self.spm_log = np.nan_to_num(self.spm_log, nan=self.spm_log[np.isfinite(self.spm_log)].min())
        self.spm_ok = ok.astype(np.float32)
        self.spm_lats, self.spm_lons = d["spm_lats"], d["spm_lons"]
        self.lut_spm = comun.tabla_colores(paleta="turbia")
        self.esc_spm = g["turbidez"]["escala"]
        self.caja_rio = tuple(float(x) for x in rio["caja"])
        a = self.caja_rio
        cx, cy, w, h = (a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a[2] - a[0], a[3] - a[1]
        self.caja_lejos = (cx - w, cy - h, cx + w, cy + h)  # el doble de ancho: la cámara se acerca
        self.leyenda_spm = self._leyenda_spm()
        self.resplandor_oro = self._resplandor_oro()
        c = g["clip"]
        self.clip = Clip(os.path.join(comun.AQUI, c["ruta"]), c["recorte"], H - Y0, c.get("inicio", 0))
        self.hora_tarjetas = float(g["reloj"][0][1])

    # --- cámara ------------------------------------------------------------------
    @staticmethod
    def _entre(a, b, u):
        wa, wb = a[2] - a[0], b[2] - b[0]
        w = math.exp(math.log(wa) + (math.log(wb) - math.log(wa)) * u)
        v = (wa - w) / (wa - wb) if wa != wb else u
        cx = (a[0] + a[2]) / 2 + ((b[0] + b[2]) / 2 - (a[0] + a[2]) / 2) * v
        cy = (a[1] + a[3]) / 2 + ((b[1] + b[3]) / 2 - (a[1] + a[3]) / 2) * v
        hgt = (a[3] - a[1]) * w / wa
        return (cx - w / 2, cy - hgt / 2, cx + w / 2, cy + hgt / 2)

    def caja_spm(self, t):
        """Acercamiento a la boca del río: del doble de ancho al encuadre, hasta 1,4 s antes de `porque`."""
        T = self.T
        u = suave((t - T["video"]) / max(0.1, (T["porque"] - 1.4) - T["video"]))
        if u >= 1.0:
            return self.caja_rio, 1.0
        return self._entre(self.caja_lejos, self.caja_rio, u), u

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

    @staticmethod
    def ola_en(serie, fi):
        i0 = int(np.floor(fi))
        i1 = min(i0 + 1, len(serie) - 1)
        return serie[i0] + (serie[i1] - serie[i0]) * (fi - i0)

    # --- mar -------------------------------------------------------------------
    def capa_spm(self, caja, u):
        v = self.preparar_vista(caja, 0.5 if 0 < u < 1 else 1.0)
        rej = video.Rejilla(caja, self.spm_lats, self.spm_lons)
        lg = rej.ampliar(self.spm_log)
        okv = rej.ampliar(self.spm_ok)
        idx = np.clip(((lg - self.esc_spm[0]) / (self.esc_spm[1] - self.esc_spm[0]) * (len(self.lut_spm) - 1)).astype(np.int32), 0, len(self.lut_spm) - 1)
        rgb = self.lut_spm[idx].astype(np.float32)
        ok = np.clip((okv - 0.15) / 0.7, 0, 1)[..., None]
        rgb = rgb * ok + np.array(NUBES, np.float32) * (1 - ok)  # nubes: sin dato (gris, que no parezca tierra)
        rgb = rgb * (1 - v["tierra"]) + np.array(TIERRA, np.float32) * v["tierra"]
        rgb = rgb * (1 - v["costa"]) + np.array(COSTA_LINEA, np.float32) * v["costa"]
        return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

    # --- bandas ----------------------------------------------------------------
    def banda_gancho(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        fq, ls = video.bloque(d, self.g["pregunta"], self.L["titulo"], 96, W - 70, 3)
        video.texto_centrado(d, ls, fq, Y0 / 2 + 4, comun.CREMA)
        return im

    def banda_porque(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        l1, l2 = self.g["textos"]["porque"]
        f1, s1 = video.bloque(d, l1, self.L["negrita"], 64, W - 70, 1)
        d.text((W / 2, 130), s1[0], font=f1, fill=comun.CREMA, anchor="mm")
        f2, s2 = video.bloque(d, l2, self.L["titulo"], 100, W - 70, 1)
        d.text((W / 2, 280), s2[0], font=f2, fill=ORO, anchor="mm")
        return im

    def banda_rio(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        f1, s1 = video.bloque(d, tx["rio"], self.L["titulo"], 100, W - 70, 1)
        d.text((W / 2, 150), s1[0], font=f1, fill=comun.CREMA, anchor="mm")
        f2, s2 = video.bloque(d, tx["rioSub"], self.L["titulo"], 84, W - 70, 1)
        d.text((W / 2, 300), s2[0], font=f2, fill=ORO, anchor="mm")
        return im

    def banda_dia(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fp, lp = video.bloque(d, tx["dia"], self.L["titulo"], 140, W - 70, 1)
        d.text((W / 2, 160), lp[0], font=fp, fill=ORO, anchor="mm")
        fs, ls = video.bloque(d, tx["diaSub"], self.L["negrita"], 60, W - 90, 1)
        d.text((W / 2, 320), ls[0], font=fs, fill=comun.CREMA, anchor="mm")
        return im

    # --- encima del mapa ---------------------------------------------------------
    def pastilla(self, d, txt, tam=40):
        fd = self.f("negrita", tam)
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([36, Y0 + 28, 36 + ancho + 48, Y0 + 108], radius=24, fill=comun.NAVY + (230,))
        d.text((60, Y0 + 68), txt, font=fd, fill=comun.CREMA, anchor="lm")

    @staticmethod
    def _alfa(t, t0, dur=0.4):
        return suave((t - t0) / dur)

    def rotulos_rio(self, im, caja, t):
        """«AGUA TOMADA» junto a la boca, «agua limpia» mar adentro y el nombre del río en tierra."""
        T = self.T
        tx = self.g["textos"]
        rio = self.g["rio"]
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        a1 = self._alfa(t, T["porque"] - 1.4)
        if a1 > 0:
            x, y = self.a_pixel(caja, rio["tomada"]["lon"], rio["tomada"]["lat"])
            late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.1)
            r = 46 + 10 * late
            d.ellipse([x - r, y - r, x + r, y + r], outline=ORO + (int(255 * a1),), width=7)
            ft = self.f("titulo", 76)
            ty = y - 250
            d.line([(x, y - r), (x, ty + 52)], fill=ORO + (int(255 * a1),), width=5)
            d.text((min(max(x, 330), W - 330), ty), tx["tomada"], font=ft, fill=ORO + (int(255 * a1),), anchor="mm",
                   stroke_width=8, stroke_fill=SOMBRA + (int(255 * a1),))
            bx, by = self.a_pixel(caja, rio["lon"], rio["lat"])
            fr = self.f("negrita", 44)
            d.text((bx, by + 92), f"Río {rio['nombre']}", font=fr, fill=BLANCO + (int(255 * a1),), anchor="mm",
                   stroke_width=6, stroke_fill=SOMBRA + (int(255 * a1),))
        a2 = self._alfa(t, self.g["compartir"]["hasta"])
        if a2 > 0:
            x, y = self.a_pixel(caja, rio["limpia"]["lon"], rio["limpia"]["lat"])
            d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=BLANCO + (int(255 * a2),), outline=SOMBRA + (int(255 * a2),), width=4)
            fl = self.f("titulo", 68)
            d.text((x + 34, y), tx["limpia"], font=fl, fill=BLANCO + (int(255 * a2),), anchor="lm",
                   stroke_width=8, stroke_fill=SOMBRA + (int(255 * a2),))
        im.alpha_composite(capa)

    def tarjeta(self, im, t):
        """Un pueblo cada vez: resplandor en su sitio y una tarjeta grande sobre la tierra."""
        ts = self.T["tarjetas"]
        k = max([i for i, t0 in enumerate(ts) if t >= t0 - 1e-9] or [0])
        c = self.g["tarjetas"][k]
        entra = suave((t - ts[k]) / 0.25)
        x, y = self.a_pixel(self.norte, c["lon"], c["lat"])
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.4)
        s = 0.9 + 0.4 * late
        gl = self.resplandor_oro.resize((int(260 * s), int(260 * s)), Image.BILINEAR)
        im.alpha_composite(gl, (int(x - gl.width / 2), int(y - gl.height / 2)))
        d = ImageDraw.Draw(im, "RGBA")
        d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=ORO + (255,), outline=SOMBRA + (255,), width=4)
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dc = ImageDraw.Draw(capa, "RGBA")
        y0, y1 = 1300, 1640
        dc.line([(x, y + 16), (x, y0)], fill=ORO + (255,), width=5)
        dc.rounded_rectangle([48, y0, W - 48, y1], radius=30, fill=(10, 16, 40, 240), outline=ORO + (255,), width=5)
        fn, _ = video.bloque(dc, c["nombre"], self.L["titulo"], 112, W - 160, 1)
        dc.text((W / 2, y0 + 82), c["nombre"], font=fn, fill=comun.CREMA, anchor="mm")
        fo, _ = video.bloque(dc, c["olaTexto"], self.L["titulo"], 104, W - 160, 1)
        dc.text((W / 2, y0 + 196), c["olaTexto"], font=fo, fill=ORO, anchor="mm")
        dc.text((W / 2, y0 + 290), c["cuando"], font=self.f("negrita", 54), fill=comun.CREMA, anchor="mm")
        if entra < 1:
            capa.putalpha(capa.getchannel("A").point(lambda v: int(v * entra)))
        im.alpha_composite(capa)
        fc = self.f("normal", 24)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((W / 2, 1700 + i * 32), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")

    def pastilla_video(self, d, txt):
        fd = self.f("negrita", 44)
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([36, Y0 + 28, 36 + ancho + 48, Y0 + 108], radius=24, fill=comun.NAVY + (220,))
        d.text((60, Y0 + 68), txt, font=fd, fill=comun.CREMA, anchor="lm")

    # --- fotogramas ------------------------------------------------------------------
    def cuadro_clip(self, t):
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(self.clip.en(t), (0, Y0))
        self.pastilla_video(ImageDraw.Draw(im, "RGBA"), self.g["clip"]["etiqueta"])
        return im

    def cuadro_spm(self, t):
        caja, u = self.caja_spm(t)
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(self.capa_spm(caja, u), (0, Y0))
        im.alpha_composite(self.leyenda_spm)
        self.rotulos_rio(im, caja, t)
        self.pastilla(ImageDraw.Draw(im, "RGBA"), self.g["textos"]["turbiaFecha"])
        return im

    def cuadro_olas(self, t):
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(self.capa(self.hora_tarjetas), (0, Y0))
        self.tarjeta(im, t)
        return im

    def fotograma(self, t):
        T = self.T
        if t >= T["final"]:
            return self.cierre
        f = 0.15  # fundidos cortos
        if t < T["video"] - f:
            im = self.cuadro_clip(t)
        elif t < T["video"] + f:
            u = suave((t - (T["video"] - f)) / (2 * f))
            im = Image.blend(self.cuadro_clip(t), self.cuadro_spm(t), u)
        elif t < T["rio"] - f:
            im = self.cuadro_spm(t)
        elif t < T["rio"] + f:
            u = suave((t - (T["rio"] - f)) / (2 * f))
            im = Image.blend(self.cuadro_spm(t), self.cuadro_olas(t), u)
        else:
            im = self.cuadro_olas(t)
        if t >= T["video"] + f:
            self.clip.cerrar()  # ya no hace falta el vídeo
        video.dibujar_sellos(im, self.L, self.g, t)
        video.dibujar_compartir(im, self.L, self.g, t, y=Y0 + 250)
        if t < T["gancho"]:
            banda = self.banda_gancho()
        elif t < T["porque"]:
            banda = self.banda_porque()
        elif t < T["rio"]:
            banda = self.banda_rio()
        else:
            banda = self.banda_dia()
        im.paste(banda, (0, 0))
        return im.convert("RGB")

    def antes(self):
        self.mover_vista(self.preparar_vista(self.norte, 0.0))
        for _ in range(30):
            self.capa(self.hora_tarjetas)  # estelas ya visibles cuando llegan las tarjetas
