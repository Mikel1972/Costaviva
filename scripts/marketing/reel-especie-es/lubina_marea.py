"""Reel ES «¿Pleamar o bajamar para la lubina?» (2026-12-24, @costavivaapp). Sin IA.

La respuesta de NUESTRO índice de pesca, sin adornos: ninguna de las dos. La
lubina puntúa más con la marea subiendo, la mitad bajando y, en el repunte
(la pleamar o la bajamar, con la marea parada), le resta. 14,6 s. Perenne:
sin fechas ni días de la semana.

Lección del reel del sargo (#1042, 4,8 s de visionado medio de 13,4 s): el
primer segundo ya da el motivo para quedarse. Por eso, desde el fotograma 0,
la pregunta Y la respuesta («Ninguna: mejor con la marea subiendo») encima de
un banco de lubinas nadando, y la curva de marea empieza a moverse en el
primer segundo. Otro formato que el del sargo: el vídeo no se va nunca (las
lubinas nadan detrás de todo, hasta en el cierre) y el dato es una curva de
marea que se recorre, no un mapa.

Datos (todo del motor del índice, nada de memoria):
- Ficha `lubina` de assets/datos/especies.json, `reglas.marea`: peso_lo 0,48
  y preferencia subiendo 1, bajando 0,5, repunte −0,2 («Entra con la marea a
  comer en rompientes y desembocaduras», heurística de pesca recreativa).
- Puntos: P = 100·σ(Σ peso_lo·f) (assets/js/ventana-actividad.js, b0 = 0) con
  solo la marea: subiendo 100·σ(0,48) − 50 = +11,8 → «+12»; bajando
  100·σ(0,24) − 50 = +6,0 → «+6»; repunte 100·σ(−0,096) − 50 = −2,4 → «−2».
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
Vídeo: «Zeebaars in grote scholen bij elkaar», Peter van Rodijnen / Stichting
Natuurbeelden (Open Beelden), CC BY-SA 3.0 NL, Wikimedia Commons
(clips/especies/commons-lubina-zeelandbrug.licencia.json): lubinas en el
puente de Zelanda (Países Bajos), sin personas.
Música: pista propia de ACE-Step (musica-ace/ace.py) o, si no puede, la sintetizada «pesca».

Uso: python lubina_marea.py SALIDA_DIR → SALIDA_DIR/lubina-marea.mp4 y lubina-marea-hoja.jpg (2 fps).
SOLO=0,3.5,13 → solo esos fotogramas en PNG.
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw, ImageFont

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
T_CURVA = (0.0, 0.5)            # la curva entra (ya en el fotograma 0, a medias)
T_RECORRE = (0.3, 11.2)         # el punto recorre un ciclo entero de marea
T_MED = 8.0                     # nota del Mediterráneo
T_PREGUNTA = 10.4               # «¿Tú a qué marea la pescas?»
T_CIERRE = 12.6                 # cierre de 2 s, con las lubinas nadando detrás
DUR = 14.6
PORTADA_S = 3.2                 # gancho entero + curva en «subiendo +12»

CLIP = os.path.join(RAIZ, "scripts", "marketing", "clips", "especies", "commons-lubina-zeelandbrug.mp4")
CREDITO_VIDEO = "Vídeo: Peter van Rodijnen / Stichting Natuurbeelden, CC BY-SA 3.0 NL, Wikimedia Commons"
PIE_CURVA = "Puntos del índice de la lubina desde costa, solo por la marea (2,5 m de marea o más)"

# Marea semidiurna de 12 h 25 min (solo para dibujar las fases).
PERIODO_H = 12.42
H0, H1 = 1.2, 1.2 + PERIODO_H   # de justo después de la bajamar a lo mismo un ciclo después
# Fases del índice (ficha lubina, reglas.marea) y sus puntos (ver cabecera).
FASES = {
    "subiendo": ("SUBIENDO", "+12", VERDE),
    "pleamar": ("PLEAMAR", "−2", CORAL),
    "bajando": ("BAJANDO", "+6", AMARILLO),
    "bajamar": ("BAJAMAR", "−2", CORAL),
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


def pastilla(im, y, texto, alfa=1.0, flecha=False, t=0.0):
    """Pastilla navy con un móvil dibujado (compartir) o una flecha a los comentarios."""
    if alfa <= 0:
        return
    f = fuente("negrita", 44)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ic = 44
    ancho, alto = int(ic + m.textlength(texto, font=f) + 70), 84
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=42, fill=NAVY + (242,), outline=OCRE + (255,), width=4)
    x0, y0 = 28, 20
    if flecha:
        fy = y0 + 4 + 5 * math.sin(t * 7)
        d.line([(x0 + 14, fy), (x0 + 14, fy + 26)], fill=OCRE, width=6)
        d.polygon([(x0, fy + 18), (x0 + 28, fy + 18), (x0 + 14, fy + 36)], fill=OCRE)
    else:
        d.rounded_rectangle([x0, y0, x0 + 24, y0 + 44], radius=5, outline=OCRE, width=4)
        d.line([(x0 + 30, y0 + 22), (x0 + 44, y0 + 22)], fill=OCRE, width=4)
        d.polygon([(x0 + 44, y0 + 14), (x0 + 52, y0 + 22), (x0 + 44, y0 + 30)], fill=OCRE)
    d.text((28 + ic + 22, alto / 2), texto, font=f, fill=CREMA, anchor="lm")
    p = min(1.0, alfa)
    esc = 0.7 + 0.3 * rebote(p * 1.5)
    capa = capa.resize((max(1, int(capa.width * esc)), max(1, int(capa.height * esc))), Image.BICUBIC)
    con_alfa(capa, alfa)
    im.paste(capa, (int((W - capa.width) / 2), int(y + (alto - capa.height) / 2)), capa)


class Reel:
    def __init__(self):
        # Clip 1080x680 a 25 fps (los del original) y velocidad real, en memoria (≥ DUR s, ningún fotograma repetido).
        crudo = subprocess.run(["ffmpeg", "-v", "error", "-i", CLIP, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                               check=True, capture_output=True).stdout
        n = W * 680 * 3
        self.clip = [crudo[k:k + n] for k in range(0, len(crudo) - n + 1, n)]
        if len(self.clip) < int(DUR * FPS):
            raise SystemExit(f"clip corto: {len(self.clip)} fotogramas, hacen falta {int(DUR * FPS)}")

    # --- capas ---------------------------------------------------------------
    def video(self, im, t, y0=470, alto=680):
        """Las lubinas a velocidad real con un acercamiento lento: nunca se para."""
        k = min(len(self.clip) - 1, int(round(t * FPS)))
        f = Image.frombytes("RGB", (W, alto), self.clip[k])
        z = 1.0 + 0.06 * t / DUR
        fw, fh = int(W * z), int(alto * z)
        f = f.resize((fw, fh), Image.BICUBIC)
        ox = (fw - W) * 0.5
        im.paste(f.crop((int(ox), int((fh - alto) / 2), int(ox) + W, int((fh - alto) / 2) + alto)), (0, y0))
        d = ImageDraw.Draw(im, "RGBA")
        f22 = fuente("normal", 24)
        w = d.textlength(CREDITO_VIDEO, font=f22)
        d.rectangle([W - w - 28, y0 + alto - 38, W, y0 + alto], fill=(0, 0, 0, 150))
        d.text((W - 14, y0 + alto - 19), CREDITO_VIDEO, font=f22, fill=CREMA, anchor="rm")

    def banda(self, im):
        d = ImageDraw.Draw(im)
        d.rectangle([0, 0, W, 470], fill=NAVY)
        d.text((W / 2, 150), "Lo que dice nuestro índice de pesca", font=fuente("negrita", 40), fill=OCRE, anchor="mt")
        # El gancho, dentro de la zona segura del recorte 3:4 (y ≥ 240).
        centrado(d, 250, "¿Pleamar o bajamar para la lubina?", fuente("titulo", 88), BLANCO, inter=1.02)

    def respuesta(self, im, t):
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 1150, W, 1920], fill=NAVY)
        # Late un poco para que el bloque nunca esté quieto.
        tam = int(78 + 2 * math.sin(t * 3.2))
        y = centrado(d, 1166, "Ninguna:", fuente("titulo", tam), OCRE)
        d.text((W / 2, y - 6), "mejor con la marea SUBIENDO", font=fuente("titulo", 62), fill=BLANCO, anchor="mt")

    def curva(self, im, t):
        """Ciclo de marea con el punto recorriéndolo y la fase del índice al lado."""
        a = suave((t - T_CURVA[0]) / (T_CURVA[1] - T_CURVA[0])) * 0.6 + 0.4
        x0, x1, ya, yb = 70, W - 70, 1500, 1650   # yb = bajamar, ya = pleamar
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        px = lambda h: x0 + (h - H0) / (H1 - H0) * (x1 - x0)
        py = lambda h: yb - nivel(h) * (yb - ya)
        # Bandas de repunte (±1 h de cada extremo).
        for c in (PERIODO_H / 2, PERIODO_H):
            d.rectangle([px(c - 1), ya - 18, px(c + 1), yb + 18], fill=CORAL + (60,))
        # Curva por tramos de color.
        u = (t - T_RECORRE[0]) / (T_RECORRE[1] - T_RECORRE[0])
        u = min(1.0, max(0.0, u))
        hp = H0 + u * (H1 - H0)
        pasos = 220
        for i in range(pasos):
            h = H0 + (H1 - H0) * i / pasos
            h2 = H0 + (H1 - H0) * (i + 1) / pasos
            col = FASES[fase((h + h2) / 2)][2]
            hecho = h2 <= hp
            d.line([(px(h), py(h)), (px(h2), py(h2))], fill=col + ((255 if hecho else 110),), width=12 if hecho else 6)
        # Agua que sube y baja bajo la curva hasta el punto.
        pol = [(px(H0), yb + 24)] + [(px(H0 + (hp - H0) * i / 60), py(H0 + (hp - H0) * i / 60)) for i in range(61)] + [(px(hp), yb + 24)]
        if hp > H0 + 0.05:
            d.polygon(pol, fill=(60, 130, 210, 70))
        # Rótulos fijos de los extremos.
        fl = fuente("negrita", 30)
        d.text((px(PERIODO_H / 2), ya - 26), "pleamar", font=fl, fill=CREMA, anchor="mb")
        d.text((px(PERIODO_H), yb + 26), "bajamar", font=fl, fill=CREMA, anchor="mt")
        # Punto que recorre la marea (late).
        r = 22 + 4 * math.sin(t * 8)
        col = FASES[fase(hp)][2]
        d.ellipse([px(hp) - r, py(hp) - r, px(hp) + r, py(hp) + r], fill=col + (255,), outline=BLANCO + (255,), width=5)
        con_alfa(capa, a)
        im.paste(capa, (0, 0), capa)
        # Fase actual, grande y con rebote al cambiar.
        nombre, puntos, col = FASES[fase(hp)]
        # Cuándo empezó esta fase (para el rebote).
        k = u
        while k > 0 and fase(H0 + k * (H1 - H0)) == fase(hp):
            k -= 0.004
        t_ini = T_RECORRE[0] + max(k, 0) * (T_RECORRE[1] - T_RECORRE[0])
        esc = 0.75 + 0.25 * rebote((t - t_ini) / 0.35) if t > T_RECORRE[0] + 0.05 else 1.0
        ft = fuente("titulo", int(60 * esc))
        fp = fuente("titulo", int(88 * esc))
        dd = ImageDraw.Draw(im, "RGBA")
        txt_p = f"{puntos} puntos"
        ancho = dd.textlength(nombre, font=ft) + 30 + dd.textlength(txt_p, font=fp)
        xi = (W - ancho) / 2
        dd.text((xi, 1440), nombre, font=ft, fill=col, anchor="ls")
        dd.text((xi + ancho, 1440), txt_p, font=fp, fill=col, anchor="rs")
        dd.text((W / 2, 1708), PIE_CURVA, font=fuente("normal", 27), fill=CREMA, anchor="mt")

    def mediterraneo(self, im, t):
        if t < T_MED:
            return
        a = min(1.0, (t - T_MED) / 0.3)
        d = ImageDraw.Draw(im, "RGBA")
        txt = "En el Mediterráneo (menos de 0,6 m de marea), la marea no cuenta"
        d.text((W / 2 + 30 * (1 - a), 1760), txt, font=fuente("negrita", 32), fill=AMARILLO + (int(255 * a),), anchor="mt")

    # --- fotogramas ------------------------------------------------------------
    def fotograma(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        self.video(im, t)
        self.banda(im)
        self.respuesta(im, t)
        self.curva(im, t)
        self.mediterraneo(im, t)
        k = min(1.0, max(0.0, (t - COMPARTIR[0]) / 0.3), max(0.0, (COMPARTIR[1] - t) / 0.3))
        pastilla(im, 500, "Mándaselo a quien pesca contigo", k)
        if t >= T_PREGUNTA:
            pastilla(im, 500, "¿Tú a qué marea la pescas?", min(1.0, (t - T_PREGUNTA) / 0.35), flecha=True, t=t)
        if t >= T_CIERRE:
            self.cierre(im, t)
        return im

    def cierre(self, im, t):
        """Velo encima: las lubinas siguen nadando detrás (ningún fotograma quieto)."""
        a = min(1.0, (t - T_CIERRE) / 0.25)
        velo = Image.new("RGBA", (W, H), COBALTO + (int(196 * a),))
        im.paste(velo, (0, 0), velo)
        d = ImageDraw.Draw(im, "RGBA")
        al = int(255 * a)
        tam = int(88 + 3 * math.sin((t - T_CIERRE) * 4))  # late: el cierre tampoco se queda quieto
        centrado(d, 600, "Guárdalo para tu", fuente("titulo", tam), BLANCO + (al,))
        centrado(d, 702, "próxima salida", fuente("titulo", tam), OCRE + (al,))
        d.rounded_rectangle([200, 900, W - 200, 1012], radius=56, fill=OCRE + (al,))
        d.text((W / 2, 956), "Enlace en la bio", font=fuente("titulo", 64), fill=NAVY + (al,), anchor="mm")
        centrado(d, 1060, "costaviva.org", fuente("negrita", 44), CREMA + (al,))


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
