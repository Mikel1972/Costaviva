"""Vídeo de «La ola de la previsión no es la que rompe en tu orilla» (2026-12-20).

Mar de fondo del jueves 24/12 tras el temporal del 19-20/12. Tramos
(TRAMOS_FONDO del guion, formatos/temporal.mjs):

  0 - video   vídeos propios del temporal (temporal/clips/, sin metadatos ni
              personas: Plentzia con el gancho, Armintza con «En Armintza
              rompían…»), recortados a la banda del mar y el espigón, con la ola
              que daba la previsión mar adentro en ese momento (panel de
              abajo, con su sello «PREVISIÓN OFICIAL»; el vídeo es una
              observación y no lleva sello, solo «Vídeo: lugar, fecha»)
              → «En Armintza rompían unos 2–3 m» (a ojo) → con un tercer sitio
              (`rompia` en los tramos; 2026-12-23: la foto de Bakio, recortada
              sin personas), «En Bakio, el domingo», sin cifra de ola.
  video-mapa  fundido al mapa de la costa norte (IBI, como temporal/costa.py).
  mapa-final  el mar de fondo del día: ola y periodo de pico por ciudad; el
              número grande es el periodo; desde `aviso`, la advertencia.
  final       cierre de 2 s con la llamada de CIERRE_CTA.
"""
import math
import os
import subprocess

import numpy as np
from PIL import Image, ImageDraw

import comun
import video
from temporal.costa import TemporalCosta, num_es, BLANCO, ROJO_CLARO
from temporal.lubina import TemporalLubina, ORO

W, H, Y0 = comun.W, comun.H, comun.MAP_Y0
PANEL = (1400, 1640)        # panel de la cifra del modelo, bajo el vídeo
VIDEO_H = PANEL[0] - Y0 - 12  # alto del vídeo en pantalla


