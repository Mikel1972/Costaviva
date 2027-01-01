"""Montaje común de los reels de datos (1080x1920, 30 fps, 16,5 s).

Cada formato pone su mapa (`capa(fi)`: RGB del mar, del alto del mapa) y su
guion (formatos/<id>.mjs, con todos los textos ya formateados); esto pone lo
demás, igual en todos para que se reconozcan:

  0-3 s     la pregunta arriba y, debajo, la cifra más llamativa (la
            respuesta o `cifraGancho`); el mapa ya se mueve desde el primer fotograma
  3-11,5 s  `etiquetaValor` + la cifra del paso, que va cambiando
  11,5-14,5 la respuesta con las cifras (y, si toca, puntos marcados)
  14,5-16,5 cierre de 2 s: «Mándaselo a quien pesca contigo» + costaviva.org
            (2 s como mucho desde el 17/12: lo comprueba revision.mjs;
            `cierreSegundos` del guion lo puede cambiar)

Gancho con título (`subtitulo` en el guion, 17/12, faros): título grande
arriba y, debajo, un subtítulo corto en lugar de la cifra.

Tierra y costa de la máscara GEBCO de la zona; pueblos, leyenda y créditos en
la parte que no tapa Instagram. Música propia (musica.py).
"""
import os
import subprocess
import tempfile

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import comun
import musica
import sellos

W, H, FPS = comun.W, comun.H, comun.FPS
Y0, MH = comun.MAP_Y0, comun.MAP_H
T_PREGUNTA, T_ANIM, T_RESPUESTA, T_FIN = 3.0, 11.5, 14.5, 16.5
BANDA = Y0


def rellenar_tierra(a, vueltas=30):
    """Extiende el mar hacia tierra para que al ampliar no salga un halo oscuro."""
    a = a.copy()
    m = np.isfinite(a)
    for _ in range(vueltas):
        if m.all():
            break
        v = np.where(m, a, 0.0)
        w = m.astype(np.float32)
        sv = np.zeros_like(v)
        sw = np.zeros_like(w)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                sv += np.roll(np.roll(v, dy, 0), dx, 1)
                sw += np.roll(np.roll(w, dy, 0), dx, 1)
        nuevo = (~m) & (sw > 0)
        a[nuevo] = sv[nuevo] / sw[nuevo]
        m |= nuevo
    a[~m] = np.nanmean(a) if np.isfinite(a).any() else 0.0
    return a


def envolver(d, texto, fuente, ancho):
    lineas, actual = [], ""
    for p in texto.split(" "):
        prueba = f"{actual} {p}".strip()
        if d.textlength(prueba, font=fuente) <= ancho or not actual:
            actual = prueba
        else:
            lineas.append(actual)
            actual = p
    if actual:
        lineas.append(actual)
    return lineas


def bloque(d, texto, ruta_fuente, tam, ancho, max_lineas):
    """Fuente y líneas que caben (baja el tamaño si hace falta)."""
    while True:
        f = ImageFont.truetype(ruta_fuente, tam)
        ls = envolver(d, texto, f, ancho)
        if len(ls) <= max_lineas or tam <= 40:
            return f, ls
        tam -= 4


def texto_centrado(d, lineas, f, y_centro, color, interlineado=1.12):
    alto = f.size * interlineado
    y = y_centro - alto * len(lineas) / 2 + alto / 2
    for l in lineas:
        d.text((W / 2, y), l.replace("\u00a0", " "), font=f, fill=color, anchor="mm")
        y += alto


