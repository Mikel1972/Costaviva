"""Vídeo de «Después de la tormenta, el miércoles es día de lubina» (v4, 2026-12-20).

v2: Mikel vio la v1 (mucho mapa con números que cambian) y pidió tiempo para
leer, zoom en UNA boca de río y un solo mensaje. v4 (lo que le dijo un amigo
pescador): el agua turbia en TODA la costa norte, cuánto sube el índice con
el agua algo turbia y a qué especies les va bien o mal; música de salir a
pescar (musica.py, estilo «pesca»). Tramos (TRAMOS_LUBINA, formatos/temporal.mjs):

  0 - video      vídeo propio de Plentzia (temporal/clips/, sin metadatos ni
                 personas; sin sello, solo «Vídeo: lugar, fecha») con la frase
                 entera desde el fotograma 0 (en la banda hasta `gancho`).
  video-costa    la costa norte entera con la turbidez MEDIDA por satélite de
                 UN día (nubes en gris, fuera de la imagen en azul oscuro) y
                 cada boca de río: oro = agua turbia, ámbar = algo turbia,
                 blanco = limpia, gris = nubes. «DATOS REALES».
  costa-zoom     la cámara baja a UNA boca (la del acercamiento, mismo día).
  zoom-rio       «AGUA TURBIA» junto a la boca, «agua limpia» mar adentro; de
                 `porque` a `rio`, «Río X, en pueblo / Ahí busca la lubina».
  rio-especies   cartel del índice de pesca de Costaviva en un spot real:
                 agua limpia → algo turbia por especie, con su flecha (sin sello:
                 es una cuenta de Costaviva, no una medida ni la previsión).
  especies-final el día bueno: dos pueblos en una tarjeta, ola PREVISTA mar
                 adentro (IBI; «PREVISIÓN OFICIAL»), mapa quieto en una hora.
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
FUERA = (22, 32, 58)       # mar fuera de la imagen del satélite
AZUL_BAJA = (150, 200, 255)
AMBAR = (240, 172, 80)


class TemporalLubina(TemporalCosta):
    def __init__(self, datos, guion):
        super().__init__(datos, guion)
        from temporal.fondo import Clip  # (fondo.py importa este módulo)
        T = self.T
        self.musica_estilo = guion.get("musica")
        self.marcas_hoja = [0.4, 4.2, 8.0, (T["rio"] + T["especies"]) / 2 + 1.5, T["especies"] + 2.0, T["final"] + 1.0]
        g = guion
        d = np.load(datos, allow_pickle=False)
        rio = g["rio"]
        fechas = [str(f) for f in d["spm_fechas"]]
        assert fechas[rio["indice"]] == rio["fecha"] == g["costa"]["fecha"], "la imagen del satélite y el guion no casan"
        campo = d["spm"][rio["indice"]].astype(np.float32)
        ok = np.isfinite(campo)
        self.spm_log = video.rellenar_tierra(np.where(ok, np.log10(np.clip(campo, 0.05, 50)), np.nan).astype(np.float32), vueltas=60)
        self.spm_log = np.nan_to_num(self.spm_log, nan=float(np.nanmin(self.spm_log)) if np.isfinite(self.spm_log).any() else 0.0)
        self.spm_ok = ok.astype(np.float32)
        self.spm_lats, self.spm_lons = d["spm_lats"], d["spm_lons"]
        self.lut_spm = comun.tabla_colores(paleta="turbia")
        self.esc_spm = g["turbidez"]["escala"]
        self.caja_rio = tuple(float(x) for x in rio["caja"])
        self.leyenda_spm = self._leyenda_spm()
        self.resplandor_oro = self._resplandor_oro()
        c = g["clip"]
        self.clip = Clip(os.path.join(comun.AQUI, c["ruta"]), c["recorte"], H - Y0, c.get("inicio", 0))
        self.hora_tarjetas = float(g["reloj"][0][1])
        self._costa_cache = None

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
        """Toda la costa norte hasta `costa`; de `costa` a `zoom`, la cámara baja a la boca del río."""
        T = self.T
        if t < T["costa"]:
            return self.norte, 0.0
        u = suave((t - T["costa"]) / (T["zoom"] - T["costa"]))
        if u >= 1.0:
            return self.caja_rio, 1.0
        return self._entre(self.norte, self.caja_rio, u), max(u, 1e-3)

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
        v = self.preparar_vista(caja, 0.0 if u == 0 else (0.5 if u < 1 else 1.0))
        rej = video.Rejilla(caja, self.spm_lats, self.spm_lons)
        lg = rej.ampliar(self.spm_log)
        okv = rej.ampliar(self.spm_ok)
        idx = np.clip(((lg - self.esc_spm[0]) / (self.esc_spm[1] - self.esc_spm[0]) * (len(self.lut_spm) - 1)).astype(np.int32), 0, len(self.lut_spm) - 1)
        rgb = self.lut_spm[idx].astype(np.float32)
        ok = np.clip((okv - 0.15) / 0.7, 0, 1)[..., None]
        rgb = rgb * ok + np.array(NUBES, np.float32) * (1 - ok)  # nubes: sin dato (gris, que no parezca tierra)
        # Fuera de la imagen del satélite: mar oscuro (no son nubes).
        lon0, lat0, lon1, lat1 = caja
        lons = lon0 + (np.arange(W) + 0.5) / W * (lon1 - lon0)
        lats = lat1 - (np.arange(MH) + 0.5) / MH * (lat1 - lat0)
        sl, so = self.spm_lats, self.spm_lons
        dentro = ((lats[:, None] <= sl.max()) & (lats[:, None] >= sl.min()) & (lons[None, :] >= so.min()) & (lons[None, :] <= so.max()))[..., None]
        rgb = np.where(dentro, rgb, np.array(FUERA, np.float32))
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

    def banda_dos(self, l1, l2, f1=("negrita", 64), f2=("titulo", 100), c2=ORO):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        a, s1 = video.bloque(d, l1, self.L[f1[0]], f1[1], W - 70, 1)
        d.text((W / 2, 130), s1[0], font=a, fill=comun.CREMA, anchor="mm")
        b, s2 = video.bloque(d, l2, self.L[f2[0]], f2[1], W - 70, 1)
        d.text((W / 2, 280), s2[0], font=b, fill=c2, anchor="mm")
        return im

    def banda_dia(self):
        im = Image.new("RGB", (W, Y0), comun.NAVY)
        d = ImageDraw.Draw(im)
        tx = self.g["textos"]
        fp, lp = video.bloque(d, tx["dia"], self.L["titulo"], 140, W - 70, 1)
        d.text((W / 2, 160), lp[0], font=fp, fill=ORO, anchor="mm")
        fs, ls = video.bloque(d, tx["diaSub"], self.L["titulo"], 80, W - 90, 1)
        d.text((W / 2, 318), ls[0], font=fs, fill=comun.CREMA, anchor="mm")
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

    def bocas_costa(self, im, caja, alfa):
        """Cada boca de río de la imagen del día: oro = agua turbia, blanco = limpia, gris = nubes."""
        if alfa <= 0:
            return
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        fn = self.f("negrita", 30)
        a = int(255 * alfa)
        puestos = []
        rios = sorted(self.g["costa"]["rios"], key=lambda r: {"turbia": 0, "algo": 1, "limpia": 2, "nubes": 3}[r["estado"]])
        for k, r in enumerate(rios):
            x, y = self.a_pixel(caja, r["lon"], r["lat"])
            if r["estado"] == "turbia":
                g = self.resplandor_oro.resize((90, 90), Image.BILINEAR)
                capa.alpha_composite(g, (int(x - 45), int(y - 45)))
                d.ellipse([x - 11, y - 11, x + 11, y + 11], fill=ORO + (a,), outline=SOMBRA + (a,), width=3)
            elif r["estado"] == "algo":
                d.ellipse([x - 9, y - 9, x + 9, y + 9], fill=AMBAR + (a,), outline=SOMBRA + (a,), width=3)
            elif r["estado"] == "limpia":
                d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=BLANCO + (a,), outline=SOMBRA + (a,), width=3)
            else:
                d.ellipse([x - 8, y - 8, x + 8, y + 8], outline=NUBES + (a,), width=4)
            # Nombre solo si no pisa a otro ya puesto (Besaya y Pas están a 6 km).
            arriba = len(puestos) % 2 == 0
            ty = y - 44 if arriba else y + 44
            if r["estado"] != "nubes" and all(abs(x - px) > 115 or abs(ty - py) > 40 for px, py in puestos):
                x = min(max(x, 20 + d.textlength(r["nombre"], font=fn) / 2), W - 20 - d.textlength(r["nombre"], font=fn) / 2)
                d.text((x, ty), r["nombre"], font=fn, fill={"turbia": ORO, "algo": AMBAR}.get(r["estado"], BLANCO) + (a,), anchor="mm",
                       stroke_width=5, stroke_fill=SOMBRA + (a,))
                puestos.append((x, ty))
        im.alpha_composite(capa)

    def rotulos_rio(self, im, caja, t):
        """«AGUA TURBIA» junto a la boca, «agua limpia» mar adentro y el nombre del río en tierra."""
        T = self.T
        tx = self.g["textos"]
        rio = self.g["rio"]
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        a1 = self._alfa(t, T["zoom"])
        if a1 > 0:
            x, y = self.punto_turbio(caja, rio)
            late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.1)
            r = 46 + 10 * late
            d.ellipse([x - r, y - r, x + r, y + r], outline=ORO + (int(255 * a1),), width=7)
            ft = self.f("titulo", 76)
            ty = y - 190
            d.line([(x, y - r), (x, ty + 52)], fill=ORO + (int(255 * a1),), width=5)
            d.text((min(max(x, 330), W - 330), ty), tx["turbia"], font=ft, fill=ORO + (int(255 * a1),), anchor="mm",
                   stroke_width=8, stroke_fill=SOMBRA + (int(255 * a1),))
            bx, by = self.a_pixel(caja, rio["lon"], rio["lat"])
            fr = self.f("negrita", 44)
            d.text((bx, by + 92), f"Río {rio['nombre']}", font=fr, fill=BLANCO + (int(255 * a1),), anchor="mm",
                   stroke_width=6, stroke_fill=SOMBRA + (int(255 * a1),))
        a2 = self._alfa(t, T["zoom"] + 0.4)
        if a2 > 0:
            x, y = self.a_pixel(caja, rio["limpia"]["lon"], rio["limpia"]["lat"])
            d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=BLANCO + (int(255 * a2),), outline=SOMBRA + (int(255 * a2),), width=4)
            fl = self.f("titulo", 68)
            d.text((x + 34, y), tx["limpia"], font=fl, fill=BLANCO + (int(255 * a2),), anchor="lm",
                   stroke_width=8, stroke_fill=SOMBRA + (int(255 * a2),))
        im.alpha_composite(capa)

    def punto_turbio(self, caja, rio):
        """El rótulo «AGUA TURBIA» va al píxel de mar más turbio cerca de la celda más turbia (la
        máscara de costa es más gruesa que el satélite: la celda puede caer en «tierra»)."""
        x, y = self.a_pixel(caja, rio["tomada"]["lon"], rio["tomada"]["lat"])
        if caja != self.caja_rio:
            return x, y
        if getattr(self, "_punto_turbio", None) is None:
            v = self.preparar_vista(caja, 1.0)
            lg = video.Rejilla(caja, self.spm_lats, self.spm_lons).ampliar(self.spm_log)
            okv = video.Rejilla(caja, self.spm_lats, self.spm_lons).ampliar(self.spm_ok)
            yy, xx = np.mgrid[0:MH, 0:W]
            cerca = np.hypot(xx - x, yy - (y - Y0)) <= 380
            mar = (v["tierra"][..., 0] < 0.3) & (okv > 0.7) & cerca & (yy > 120)
            if mar.any():
                j = np.argmax(np.where(mar, lg, -np.inf))
                self._punto_turbio = (float(xx.flat[j]), float(yy.flat[j] + Y0))
            else:
                self._punto_turbio = (x, y)
        return self._punto_turbio

    @staticmethod
    def flecha(d, x, y, sube, col, tam=26):
        """Triángulo ⬆/⬇ dibujado (los emojis no están en las fuentes)."""
        if sube is None:
            d.rectangle([x - tam * 0.7, y - 5, x + tam * 0.7, y + 5], fill=col)
            return
        s = -1 if sube else 1
        d.polygon([(x - tam, y - s * tam * 0.55), (x + tam, y - s * tam * 0.55), (x, y + s * tam * 0.75)], fill=col)

    def cartel_indice(self, t):
        """Índice de pesca de Costaviva en el spot: agua limpia → algo turbia, por especie."""
        T = self.T
        tx = self.g["textos"]
        ix = self.g["indice"]
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        d = ImageDraw.Draw(im, "RGBA")
        # Fondo: degradado suave de navy a cobalto.
        for k in range(Y0, H, 8):
            u = (k - Y0) / (H - Y0)
            col = tuple(int(a + (b - a) * u * 0.6) for a, b in zip(comun.NAVY, comun.COBALTO))
            d.rectangle([0, k, W, k + 8], fill=col + (255,))
        ft, lt = video.bloque(d, tx["indiceTitulo"], self.L["negrita"], 46, W - 80, 1)
        d.text((W / 2, Y0 + 80), lt[0], font=ft, fill=comun.CREMA, anchor="mm")
        xl, xt = 640, 900
        fh = self.f("negrita", 36)
        d.text((xl, Y0 + 175), tx["indiceColumnas"][0], font=fh, fill=(205, 212, 230), anchor="mm")
        d.text((xt, Y0 + 175), tx["indiceColumnas"][1], font=fh, fill=ORO, anchor="mm")
        y = Y0 + 300
        for k, fila in enumerate(ix["filas"]):
            a = self._alfa(t, T["rio"] + 0.25 + 0.45 * k, 0.3)
            if a <= 0:
                y += 170
                continue
            capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            c = ImageDraw.Draw(capa, "RGBA")
            es_lubina = fila["id"] == "lubina"
            if es_lubina:
                c.rounded_rectangle([40, y - 75, W - 40, y + 75], radius=28, fill=(120, 84, 10, 200), outline=ORO + (255,), width=5)
            sube = True if fila["flecha"] == "sube" else False if fila["flecha"] == "baja" else None
            col = ORO if sube else AZUL_BAJA if sube is False else comun.CREMA
            c.text((80, y), fila["nombre"], font=self.f("titulo", 84 if es_lubina else 72), fill=comun.CREMA, anchor="lm")
            c.text((xl, y), str(fila["limpia"]), font=self.f("titulo", 80), fill=(215, 222, 238), anchor="mm")
            xm = (xl + xt) / 2  # flecha dibujada (la «→» no está en las letras)
            c.line([(xm - 26, y), (xm + 14, y)], fill=(215, 222, 238), width=6)
            c.polygon([(xm + 26, y), (xm + 8, y - 14), (xm + 8, y + 14)], fill=(215, 222, 238))
            c.text((xt, y), str(fila["turbia"]), font=self.f("titulo", 100 if es_lubina else 88), fill=col, anchor="mm")
            self.flecha(c, W - 85, y, sube, col)
            if a < 1:
                capa.putalpha(capa.getchannel("A").point(lambda v: int(v * a)))
            im.alpha_composite(capa)
            y += 170
        a = self._alfa(t, T["rio"] + 0.25 + 0.45 * len(ix["filas"]) + 0.2, 0.3)
        if a > 0:
            capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            c = ImageDraw.Draw(capa, "RGBA")
            txt = tx["muyTurbia"]
            fm, _ = video.bloque(c, txt, self.L["titulo"], 66, W - 180, 1)  # cabe con su flecha
            ancho = c.textlength(txt, font=fm)
            x0 = (W - ancho - 70) / 2
            c.text((x0, y + 10), txt, font=fm, fill=AZUL_BAJA, anchor="lm")
            self.flecha(c, x0 + ancho + 45, y + 10, False, AZUL_BAJA)
            capa.putalpha(capa.getchannel("A").point(lambda v: int(v * a)))
            im.alpha_composite(capa)
        fp = self.f("normal", 30)
        _, lp = video.bloque(d, tx["indicePie"], self.L["normal"], 30, W - 120, 2)
        for k, l in enumerate(lp):
            d.text((W / 2, 1745 + k * 40), l, font=fp, fill=(205, 212, 230), anchor="mm")
        return im

    def tarjeta_dia(self, im, t):
        """Los pueblos del día bueno, juntos en una tarjeta, con su sitio encendido."""
        late = 0.5 + 0.5 * math.sin(t * 2 * math.pi * 1.4)
        s = 0.9 + 0.4 * late
        d = ImageDraw.Draw(im, "RGBA")
        tj = self.g["tarjetas"]
        y0 = 1290
        alto = 110 * len(tj) + 110
        for c in tj:
            x, y = self.a_pixel(self.norte, c["lon"], c["lat"])
            gl = self.resplandor_oro.resize((int(220 * s), int(220 * s)), Image.BILINEAR)
            im.alpha_composite(gl, (int(x - gl.width / 2), int(y - gl.height / 2)))
            d.line([(x, y + 14), (x, y0)], fill=ORO + (255,), width=5)
            d.ellipse([x - 14, y - 14, x + 14, y + 14], fill=ORO + (255,), outline=SOMBRA + (255,), width=4)
        d.rounded_rectangle([48, y0, W - 48, y0 + alto], radius=30, fill=(10, 16, 40, 240), outline=ORO + (255,), width=5)
        for k, c in enumerate(tj):
            yy = y0 + 70 + 110 * k
            d.text((100, yy), c["nombre"], font=self.f("titulo", 92), fill=comun.CREMA, anchor="lm")
            d.text((W - 100, yy), c["olaTexto"], font=self.f("titulo", 96), fill=ORO, anchor="rm")
        d.text((W / 2, y0 + alto - 52), self.g["textos"]["diaPie"], font=self.f("negrita", 52), fill=comun.CREMA, anchor="mm")
        fc = self.f("normal", 24)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((W / 2, 1760 + i * 32), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")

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
        T = self.T
        caja, u = self.caja_spm(t)
        if u == 0:
            if self._costa_cache is None:
                self._costa_cache = self.capa_spm(caja, 0.0)
            mapa = self._costa_cache
        else:
            mapa = self.capa_spm(caja, u)
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(mapa, (0, Y0))
        im.alpha_composite(self.leyenda_spm)
        self.bocas_costa(im, caja, 1.0 - suave((t - T["costa"]) / 0.4) if t >= T["costa"] else self._alfa(t, T["video"] + 0.2))
        self.rotulos_rio(im, caja, t)
        self.pastilla(ImageDraw.Draw(im, "RGBA"), self.g["textos"]["turbiaFecha"])
        return im

    def cuadro_olas(self, t):
        im = Image.new("RGBA", (W, H), comun.NAVY + (255,))
        im.paste(self.capa(self.hora_tarjetas), (0, Y0))
        self.tarjeta_dia(im, t)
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
            im = Image.blend(self.cuadro_spm(t), self.cartel_indice(t), u)
        elif t < T["especies"] - f:
            im = self.cartel_indice(t)
        elif t < T["especies"] + f:
            u = suave((t - (T["especies"] - f)) / (2 * f))
            im = Image.blend(self.cartel_indice(t), self.cuadro_olas(t), u)
        else:
            im = self.cuadro_olas(t)
        if t >= T["video"] + f:
            self.clip.cerrar()  # ya no hace falta el vídeo
        video.dibujar_sellos(im, self.L, self.g, t)
        video.dibujar_compartir(im, self.L, self.g, t, y=Y0 + 250)
        tx = self.g["textos"]
        if t < T["gancho"]:
            banda = self.banda_gancho()
        elif t < T["porque"]:
            banda = self.banda_dos(*tx["porque"])
        elif t < T["rio"]:
            banda = self.banda_dos(tx["rio"], tx["rioSub"], f1=("titulo", 100), f2=("titulo", 84))
        elif t < T["especies"]:
            banda = self.banda_dos(*tx["especies"], f1=("titulo", 84), f2=("titulo", 80))
        else:
            banda = self.banda_dia()
        im.paste(banda, (0, 0))
        return im.convert("RGB")

    def antes(self):
        self.mover_vista(self.preparar_vista(self.norte, 0.0))
        for _ in range(30):
            self.capa(self.hora_tarjetas)  # estelas ya visibles cuando llegan las tarjetas
