"""Reel ES «¿Pleamar o bajamar para la lubina?» (2026-12-24, @costavivaapp). Sin IA.

La respuesta de NUESTRO índice de pesca, sin adornos: ninguna de las dos. La
lubina puntúa más con la marea subiendo, la mitad bajando y, en el repunte
(la pleamar o la bajamar, con la marea parada), le resta. 13,8 s. Perenne:
sin fechas ni días de la semana.

Lección del reel del sargo (#1042, 4,8 s de visionado medio de 13,4 s): el
primer segundo ya da el motivo para quedarse. Por eso, desde el fotograma 0,
la pregunta Y la respuesta («Marea subiendo, según nuestro índice») sobre la
marea entrando, y la curva de marea ya moviéndose. El vídeo no se va nunca
(también detrás del cierre).

Datos (todo del motor del índice, nada de memoria):
- Ficha `lubina` de assets/datos/especies.json, `reglas.marea`: peso_lo 0,48
  y preferencia subiendo 1, bajando 0,5, repunte −0,2 («Entra con la marea a
  comer en rompientes y desembocaduras», heurística de pesca recreativa).
- Puntos: P = 100·σ(Σ peso_lo·f) (assets/js/ventana-actividad.js, b0 = 0) con
  solo la marea: subiendo 100·σ(0,48) = 61,8 → «62/100»; bajando
  100·σ(0,24) = 56,0 → «56/100»; repunte 100·σ(−0,096) = 47,6 → «48/100»
  (50 sin marea: la raya de la mitad de la barra).
  Con el resto de factores el reparto cambia algo: por eso «solo por la
  marea». Lo comprueba test/reel-lubina-marea.test.js contra el JSON.
- Repunte: la hora de la pleamar o la bajamar y la de antes y la de después
  (`analizarMarea` de ventana-actividad.js: «±1 h de pleamar o bajamar»).
- Escala con el rango local (máx − mín en ±12 h) frente a 2,5 m
  (`reglas_por_defecto.marea.rango_referencia_m`): entera con 2,5 m o más; por
  debajo del 25 % (0,6 m), la marea no cuenta (el Mediterráneo).
- Desde costa (en embarcación la marea pesa 0,16: `reglas_por_modalidad`).
- Curva: marea semidiurna de 12 h 25 min dibujada como un coseno, solo para
  enseñar las fases (no es la marea de ningún puerto ni de ningún día).
Vídeo (v2, Mikel 24/12: «ni la música ni las imágenes… limpias, evocadoras»):
«Rock-1013994, Dingle Peninsula, Co. Kerry, Ireland», Maoileann, CC BY-SA 4.0,
Wikimedia Commons: la marea entrando y cubriendo una roca en la playa de
Aughacasla (bahía de Tralee), sin personas, a velocidad real
(clips/especies/commons-marea-dingle.licencia.json). Pocas letras y grandes;
crédito pequeño abajo y en el texto.
Música: pista propia de ACE-Step (musica-ace/ace.py) o, si no puede, la sintetizada «pesca».

Uso: python lubina_marea.py SALIDA_DIR → SALIDA_DIR/lubina-marea.mp4 y lubina-marea-hoja.jpg (2 fps).
SOLO=0,3.5,13 → solo esos fotogramas en PNG.
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 25  # 25: la del vídeo original (velocidad real, ningún fotograma repetido)
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
VERDE = (88, 204, 120)
AMARILLO = (246, 206, 70)
CORAL = (240, 112, 92)
L = comun.letras()

# Tiempos (s). Pregunta + respuesta: 12 palabras, a la vista de 0 a 12,6 s.
COMPARTIR = (2.0, 5.0)          # pastilla «Mándaselo a quien pesca contigo»
T_RECORRE = (0.3, 10.4)         # el punto recorre un ciclo entero de marea
T_PREGUNTA = 9.6                # «¿Tú a qué marea la pescas?»
T_CIERRE = 11.8                 # cierre de 2 s, con la marea entrando detrás
DUR = 13.8
PORTADA_S = 3.0                 # gancho entero + «SUBIENDO +12»

CLIP = os.path.join(RAIZ, "scripts", "marketing", "clips", "especies", "commons-marea-dingle.mp4")
# Crédito del vídeo: en el texto (la imagen va limpia; Mikel, 24/12: «limpias, evocadoras»).
CREDITO_VIDEO = "Vídeo: Maoileann, CC BY-SA 4.0, Wikimedia Commons"

# Marea semidiurna de 12 h 25 min (solo para dibujar las fases).
PERIODO_H = 12.42
H0, H1 = 1.2, 1.2 + PERIODO_H   # de justo después de la bajamar a lo mismo un ciclo después
# Fases del índice (ficha lubina, reglas.marea) y el índice de 0 a 100 SOLO con
# la marea: 50 + su efecto (ver cabecera; Mikel, 24/12: que se entienda qué
# es «+12»: una barra sobre 100).
FASES = {
    "subiendo": ("SUBIENDO", 62, OCRE),
    "pleamar": ("PLEAMAR", 48, BLANCO),
    "bajando": ("BAJANDO", 56, AMARILLO),
    "bajamar": ("BAJAMAR", 48, BLANCO),
}


def nivel(h):
    """0 en bajamar (h = 0), 1 en pleamar (h = 6,21)."""
    return 0.5 - 0.5 * math.cos(2 * math.pi * h / PERIODO_H)


def fase(h):
    """Fase del índice a la hora h: repunte ±1 h de cada extremo."""
    m = h % PERIODO_H
    if abs(m - PERIODO_H / 2) <= 1.0:
        return "pleamar"
    if m <= 1.0 or m >= PERIODO_H - 1.0:
        return "bajamar"
    return "subiendo" if m < PERIODO_H / 2 else "bajando"


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], tam)


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


def rebote(p):
    p = min(1.0, max(0.0, p))
    c = 1.9
    return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2


def entrada(t, t0, dur=0.4, grande=1.6):
    """Escala de un cartel al entrar: grande (1,6x) y se encoge con un rebote suave (Mikel, 24/12)."""
    p = (t - t0) / dur
    if p >= 1:
        return 1.0
    p = max(p, 0.0)
    return 1 + (grande - 1) * math.exp(-4.5 * p) * math.cos(2.5 * math.pi * p)


def centrado(d, y, texto, f, color, ancho=W - 100, inter=1.1):
    lineas, linea = [], ""
    for p in texto.split(" "):
        prueba = (linea + " " + p).strip()
        if d.textlength(prueba, font=f) <= ancho:
            linea = prueba
        else:
            lineas.append(linea)
            linea = p
    lineas.append(linea)
    a = f.size * inter
    for i, ln in enumerate(lineas):
        d.text((W / 2, y + i * a), ln, font=f, fill=color, anchor="mt")
    return y + len(lineas) * a


def con_alfa(capa, alfa):
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * max(0.0, alfa))))
    return capa


def pastilla(im, y, texto, alfa=1.0):
    """Pastilla navy, solo texto (sin iconos: el móvil con flecha parecía un glifo roto).
    Va abajo, en la banda navy: nunca tapa el vídeo, la curva ni los carteles."""
    if alfa <= 0:
        return
    f = fuente("negrita", 44)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ancho, alto = int(m.textlength(texto, font=f) + 80), 84
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=42, fill=NAVY + (242,), outline=OCRE + (255,), width=4)
    d.text((ancho / 2, alto / 2), texto, font=f, fill=CREMA, anchor="mm")
    p = min(1.0, alfa)
    esc = 0.7 + 0.3 * rebote(p * 1.5)
    capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
    con_alfa(capa, alfa)
    im.paste(capa, (int((W - capa.width) / 2), int(y + (alto - capa.height) / 2)), capa)


def sombra(im, xy, texto, f, color, anchor="mt", r=10, alfa=170):
    """Texto con una sombra suave detrás (sobre la imagen, sin cajas)."""
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    ImageDraw.Draw(capa).text(xy, texto, font=f, fill=(4, 12, 34, alfa), anchor=anchor)
    capa = capa.filter(ImageFilter.GaussianBlur(r))
    im.paste(capa, (0, 0), capa)
    ImageDraw.Draw(im).text(xy, texto, font=f, fill=color, anchor=anchor)


class Reel:
    def __init__(self):
        # Clip 1080x1920 a 25 fps (la mitad de los 50 del original: velocidad real), en memoria.
        crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", CLIP, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                               check=True, capture_output=True).stdout
        n = W * H * 3
        self.clip = [crudo[k:k + n] for k in range(0, len(crudo) - n + 1, n)]
        if len(self.clip) < int(DUR * FPS):
            raise SystemExit(f"clip corto: {len(self.clip)} fotogramas, hacen falta {int(DUR * FPS)}")
        # Degradados: arriba (para el gancho, sobre el cielo) y abajo (curva y pastilla, sobre los cantos).
        self.velo = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(self.velo)
        # Arriba, banda oscura de verdad bajo el gancho (revision.mjs: letras claras sobre oscuro en el
        # 22 % de arriba) que se funde con el cielo hasta 780 px.
        for y in range(780):
            a = 215 if y < 330 else int(215 * (1 - (y - 330) / 450) ** 1.3)
            d.line([(0, y), (W, y)], fill=(6, 16, 44, a))
        for y in range(1380, H):
            d.line([(0, y), (W, y)], fill=(6, 16, 44, int(205 * min(1.0, (y - 1380) / 260))))

    def video(self, t):
        """La marea entrando a velocidad real, con un acercamiento muy lento: nunca se para."""
        k = min(len(self.clip) - 1, int(round(t * FPS)))
        f = Image.frombytes("RGB", (W, H), self.clip[k])
        z = 1.0 + 0.05 * t / DUR
        fw, fh = int(W * z), int(H * z)
        f = f.resize((fw, fh), Image.BICUBIC).crop((int((fw - W) / 2), int((fh - H) * 0.55), int((fw - W) / 2) + W, int((fh - H) * 0.55) + H))
        f.paste(self.velo, (0, 0), self.velo)
        return f

    def textos(self, im, t):
        # Gancho y respuesta, dentro de la zona segura del recorte 3:4 (y ≥ 240).
        y = 250
        for ln in ("¿Pleamar o bajamar", "para la lubina?"):
            sombra(im, (W / 2, y), ln, fuente("titulo", 92), BLANCO)
            y += 100
        sombra(im, (W / 2, 500), "Marea subiendo", fuente("titulo", 104 + 2 * math.sin(t * 3)), OCRE)
        sombra(im, (W / 2, 626), "según nuestro índice", fuente("negrita", 50), BLANCO)

    def curva(self, im, t):
        """Ciclo de marea, una línea fina con el punto recorriéndolo, y la fase del índice encima."""
        x0, x1, ya, yb = 110, W - 110, 1590, 1690
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        px = lambda h: x0 + (h - H0) / (H1 - H0) * (x1 - x0)
        py = lambda h: yb - nivel(h) * (yb - ya)
        u = min(1.0, max(0.0, (t - T_RECORRE[0]) / (T_RECORRE[1] - T_RECORRE[0])))
        hp = H0 + u * (H1 - H0)
        pasos = 200
        for i in range(pasos):
            h, h2 = H0 + (H1 - H0) * i / pasos, H0 + (H1 - H0) * (i + 1) / pasos
            hecho = h2 <= hp
            col = FASES[fase((h + h2) / 2)][2] if hecho else BLANCO
            d.line([(px(h), py(h)), (px(h2), py(h2))], fill=col + ((255 if hecho else 90),), width=6 if hecho else 3)
        r = 15 + 3 * math.sin(t * 8)
        col = FASES[fase(hp)][2]
        d.ellipse([px(hp) - r, py(hp) - r, px(hp) + r, py(hp) + r], fill=col + (255,), outline=BLANCO + (255,), width=4)
        im.paste(capa, (0, 0), capa)
        # Fase actual: entra grande (1,6x) y se encoge con un rebote suave en 0,4 s.
        nombre, puntos, col = FASES[fase(hp)]
        k = u
        while k > 0 and fase(H0 + k * (H1 - H0)) == fase(hp):
            k -= 0.004
        t_ini = T_RECORRE[0] + max(k, 0) * (T_RECORRE[1] - T_RECORRE[0])
        esc = entrada(t, t_ini) if t > T_RECORRE[0] + 0.05 else 1.0
        # Barra «Índice de lubina» de 0 a 100: crece o baja hasta el valor de la
        # fase en 0,4 s (con un poco de rebote), con el número grande al lado.
        previo = FASES[fase(H0 + max(k, 0) * (H1 - H0))][1] if k > 0 else puntos
        p = min(1.0, max(0.0, (t - t_ini) / 0.4)) if t > T_RECORRE[0] + 0.05 else 1.0
        c1 = 1.7
        rb = 1 + (c1 + 1) * (p - 1) ** 3 + c1 * (p - 1) ** 2
        valor = previo + (puntos - previo) * rb
        bx0, bx1, by = 110, W - 110, 1452
        sombra(im, (bx0, 1352), "Índice de lubina", fuente("negrita", 38), BLANCO, anchor="ls", r=8)
        sombra(im, (bx0, 1428), nombre, fuente("titulo", int(54 * esc)), col, anchor="ls", r=8)
        fnum, fden = fuente("titulo", int(92 * esc)), fuente("titulo", 44)
        dd = ImageDraw.Draw(im)
        wden = dd.textlength("/100", font=fden)
        sombra(im, (bx1, 1428), "/100", fden, BLANCO, anchor="rs", r=8)
        # El número cuenta sin pasarse (nunca enseña un valor que el índice no da).
        cifra = round(previo + (puntos - previo) * (1 - (1 - p) ** 3))
        sombra(im, (bx1 - wden - 4, 1428), f"{cifra}", fnum, col, anchor="rs", r=8)
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        dc = ImageDraw.Draw(capa, "RGBA")
        dc.rounded_rectangle([bx0, by, bx1, by + 30], radius=15, fill=BLANCO + (70,))
        xf = bx0 + (bx1 - bx0) * max(0.0, min(1.0, valor / 100))
        dc.rounded_rectangle([bx0, by, xf, by + 30], radius=15, fill=col + (255,))
        xm = bx0 + (bx1 - bx0) * 0.5   # la mitad: 50, sin marea
        dc.line([(xm, by - 8), (xm, by + 38)], fill=BLANCO + (230,), width=4)
        im.paste(capa, (0, 0), capa)
        sombra(im, (W / 2, 1500), "Solo el efecto de la marea, según nuestro índice", fuente("negrita", 32), CREMA, r=8)

    def fotograma(self, t):
        im = self.video(t)
        self.textos(im, t)
        self.curva(im, t)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        pastilla(im, 1790, "Mándaselo a quien pesca contigo", k)
        if t >= T_PREGUNTA:
            pastilla(im, 1790, "¿Tú a qué marea la pescas?", min(1.0, (t - T_PREGUNTA) / 0.35))
        ImageDraw.Draw(im).text((W / 2, 1898), CREDITO_VIDEO, font=fuente("normal", 22), fill=CREMA, anchor="mb")
        if t >= T_CIERRE:
            self.cierre(im, t)
        return im

    def cierre(self, im, t):
        """Velo encima: la marea sigue entrando detrás (ningún fotograma quieto)."""
        a = min(1.0, (t - T_CIERRE) / 0.25)
        velo = Image.new("RGBA", (W, H), NAVY + (int(170 * a),))
        im.paste(velo, (0, 0), velo)
        d = ImageDraw.Draw(im, "RGBA")
        al = int(255 * a)
        tam = 88 + 3 * math.sin((t - T_CIERRE) * 4)
        centrado(d, 640, "Guárdalo para tu", fuente("titulo", tam), BLANCO + (al,))
        centrado(d, 742, "próxima salida", fuente("titulo", tam), OCRE + (al,))
        d.rounded_rectangle([200, 930, W - 200, 1042], radius=56, fill=OCRE + (al,))
        d.text((W / 2, 986), "Enlace en la bio", font=fuente("titulo", 64), fill=NAVY + (al,), anchor="mm")


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    reel = Reel()
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    # ACE-Step: una pista propia (id «reel-especie-es-lubina-marea»); si no puede, la sintetizada «pesca».
    musica.guardar(wav, DUR, 23, "pesca", reel=os.environ.get("REEL_ID", "reel-especie-es-lubina-marea"), animo="base", cierre=DUR - T_CIERRE)
    mp4 = os.path.join(sal, "lubina-marea.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=6x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "lubina-marea-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