def _imagen_sello(L, sello):
    """Sello «PREVISIÓN OFICIAL» / «DATOS REALES» (2026-12-19, Mikel) en dos
    líneas, como imagen RGBA. Antena dibujada: el emoji 📡 no está en las
    fuentes. Con `panel` (pantalla partida) la segunda línea dice de qué panel."""
    f1 = ImageFont.truetype(L["negrita"], 38)
    f2 = ImageFont.truetype(L["negrita"], 30)
    linea2 = f"{sello['panel']}: {sello['fuente']}" if sello.get("panel") else sello["fuente"]
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    a1, a2 = m.textlength(sello["titulo"], font=f1), m.textlength(linea2, font=f2)
    ic = 56
    ancho, alto = int(ic + max(a1, a2) + 44), 104
    im = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(im, "RGBA")
    color = comun.OCRE if sello["tipo"] == "prevision" else (120, 220, 160)
    d.rounded_rectangle([0, 0, ancho, alto], radius=22, fill=comun.NAVY + (235,), outline=color + (255,), width=3)
    # Antena parabólica mirando arriba a la derecha, con su pie y dos ondas.
    cx, cy = 36, 62
    d.polygon([(cx - 4, cy), (cx - 16, cy + 30), (cx + 10, cy + 30)], fill=color)
    d.pieslice([cx - 22, cy - 22, cx + 22, cy + 22], 45, 225, fill=color)
    d.line([cx, cy, cx + 14, cy - 14], fill=color, width=4)
    for r in (10, 20):
        d.arc([cx + 12 - r, cy - 16 - r, cx + 12 + r, cy - 16 + r], 270, 360, fill=color, width=4)
    tx = 22 + ic
    d.text((tx, 34), sello["titulo"], font=f1, fill=color, anchor="lm")
    d.text((tx, 76), linea2, font=f2, fill=comun.CREMA, anchor="lm")
    return im


_CACHE_SELLOS = {}


def dibujar_sellos(im, L, g, t):
    """Pone los sellos que tocan en t (sellos.py decide cuáles, con qué
    fundido y en qué hueco). Cada tipo en su esquina fija para que el cambio
    se vea: previsión arriba a la derecha del mapa; datos reales arriba a la
    izquierda, bajo la pastilla de la fecha. Sin chocar con el gancho (banda
    de arriba) ni la escala (abajo)."""
    for s, alfa, escala, hueco in sellos.activos(g, t):
        clave = (s["tipo"], s["titulo"], s["fuente"], s.get("panel"))
        if clave not in _CACHE_SELLOS:
            _CACHE_SELLOS[clave] = _imagen_sello(L, s)
        b = _CACHE_SELLOS[clave]
        w0, h0 = b.size
        if escala != 1.0:
            b = b.resize((int(w0 * escala), int(h0 * escala)), Image.LANCZOS)
        if alfa < 1.0:
            b = b.copy()
            b.putalpha(b.getchannel("A").point(lambda v: int(v * alfa)))
        y0 = (Y0 + 28 if s["tipo"] == "prevision" else Y0 + 142) + hueco * (h0 + 14)
        if s.get("y") is not None:  # sitio pedido por el guion (p. ej. el panel de la cifra del modelo)
            y0 = s["y"]
        # Centro fijo: el latido crece desde el centro del sello.
        cx = (W - 36 - w0 / 2) if s["tipo"] == "prevision" else (36 + w0 / 2)
        cy = y0 + h0 / 2
        im.paste(b, (int(cx - b.size[0] / 2), int(cy - b.size[1] / 2)), b)