class Clip:
    """Fotogramas del vídeo propio, recortados y escalados, leídos en orden con ffmpeg."""

    def __init__(self, ruta, recorte, alto, inicio=0.0):
        x, y, w, h = recorte
        self.w, self.h = W, int(alto)
        self.p = subprocess.Popen(
            ["ffmpeg", "-loglevel", "error", "-ss", f"{float(inicio):.3f}", "-i", ruta, "-an", "-vf",
             f"crop={w}:{h}:{x}:{y},scale={self.w}:{self.h}:flags=lanczos,fps={comun.FPS}",
             "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        self.k = -1
        self.ultimo = None

    def en(self, t):
        objetivo = int(round(t * comun.FPS))
        while self.k < objetivo:
            b = self.p.stdout.read(self.w * self.h * 3)
            if len(b) < self.w * self.h * 3:
                break  # el clip se acabó: se queda el último fotograma
            self.ultimo = Image.frombytes("RGB", (self.w, self.h), b)
            self.k += 1
        if self.ultimo is None:
            raise SystemExit("fondo: el clip no tiene fotogramas")
        return self.ultimo

    def cerrar(self):
        if self.p.poll() is None:
            self.p.kill()
            self.p.wait()


class TemporalFondo(TemporalCosta):
    _cierre = TemporalLubina._cierre

    def __init__(self, datos, guion):
        super().__init__(datos, guion)
        T = self.T
        self.marcas_hoja = [0.4, 4.5] + ([T["rompia"] + 1.0] if "rompia" in T else []) + [
            (T["video"] + T["mapa"]) / 2, T["mapa"] + 2.5, T["aviso"] + 1.0, T["final"] + 1.0]
        # Un lector por vídeo propio, cada uno en su tramo (t relativo a su `desde`).
        self.clips = [(c, Clip(os.path.join(comun.AQUI, c["ruta"]), c["recorte"], VIDEO_H, c.get("inicio", 0)))
                      for c in guion["clips"]]
        self.panel = self._panel()

    def caja_en(self, t):
        return self.norte, 0.0  # toda la costa norte, sin acercamiento

    # --- piezas fijas ----------------------------------------------------------
    def _panel(self):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle([24, PANEL[0], W - 24, PANEL[1]], radius=24, fill=comun.NAVY + (240,))
        l1, l2, l3 = self.g["textos"]["panel"]
        a, b = (l1.split(" · frente") + [""])[:2]
        d.text((56, PANEL[0] + 44), a, font=self.f("negrita", 34), fill=comun.CREMA, anchor="lm")
        d.text((56, PANEL[0] + 86), f"frente{b}" if b else "", font=self.f("negrita", 34), fill=comun.CREMA, anchor="lm")
        d.text((56, PANEL[0] + 158), l2, font=self.f("titulo", 80), fill=ORO, anchor="lm")
        d.text((56, PANEL[0] + 214), l3, font=self.f("normal", 30), fill=(205, 212, 230), anchor="lm")
        return im

    # --- bandas de arriba ---------------------------------------------------------
    def banda_gancho(self, t):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        late = 1.0 + 0.04 * (0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.3))
        fp, lp = video.bloque(d, self.g["pregunta"], self.L["titulo"], int(104 * late), W - 70, 1)
        d.text((W / 2, 150), lp[0], font=fp, fill=ORO, anchor="mm")
        fc, lc = video.bloque(d, self.g["cifraGancho"], self.L["titulo"], 80, W - 80, 1)
        d.text((W / 2, 320), lc[0], font=fc, fill=comun.CREMA, anchor="mm")
        return im

    def banda_rompia(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fp, lp = video.bloque(d, tx["rompia"], self.L["titulo"], 84, W - 90, 2)
        video.texto_centrado(d, lp, fp, 150, comun.CREMA)
        fs, ls = video.bloque(d, tx["rompiaSub"], self.L["negrita"], 46, W - 80, 1)
        d.text((W / 2, 345), ls[0], font=fs, fill=ORO, anchor="mm")
        return im

    def banda_tercero(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        fp, lp = video.bloque(d, self.g["textos"]["tercero"], self.L["titulo"], 96, W - 90, 1)
        d.text((W / 2, 200), lp[0], font=fp, fill=comun.CREMA, anchor="mm")
        return im

    def banda_fondo(self, fi):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fs, ls = video.bloque(d, tx["fondo"], self.L["negrita"], 54, W - 80, 1)
        d.text((W / 2, 70), ls[0], font=fs, fill=comun.CREMA, anchor="mm")
        ph = self.g["periodoHora"]
        p = ph[min(len(ph) - 1, int(round(fi)))]
        if p is not None:
            d.text((W / 2, 215), f"{p} s", font=self.f("titulo", 170), fill=ORO, anchor="mm", stroke_width=3, stroke_fill=(5, 10, 30))
        mv = self.g["maxVista"]
        val = self.ola_en(mv, fi)
        d.text((W / 2, 362), f"{tx['fondoSub']} · olas de {num_es(val)} m mar adentro", font=self.f("negrita", 40), fill=comun.CREMA, anchor="mm")
        return im

    def banda_aviso(self, t):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fp, lp = video.bloque(d, tx["aviso"], self.L["titulo"], 76, W - 70, 2)
        video.texto_centrado(d, lp, fp, 150, comun.CREMA)
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.4)
        col = tuple(int(a + (b - a) * late) for a, b in zip(ROJO_CLARO, (255, 200, 170)))
        fs, ls = video.bloque(d, tx["avisoSub"], self.L["negrita"], 58, W - 80, 1)
        d.text((W / 2, 345), ls[0], font=fs, fill=col, anchor="mm")
        return im

    # --- encima del mapa -------------------------------------------------------------
    ola_en = staticmethod(TemporalLubina.ola_en)

    def ciudades_fondo(self, im, caja, fi):
        d = ImageDraw.Draw(im, "RGBA")
        fn, fv = self.f("negrita", 32), self.f("titulo", 34)
        ys = [self.a_pixel(caja, c["lon"], c["lat"])[1] for c in self.g["ciudades"]]
        y_costa, y_mar = max(ys), min(ys)
        etiquetas = []
        for c in self.g["ciudades"]:
            x, y = self.a_pixel(caja, c["lon"], c["lat"])
            if not (0 <= x <= W and Y0 <= y <= comun.VISIBLE_Y[1]):
                continue
            ola = self.ola_en(c["ola"], fi)
            per = c["periodo"][min(len(c["periodo"]) - 1, int(round(fi)))] if c["periodo"] else None
            l1, l2 = c["nombre"], f"{num_es(ola)} m · {round(per)} s" if per is not None else f"{num_es(ola)} m"
            tw = max(d.textlength(l1, font=fn), d.textlength(l2, font=fv), 150) + 24
            th = 88
            e = c["etiqueta"]
            ax = x + e.get("dx", 0)
            bx0 = ax if e["ancla"] == "l" else ax - tw if e["ancla"] == "r" else ax - tw / 2
            bx0 = min(max(bx0, 12), W - 12 - tw)
            fila = e.get("fila", 0)
            by0 = min(y_costa + 40, comun.VISIBLE_Y[1] - th) if fila >= 0 else y_mar - 70 - th - 100 * (-fila - 1)
            largo = per is not None and per >= 16
            etiquetas.append((x, y, bx0, by0, tw, th, l1, l2, largo))
        for x, y, bx0, by0, tw, th, *_ in etiquetas:
            ancla_y = by0 + 4 if by0 > y else by0 + th - 4
            d.line([(x, y), (bx0 + tw / 2, ancla_y)], fill=BLANCO + (220,), width=3)
        for x, y, *_ in etiquetas:
            d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=BLANCO + (255,), outline=(10, 14, 30, 255), width=3)
        for x, y, bx0, by0, tw, th, l1, l2, largo in etiquetas:
            d.rounded_rectangle([bx0, by0, bx0 + tw, by0 + th], radius=16, fill=(10, 16, 40, 230), outline=(ORO if largo else BLANCO) + (255,), width=3)
            d.text((bx0 + tw / 2, by0 + 26), l1, font=fn, fill=BLANCO, anchor="mm")
            d.text((bx0 + tw / 2, by0 + 64), l2, font=fv, fill=ORO if largo else comun.CREMA, anchor="mm")

    def clip_en(self, t):
        for c, lector in self.clips:
            if c["desde"] <= t < c["hasta"] or c is self.clips[-1][0]:
                return c, lector

    def pastilla_video(self, d, txt):
        fd = self.f("negrita", 44)
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([36, Y0 + 28, 36 + ancho + 48, Y0 + 108], radius=24, fill=comun.NAVY + (220,))
        d.text((60, Y0 + 68), txt, font=fd, fill=comun.CREMA, anchor="lm")

    # --- fotogramas --------------------------------------------------------------------
    def cuadro_video(self, t):
        T = self.T
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        c, lector = self.clip_en(t)
        im.paste(lector.en(t - c["desde"]), (0, Y0))
        d = ImageDraw.Draw(im, "RGBA")
        self.pastilla_video(d, c["etiqueta"])
        im.alpha_composite(self.panel)
        video.dibujar_sellos(im, self.L, self.g, t)
        video.dibujar_compartir(im, self.L, self.g, t, y=Y0 + 130)
        if t < T["gancho"]:
            banda = self.banda_gancho(t)
        elif "rompia" in T and t >= T["rompia"]:
            banda = self.banda_tercero()
        else:
            banda = self.banda_rompia()
        im.paste(banda, (0, 0))
        return im.convert("RGB")

    def cuadro_mapa(self, t):
        T = self.T
        fi = min(self.reloj(t), self.n - 1)
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(self.capa(fi), (0, Y0))
        self.ciudades_fondo(im, self.norte, fi)
        im.alpha_composite(self.fijo_leyenda)
        d = ImageDraw.Draw(im, "RGBA")
        self.pastilla_reloj(d, fi)
        video.dibujar_sellos(im, self.L, self.g, t)
        im.paste(self.banda_aviso(t) if t >= T["aviso"] else self.banda_fondo(fi), (0, 0))
        return im.convert("RGB")

    def fotograma(self, t):
        T = self.T
        if t >= T["final"]:
            return self.cierre
        if t < T["video"]:
            return self.cuadro_video(t)
        mapa = self.cuadro_mapa(t)
        if t >= T["mapa"]:
            for _, lector in self.clips:
                lector.cerrar()  # ya no hacen falta los vídeos
        if t < T["mapa"]:
            u = (t - T["video"]) / (T["mapa"] - T["video"])
            return Image.blend(self.cuadro_video(t), mapa, u * u * (3 - 2 * u))
        return mapa