def dibujar_compartir(im, L, g, t, y=None):
    """Rótulo pequeño «Mándaselo a quien pesca contigo» con un móvil dibujado
    (el emoji 📲 no está en las fuentes), centrado bajo los sellos, solo en la
    ventana `compartir` del guion (sellos.alfa_compartir)."""
    alfa = sellos.alfa_compartir(g, t)
    if alfa <= 0:
        return
    f = ImageFont.truetype(L["negrita"], 40)
    txt = g["compartir"]["texto"]
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ic = 44
    ancho, alto = int(ic + m.textlength(txt, font=f) + 56), 76
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=38, fill=comun.NAVY + (235,), outline=comun.CREMA + (255,), width=3)
    # Móvil con una flecha saliendo.
    x0, y0 = 24, 16
    d.rounded_rectangle([x0, y0, x0 + 24, y0 + 44], radius=5, outline=comun.OCRE, width=4)
    d.line([x0 + 30, y0 + 22, x0 + 44, y0 + 22], fill=comun.OCRE, width=4)
    d.polygon([(x0 + 44, y0 + 14), (x0 + 52, y0 + 22), (x0 + 44, y0 + 30)], fill=comun.OCRE)
    d.text((24 + ic + 18, alto / 2), txt, font=f, fill=comun.CREMA, anchor="lm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    yy = (Y0 + 160) if y is None else y
    im.paste(capa, (int((W - capa.width) / 2), int(yy)), capa)


class Rejilla:
    """Paso de una rejilla lat/lon (N arriba) al mapa del vídeo."""

    def __init__(self, caja, lats, lons):
        self.lats, self.lons = lats, lons
        dlat = abs(lats[1] - lats[0])
        dlon = abs(lons[1] - lons[0])
        lon0, lat0, lon1, lat1 = caja
        x0, y0 = (lon0 - lons[0]) / dlon + 0.5, (lats[0] - lat1) / dlat + 0.5
        x1, y1 = (lon1 - lons[0]) / dlon + 0.5, (lats[0] - lat0) / dlat + 0.5
        # Si la rejilla no llega al borde de la caja, se rellena con el borde (mar lejano).
        self.pad = [int(np.ceil(max(0, -y0))), int(np.ceil(max(0, y1 - len(lats)))),
                    int(np.ceil(max(0, -x0))), int(np.ceil(max(0, x1 - len(lons))))]
        self.caja_px = (x0 + self.pad[2], y0 + self.pad[0], x1 + self.pad[2], y1 + self.pad[0])

    def ampliar(self, campo, modo=Image.BILINEAR):
        if any(self.pad):
            campo = np.pad(campo, ((self.pad[0], self.pad[1]), (self.pad[2], self.pad[3])), mode="edge")
        return np.asarray(Image.fromarray(campo.astype(np.float32), "F").resize((W, MH), modo, box=self.caja_px))


class Video:
    paleta = "sst"
    fondo_tierra = comun.CREMA

    def __init__(self, guion):
        self.g = guion
        self.z, _ = comun.zona(guion["zona"])
        self.c = comun.caja(self.z)
        self.L = comun.letras()
        self.n = guion["ventana"]["dias"]
        self.vmin, self.vmax = guion["escala"]
        self.lut = comun.tabla_colores(paleta=guion.get("paleta", self.paleta))
        m = Image.open(os.path.join(comun.AQUI, "mascaras", f"{self.z['id']}.png"))
        mf = np.asarray(m, np.float32) / 255
        a = np.clip((mf - 0.35) / 0.3, 0, 1)
        self.tierra = (a * a * (3 - 2 * a))[..., None]
        self.mar = mf < 0.5
        borde = np.asarray(m.filter(ImageFilter.GaussianBlur(1.6)), np.float32) / 255
        self.costa = (np.clip(1 - np.abs(borde - 0.5) / 0.32, 0, 1) * 0.85)[..., None]
        self.capa_fija = self._capa_fija()
        self.cierre = self._cierre()
        self.banda = {}
        # Cierre más corto si el guion lo pide (lecciones de los reels: 2 s como mucho).
        self.t_fin = T_RESPUESTA + float(guion["cierreSegundos"]) if guion.get("cierreSegundos") else T_FIN

    def etiqueta_escala(self, v):
        """Texto de cada marca de la leyenda (los formatos en escala log lo cambian)."""
        return f"{v:g}" if self.g["idioma"] == "en" else f"{v:g}".replace(".", ",")

    def colorear(self, campo):
        idx = np.clip(((campo - self.vmin) / (self.vmax - self.vmin) * (len(self.lut) - 1)).astype(np.int32), 0, len(self.lut) - 1)
        return self.lut[idx]

    # Lo pone cada formato: RGB float (MH, W, 3) del mar en el paso fraccionario fi.
    def capa(self, fi):
        raise NotImplementedError

    # --- piezas fijas -----------------------------------------------------
    def _capa_fija(self):
        im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        fl = ImageFont.truetype(self.L["negrita"], 36)
        for nombre, lon, lat, lado in self.z["lugares"]:
            x, y = comun.a_pixel(self.c, lon, lat)
            if not comun.visible(x, y):
                continue
            d.ellipse([x - 8, y - 8, x + 8, y + 8], fill=comun.NAVY + (255,), outline=comun.CREMA + (255,), width=3)
            pos = (x + 18, y) if lado == "d" else (x - 18, y)
            d.text(pos, nombre, font=fl, fill=comun.NAVY + (255,), anchor="lm" if lado == "d" else "rm",
                   stroke_width=5, stroke_fill=comun.CREMA + (235,))
        # Leyenda y créditos sobre una placa, por encima de la zona que tapa Instagram.
        x0, x1, yb, hb = 190, 890, 1494, 24
        d.rounded_rectangle([60, 1436, W - 60, 1628], radius=22, fill=comun.NAVY + (215,))
        barra = self.lut[np.clip(np.linspace(0, len(self.lut) - 1, x1 - x0).astype(int), 0, len(self.lut) - 1)]
        im.paste(Image.fromarray(np.repeat(barra[None], hb, 0).astype(np.uint8)), (x0, yb))
        ft = ImageFont.truetype(self.L["negrita"], 30)
        span = self.vmax - self.vmin
        paso = next(p for p in (0.5, 1, 2, 5, 10) if span / p <= 8)
        v = np.ceil(self.vmin / paso) * paso
        while v <= self.vmax + 1e-6:
            x = x0 + (v - self.vmin) / span * (x1 - x0)
            d.line([x, yb + hb, x, yb + hb + 8], fill=comun.CREMA + (255,), width=2)
            etiqueta = self.etiqueta_escala(v)
            d.text((x, yb - 8), etiqueta, font=ft, fill=comun.CREMA + (255,), anchor="md")
            v += paso
        d.text((x1 + 14, yb + hb / 2), self.g.get("unidad", "°C"), font=ft, fill=comun.CREMA + (255,), anchor="lm")
        fc = ImageFont.truetype(self.L["normal"], 25)
        for i, l in enumerate(self.g["creditos"][:2]):
            d.text((W / 2, 1558 + i * 33), l, font=fc, fill=(205, 212, 230, 255), anchor="mm")
        return im

    def _cierre(self):
        im = Image.new("RGB", (W, H), comun.COBALTO)
        d = ImageDraw.Draw(im)
        c = self.g["cierre"]
        f1 = ImageFont.truetype(self.L["negrita"], 50)
        d.text((W / 2, 560), c["arriba"], font=f1, fill=comun.CREMA, anchor="mm")
        fg, ls = bloque(d, c["grande"], self.L["titulo"], 104, W - 180, 3)
        texto_centrado(d, ls, fg, 800, comun.OCRE)
        fw = ImageFont.truetype(self.L["titulo"], 84)
        d.rounded_rectangle([160, 1010, W - 160, 1150], radius=30, outline=comun.CREMA, width=5)
        d.text((W / 2, 1080), c["web"], font=fw, fill=comun.CREMA, anchor="mm")
        d.text((W / 2, 1250), c["pie"], font=f1, fill=comun.CREMA, anchor="mm")
        return im

    def _banda(self, clave, dibujar):
        if clave not in self.banda:
            im = Image.new("RGB", (W, BANDA), comun.NAVY)
            dibujar(ImageDraw.Draw(im))
            self.banda[clave] = im
        return self.banda[clave]

    def banda_pregunta(self):
        # 2026-12-13 (curva de retención del reel vasco: la mitad se va en los
        # 5 primeros segundos): la cifra más llamativa ya en los 3 primeros,
        # debajo de la pregunta (`cifraGancho` del guion o, si no, la respuesta).
        if self.g.get("subtitulo"):
            def f(d):
                ft, ls = bloque(d, self.g["pregunta"], self.L["titulo"], 92, W - 100, 2)
                texto_centrado(d, ls, ft, 180 if len(ls) > 1 else 215, comun.CREMA)
                fs, l2 = bloque(d, self.g["subtitulo"], self.L["negrita"], 48, W - 140, 1)
                texto_centrado(d, l2, fs, 350, comun.OCRE)
            return self._banda("pregunta", f)

        def f(d):
            cifra = (self.g.get("cifraGancho") or self.g.get("respuesta") or "").replace("\u00a0", " ")
            fu, ls = bloque(d, self.g["pregunta"], self.L["titulo"], 72 if cifra else 80, W - 120, 2 if cifra else 3)
            texto_centrado(d, ls, fu, 165 if cifra else 245, comun.CREMA)
            if cifra:
                fc, lc = bloque(d, cifra, self.L["negrita"], 56, W - 120, 2)
                texto_centrado(d, lc, fc, 340, comun.OCRE)
        return self._banda("pregunta", f)

    def banda_valor(self, i):
        def f(d):
            fe = ImageFont.truetype(self.L["negrita"], 44)
            d.text((W / 2, 175), self.g["etiquetaValor"].replace("\u00a0", " "), font=fe, fill=comun.CREMA, anchor="mm")
            sub = (self.g.get("valoresSub") or [None] * (i + 1))[i]
            fv, ls = bloque(d, self.g["valoresTexto"][i], self.L["titulo"], 120 if sub else 132, W - 100, 1)
            d.text((W / 2, 280 if sub else 300), ls[0].replace("\u00a0", " "), font=fv, fill=comun.OCRE, anchor="mm")
            if sub:
                fs = ImageFont.truetype(self.L["negrita"], 44)
                d.text((W / 2, 375), sub, font=fs, fill=comun.CREMA, anchor="mm")
        return self._banda(f"valor{i}", f)

    def banda_respuesta(self):
        def f(d):
            fr, ls = bloque(d, self.g["respuesta"], self.L["titulo"], 96, W - 100, 1)
            if fr.size < 76:
                fr, ls = bloque(d, self.g["respuesta"], self.L["titulo"], 96, W - 100, 2)
            texto_centrado(d, ls, fr, 225 if len(ls) == 1 else 205, comun.OCRE)
            fs, ls2 = bloque(d, self.g["respuestaSub"], self.L["negrita"], 44, W - 120, 2)
            texto_centrado(d, ls2, fs, 350 if len(ls) == 1 else 370, comun.CREMA)
        return self._banda("respuesta", f)

    # --- fotogramas -------------------------------------------------------
    def mapa(self, fi):
        rgb = self.capa(fi)
        rgb = rgb * (1 - self.tierra) + np.array(self.fondo_tierra, np.float32) * self.tierra
        rgb = rgb * (1 - self.costa) + np.array(getattr(self, "color_costa", comun.COSTA), np.float32) * self.costa
        return Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8))

    def fotograma(self, t):
        if t >= T_RESPUESTA:
            fundido = min(1.0, (t - T_RESPUESTA) / 0.25)
            if fundido >= 1:
                return self.cierre
            return Image.blend(self.fotograma(T_RESPUESTA - 1e-3), self.cierre, fundido)
        fi = min(t / T_ANIM, 1.0) * (self.n - 1)
        i = int(round(fi))
        im = Image.new("RGB", (W, H), comun.NAVY)
        im.paste(self.mapa(fi), (0, Y0))
        im.paste(self.capa_fija, (0, 0), self.capa_fija)
        d = ImageDraw.Draw(im, "RGBA")
        # Fecha (u hora) del paso en una pastilla arriba a la izquierda del mapa.
        fd = ImageFont.truetype(self.L["negrita"], 54)
        txt = self.g["fechasTexto"][i]
        ancho = d.textlength(txt, font=fd)
        d.rounded_rectangle([40, Y0 + 30, 40 + ancho + 52, Y0 + 116], radius=24, fill=comun.NAVY + (220,))
        d.text((66, Y0 + 73), txt, font=fd, fill=comun.CREMA, anchor="lm")
        dibujar_sellos(im, self.L, self.g, t)
        marcas = self.g.get("marcadores") or []
        fijas = [m for m in marcas if m.get("siempre")]
        if fijas or (t >= T_ANIM and marcas):
            fm = ImageFont.truetype(self.L["negrita"], 40)
            for m in marcas:
                if not m.get("siempre") and t < T_ANIM:
                    continue
                a = 255 if m.get("siempre") else int(255 * min(1.0, (t - T_ANIM) / 0.4))
                x, y = comun.a_pixel(self.c, m["lon"], m["lat"])
                col = comun.OCRE if m["tipo"] != "fria" else (120, 200, 255)
                d.ellipse([x - 30, y - 30, x + 30, y + 30], outline=col + (a,), width=8)
                d.ellipse([x - 36, y - 36, x + 36, y + 36], outline=comun.NAVY + (a,), width=3)
                if m.get("texto"):
                    lado = 1 if x < W - 300 else -1
                    d.text((x + lado * 48, y), m["texto"], font=fm, fill=col + (a,), anchor="lm" if lado > 0 else "rm",
                           stroke_width=6, stroke_fill=comun.NAVY + (a,))
        if t < T_PREGUNTA:
            banda = self.banda_pregunta()
        elif t < T_ANIM:
            banda = self.banda_valor(i)
        else:
            banda = self.banda_respuesta()
        im.paste(banda, (0, 0))
        return im

    def antes(self):
        """Para formatos con partículas: calentar las estelas antes del primer fotograma."""

    def montar(self, salida, hoja_ruta, semilla=0, solo_hoja=False):
        tiempos = [k / FPS for k in range(int(round(self.t_fin * FPS)))]
        marcas = getattr(self, "marcas_hoja", None) or [0.4, 2.5, 6.0, 10.5, 13.0, 15.5]
        con_estado = getattr(self, "con_estado", False)
        if solo_hoja and not con_estado:
            tiempos = marcas
        self.antes()
        capturas = {}
        with tempfile.TemporaryDirectory() as tmp:
            mudo = os.path.join(tmp, "mudo.mp4")
            wav = os.path.join(tmp, "musica.wav")
            ff = None if solo_hoja else subprocess.Popen(
                ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
                 "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-an", "-c:v", "libx264",
                 "-profile:v", "high", "-pix_fmt", "yuv420p", "-preset", "medium", "-crf", "21",
                 "-maxrate", "3M", "-bufsize", "6M", "-movflags", "+faststart", mudo], stdin=subprocess.PIPE)
            for t in tiempos:
                im = self.fotograma(t).convert("RGB")
                for k, tm in enumerate(marcas):
                    if k not in capturas and t >= tm - 1e-9:
                        capturas[k] = im.resize((360, 640), Image.LANCZOS)
                if ff:
                    ff.stdin.write(im.tobytes())
            hoja = Image.new("RGB", (3 * 360 + 40, 2 * 640 + 30), (25, 25, 25))
            for k in range(len(marcas)):
                hoja.paste(capturas[k], (10 + (k % 3) * 370, 10 + (k // 3) * 650))
            hoja.save(hoja_ruta, quality=86)
            if not ff:
                return
            ff.stdin.close()
            if ff.wait() != 0:
                raise SystemExit("ffmpeg falló")
            # Pista propia de ACE-Step por reel (id = nombre del MP4); si no puede, la sintetizada.
            musica.guardar(wav, self.t_fin, semilla, getattr(self, "musica_estilo", None),
                           reel=os.path.splitext(os.path.basename(salida))[0],
                           animo=getattr(self, "musica_animo", None), cierre=getattr(self, "musica_cierre", 2.0))
            subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", mudo, "-i", wav, "-c:v", "copy", "-c:a", "aac",
                            "-b:a", "128k", "-ar", "44100", "-shortest", "-movflags", "+faststart", salida], check=True)
        print(f"ok {salida} {os.path.getsize(salida) / 1e6:.1f} MB, {len(tiempos) / FPS:.1f} s", flush=True)

    def reiniciar(self):
        """Formatos con estado (partículas): volver a empezar antes del vídeo."""


def argumentos():
    import argparse
    p = argparse.ArgumentParser()
    p.add_argument("--datos", required=True)
    p.add_argument("--guion", required=True)
    p.add_argument("--salida", required=True)
    p.add_argument("--hoja", required=True)
    p.add_argument("--semilla", type=int, default=0)
    p.add_argument("--solo-hoja", action="store_true", help="solo la hoja de contactos (para afinar)")
    return p.parse_args()


# --- partículas (estelas como mapped.earth; del reel del Estrecho del 2026-12-12) ---
def bilineal(a, fx, fy):
    h, w = a.shape
    fx = np.clip(fx, 0, w - 1.001)
    fy = np.clip(fy, 0, h - 1.001)
    x0 = fx.astype(int)
    y0 = fy.astype(int)
    dx = fx - x0
    dy = fy - y0
    return (a[y0, x0] * (1 - dx) * (1 - dy) + a[y0, x0 + 1] * dx * (1 - dy)
            + a[y0 + 1, x0] * (1 - dx) * dy + a[y0 + 1, x0 + 1] * dx * dy)


class Particulas:
    """Partículas en píxeles del mapa, movidas por un campo de velocidad en px/fotograma."""

    def __init__(self, mar, n, vida=(40, 90), semilla=1, decaimiento=0.9, grosor=2):
        self.mar = mar
        self.n = n
        self.vida_rango = vida
        self.decaimiento = decaimiento
        self.grosor = grosor
        self.semilla = semilla
        ys, xs = np.nonzero(mar)
        self.cand = np.stack([xs, ys], 1)
        self.reiniciar()

    def reiniciar(self):
        self.rng = np.random.default_rng(self.semilla)
        n = self.n
        self.x = np.zeros(n)
        self.y = np.zeros(n)
        self.edad = np.zeros(n)
        self.vida = np.zeros(n)
        self.nacer(np.ones(n, bool))
        self.edad[:] = self.rng.integers(0, self.vida_rango[1], n)
        self.estela = np.zeros(self.mar.shape + (3,), np.float32)

    def nacer(self, m):
        k = int(m.sum())
        if not k:
            return
        c = self.cand[self.rng.integers(0, len(self.cand), k)]
        self.x[m] = c[:, 0] + self.rng.random(k)
        self.y[m] = c[:, 1] + self.rng.random(k)
        self.edad[m] = 0
        self.vida[m] = self.rng.integers(self.vida_rango[0], self.vida_rango[1], k)

    def paso(self, u, v, color_de, subpasos=2):
        self.estela *= self.decaimiento
        img = Image.new("RGB", (self.mar.shape[1], self.mar.shape[0]))
        d = ImageDraw.Draw(img)
        x0, y0 = self.x.copy(), self.y.copy()
        for _ in range(subpasos):
            self.x += bilineal(u, self.x, self.y) / subpasos
            self.y += bilineal(v, self.x, self.y) / subpasos
        rapidez = np.hypot(self.x - x0, self.y - y0)
        col = color_de(rapidez)
        a = np.clip(np.minimum(self.edad / 6, (self.vida - self.edad) / 10), 0, 1)
        col = (col * a[:, None]).astype(int)
        for i in range(self.n):
            d.line([(x0[i], y0[i]), (self.x[i], self.y[i])], fill=tuple(col[i]), width=self.grosor)
        self.estela = np.maximum(self.estela, np.asarray(img, np.float32))
        self.edad += 1
        h, w = self.mar.shape
        xi = np.clip(self.x.astype(int), 0, w - 1)
        yi = np.clip(self.y.astype(int), 0, h - 1)
        muertas = ((self.edad >= self.vida) | (self.x < 0) | (self.y < 0) | (self.x >= w) | (self.y >= h) | ~self.mar[yi, xi])
        self.nacer(muertas)
        return self.estela
