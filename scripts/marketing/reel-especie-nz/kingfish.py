"""Reel NZ «Where do kingfish hunt?» (2026-12-24, @costaviva.nz). Sin IA.

Formato del snapper (10/12, el mejor de NZ) como kahawai.py, del que toma el
mapa: la pregunta arriba desde el fotograma 0 (dentro de la zona segura 3:4,
y ≥ 240 px), la franja de 0-200 m de GEBCO rellenándose en naranja con su
contador, un banco de peces dibujado (decoración, no son datos) y el pez.
Algo se mueve en todos los fotogramas, también en el cierre (el botón late).

Por qué kingfish: /en/species/nz-kingfish ya recibe impresiones de Google en
posición ~9 («haku kingfish», «haku fish»; gsc-consultas.json) y
palabras-nz.json da «kingfish fishing» con pico en enero.

Datos, todos de la ficha `nz-kingfish` de assets/datos/especies.json:
- Nombre maorí: Haku (MPI KIN 3 2024).
- Hábitat: semipelágico, costa abierta hasta unos 200 m y también bahías
  someras; va en bancos (MPI KIN 3 2024, verificado).
- Tallas y cupos: la ficha NO lleva cifras a propósito (cambian por área de
  MPI). El reel lo dice y remite a la app NZ Fishing Rules.
Fondo: GEBCO Compilation Group (2026) GEBCO 2026 Grid (dominio público).
Foto: Nholtzha, CC BY-SA 3.0, Wikimedia Commons (recortada: sin el logotipo
de la chaqueta; sin caras).
Música: pista propia de ACE-Step o, si no puede (MUSICA_ACE=0), la sintetizada.

Uso: python kingfish.py SALIDA_DIR   (reutiliza SALIDA_DIR/gebco_nz.npz o lo baja)
Deja SALIDA_DIR/kingfish.mp4 y SALIDA_DIR/kingfish-hoja.jpg (2 fps).
"""
import math
import os
import subprocess
import sys

from PIL import Image, ImageDraw

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import kahawai as base  # noqa: E402  (mapa GEBCO, letras y pastilla)

RAIZ = base.RAIZ
musica = base.musica
W, H, FPS = base.W, base.H, base.FPS
# Banda del gancho más alta que en kahawai: el texto empieza en y=250, dentro
# de la zona segura 3:4 (240-1680) y dentro del 22 % de arriba (revision.mjs).
MAP_Y0, MAP_H = 560, H - 560
base.MAP_Y0, base.MAP_H = MAP_Y0, MAP_H
NAVY, OCRE, CREMA, COBALTO, BLANCO = base.NAVY, base.OCRE, base.CREMA, base.COBALTO, base.BLANCO
fuente, centrado, suave = base.fuente, base.centrado, base.suave


def pastilla(im, y, texto, alfa=1.0, t=None, t0=None):
    if t0 is not None:
        pop(im, t, t0, lambda c, d: pastilla(c, y, texto), alfa)
        return
    """«Send this to your fishing mate» solo con texto (sin el móvil dibujado de
    kahawai.py, que en pequeño parecía un carácter roto «▯→»)."""
    if alfa <= 0:
        return
    f = fuente("negrita", 42)
    m = ImageDraw.Draw(Image.new("RGBA", (1, 1)))
    ancho, alto = int(m.textlength(texto, font=f) + 64), 80
    capa = Image.new("RGBA", (ancho + 2, alto + 2), (0, 0, 0, 0))
    d = ImageDraw.Draw(capa, "RGBA")
    d.rounded_rectangle([0, 0, ancho, alto], radius=40, fill=NAVY + (240,), outline=CREMA + (255,), width=3)
    d.text((ancho / 2, alto / 2), texto, font=f, fill=CREMA, anchor="mm")
    if alfa < 1:
        capa.putalpha(capa.getchannel("A").point(lambda v: int(v * alfa)))
    im.paste(capa, (int((W - capa.width) / 2), int(y)), capa)

T_LLENA = 4.6        # la franja 0-200 m se rellena de 0 a 4,6 s
T_BANCO = 5.2        # «They hunt in schools»
T_ZOOM = (5.2, 7.4)  # vuelo al Hauraki Gulf
T_PREGUNTA = 6.6     # «Bay or open coast?» hacia los comentarios
T_FOTO = 9.4         # el pez y las reglas
T_CIERRE = 13.4      # cierre (1,8 s), con el botón latiendo
DUR = 15.2
SEGURA = (240, 1680)  # zona segura 3:4 en 1080x1920


POP_S = 0.4  # cada cartel entra grande (1,6x) y se encoge con rebote en 0,4 s (Mikel, 24/12)


def escala_pop(u):
    """1,6 → 1 con un rebote suave (pasa un poco por debajo de 1 y vuelve)."""
    if u >= 1:
        return 1.0
    u = max(0.0, u)
    return 1 + 0.6 * (1 - u) ** 2 * math.cos(u * math.pi * 1.5)


def pop(im, t, t0, dibuja, alfa=1.0):
    """Dibuja un cartel en una capa y lo pega escalado desde su centro."""
    if t < t0 or alfa <= 0:
        return
    capa = Image.new("RGBA", im.size, (0, 0, 0, 0))
    dibuja(capa, ImageDraw.Draw(capa, "RGBA"))
    caja = capa.getbbox()
    if not caja:
        return
    u = (t - t0) / POP_S
    s = escala_pop(u)
    a = alfa * min(1.0, 0.35 + u * 2.6)
    pieza = capa.crop(caja)
    if abs(s - 1) > 1e-3:
        pieza = pieza.resize((max(1, int(pieza.width * s)), max(1, int(pieza.height * s))), Image.BICUBIC)
    if a < 1:
        pieza.putalpha(pieza.getchannel("A").point(lambda v: int(v * a)))
    cx, cy = (caja[0] + caja[2]) / 2, (caja[1] + caja[3]) / 2
    im.paste(pieza, (int(cx - pieza.width / 2), int(cy - pieza.height / 2)), pieza)


def alto_texto(texto, f, ancho=W - 100, inter=1.12):
    return centrado(ImageDraw.Draw(Image.new("RGBA", (1, 1))), 0, texto, f, (0, 0, 0), ancho=ancho, inter=inter)


def texto_pop(im, t, t0, y, texto, f, color, ancho=W - 100, inter=1.12):
    pop(im, t, t0, lambda c, d: centrado(d, y, texto, f, color, ancho=ancho, inter=inter))
    return y + alto_texto(texto, f, ancho, inter)


def olas(d, t, y0=1340, color=None):
    """Dos líneas de olas que avanzan sin parar (el cierre nunca queda quieto)."""
    color = color or OCRE
    for k, (amp, lon, vel, dy) in enumerate(((16, 180, 160, 0), (11, 130, -120, 46))):
        pts = [(x, y0 + dy + amp * math.sin(2 * math.pi * (x + vel * t) / lon)) for x in range(0, W + 9, 8)]
        d.line(pts, fill=color if k == 0 else CREMA, width=5, joint="curve")


def banda_arriba(im, titulo, sub, t=None, t0=None):
    """Título y subtítulo arriba. Con t0, los dos entran con pop (el subtítulo
    0,2 s después). Sin t0 (gancho y portada del fotograma 0), los dos están
    quietos y legibles desde el primer fotograma, con el dato de los 200 m."""
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, W, MAP_Y0], fill=NAVY)
    ft, fs = fuente("titulo", 96), fuente("negrita", 46)
    if t0 is None:
        y = centrado(d, 250, titulo, ft, BLANCO, inter=1.05)
        centrado(d, y + 20, sub, fs, OCRE)
    else:
        y = texto_pop(im, t, t0, 250, titulo, ft, BLANCO, inter=1.05)
        texto_pop(im, t, t0 + 0.2, y + 20, sub, fs, OCRE)


def pez(d, x, y, ang, largo, alfa):
    """Silueta de kingfish (cuerpo fusiforme y cola en horquilla)."""
    ca, sa = math.cos(ang), math.sin(ang)

    def p(u, v):
        return (x + u * ca - v * sa, y + u * sa + v * ca)
    L, A = largo, largo * 0.22
    cuerpo = [p(L * 0.5, 0), p(L * 0.25, -A * 0.5), p(-L * 0.2, -A * 0.45), p(-L * 0.42, -A * 0.12),
              p(-L * 0.42, A * 0.12), p(-L * 0.2, A * 0.45), p(L * 0.25, A * 0.5)]
    cola = [p(-L * 0.38, 0), p(-L * 0.62, -A * 0.75), p(-L * 0.52, 0), p(-L * 0.62, A * 0.75)]
    borde = max(2, int(L * 0.03))
    d.polygon(cola, fill=(232, 240, 244, alfa), outline=(11, 30, 74, alfa), width=borde)
    d.polygon(cuerpo, fill=(232, 240, 244, alfa), outline=(11, 30, 74, alfa), width=borde)
    d.line([p(L * 0.3, A * 0.05), p(-L * 0.38, A * 0.05)], fill=(11, 30, 74, alfa), width=max(2, int(L * 0.04)))


class Reel:
    def __init__(self, mapa, foto):
        self.m = mapa
        self.foto = foto
        self.nz = (172.5, -40.95, 12.6)   # toda NZ (dentro de la malla de GEBCO)
        self.golfo = (175.25, -36.55, 3.2)  # Hauraki Gulf y Coromandel
        self.cache = {}

    def camara(self, t):
        if t < T_ZOOM[0]:
            k = t / T_ZOOM[0]
            return (self.nz[0], self.nz[1], self.nz[2] * (1.04 - 0.07 * k))
        k = suave((t - T_ZOOM[0]) / (T_ZOOM[1] - T_ZOOM[0]))
        a = (self.nz[0], self.nz[1], self.nz[2] * 0.97)
        lon = a[0] + (self.golfo[0] - a[0]) * k
        lat = a[1] + (self.golfo[1] - a[1]) * k
        span = math.exp(math.log(a[2]) + (math.log(self.golfo[2]) - math.log(a[2])) * k)
        if t > T_ZOOM[1]:
            span *= 1 - 0.05 * (t - T_ZOOM[1]) / (T_FOTO - T_ZOOM[1])
        return (lon, lat, span)

    def a_pixel(self, lon, lat, cam):
        lon_c, lat_c, span = cam
        span_lon = span * (W / MAP_H) / math.cos(math.radians(lat_c))
        return ((lon - (lon_c - span_lon / 2)) / span_lon * W,
                MAP_Y0 + ((lat_c + span / 2) - lat) / span * MAP_H)

    def banco(self, im, t, cam):
        """Banco dibujado nadando por el golfo (decoración: no son posiciones reales)."""
        a = min(1.0, (t - T_BANCO) / 0.5)
        if a <= 0:
            return
        capa = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        d = ImageDraw.Draw(capa, "RGBA")
        cx, cy = self.a_pixel(176.1, -36.5, cam)  # mar al este de Coromandel
        esc = max(0.35, min(1.0, 3.2 / cam[2]))
        avance = (t - T_BANCO) * 70 * esc
        for i in range(11):
            fx = (i * 0.618) % 1.0
            fy = (i * 0.382) % 1.0
            ox = (fx - 0.5) * 420 * esc - avance
            oy = (fy - 0.5) * 300 * esc + math.sin(t * 2.6 + i) * 14 * esc
            ang = math.pi + 0.35 * math.sin(t * 1.3 + i * 0.7) - 0.25
            x, y = cx + ox, cy + oy
            if MAP_Y0 + 30 < y < H - 40:
                pez(d, x, y, ang, (120 + 30 * fx) * esc, int(245 * a))
        im.paste(capa, (0, 0), capa)

    def flecha_comentarios(self, im, t):
        if t < T_PREGUNTA:
            return
        y = 1360
        f = fuente("titulo", 58)
        texto = "Bay or open coast?"

        def pregunta(c, d):
            w = d.textlength(texto, font=f)
            d.rounded_rectangle([(W - w) / 2 - 40, y, (W + w) / 2 + 40, y + 110], radius=55, fill=OCRE + (250,))
            d.text((W / 2, y + 55), texto, font=f, fill=NAVY, anchor="mm")
        pop(im, t, T_PREGUNTA, pregunta)
        sub, fs = "Tell us in the comments", fuente("negrita", 44)

        def comentarios(c, d):
            ws = d.textlength(sub, font=fs)
            d.rounded_rectangle([(W - ws) / 2 - 28, y + 128, (W + ws) / 2 + 28, y + 192], radius=32, fill=NAVY + (235,))
            d.text((W / 2, y + 160), sub, font=fs, fill=CREMA, anchor="mm")
        pop(im, t, T_PREGUNTA + 0.3, comentarios)
        if t > T_PREGUNTA + 0.3:
            d = ImageDraw.Draw(im, "RGBA")
            x0, y0 = W / 2, y + 206 + 10 * math.sin(t * 7)
            d.polygon([(x0 - 26, y0), (x0 + 26, y0), (x0, y0 + 34)], fill=OCRE)

    def fotograma(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        if t >= T_FOTO:
            return self.foto_frame(t) if t < T_CIERRE else self.cierre(t)
        cam = self.camara(t)
        prof = 200 * suave(0.2 + 0.8 * t / T_LLENA) if t < T_LLENA else 200
        prof = max(prof, 40)
        im.paste(self.m.render(self.m.vista(*cam), prof), (0, MAP_Y0))
        d = ImageDraw.Draw(im, "RGBA")
        if t < T_BANCO:
            banda_arriba(im, "Where do kingfish hunt?", "Haku · shallow bays to 200 m deep", t)
            y, xc = 1300, 800
            texto_prof = f"0 – {int(round(prof))} m"

            def contador(c, d):
                d.rounded_rectangle([xc - 220, y, xc + 220, y + 150], radius=26, fill=NAVY + (235,))
                d.text((xc, y + 40), "DEPTH", font=fuente("negrita", 32), fill=CREMA, anchor="mm")
                d.text((xc, y + 100), texto_prof, font=fuente("titulo", 72), fill=OCRE, anchor="mm")
            pop(im, t, 0.5, contador)
            # Abajo, encima de los créditos y dentro de la zona segura 3:4: no
            # tapa la costa ni el banco (Mikel: «no deja ver»).
            alfa = max(0.0, min(1.0, (T_BANCO - 0.1 - t) / 0.3))
            pastilla(im, 1545, "Send this to your fishing mate", alfa, t=t, t0=1.0)
        else:
            self.banco(im, t, cam)
            banda_arriba(im, "They hunt in schools", "Open coast and shallow bays", t, T_BANCO)
            self.flecha_comentarios(im, t)
        d = ImageDraw.Draw(im, "RGBA")
        d.text((W - 24, SEGURA[1] - 10), "Bathymetry: GEBCO 2026 Grid · Habitat: MPI",
               font=fuente("normal", 24), fill=CREMA, anchor="rb")
        return im

    def foto_frame(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        k = (t - T_FOTO) / (T_CIERRE - T_FOTO)
        # Ken Burns marcado: acercamiento de 1,5x a 2,1x y paneo de la cola a la
        # cabeza (Mikel: nada quieto; antes 1,55-1,65x casi no se movía).
        esc = 1.5 + 0.6 * k
        fw, fh = int(self.foto.width * esc), int(self.foto.height * esc)
        f = self.foto.resize((fw, fh), Image.LANCZOS)
        cx = W / 2 + (fw - W) * (0.15 + 0.7 * k)
        cx = min(max(cx, W / 2), fw - W / 2)
        alto = min(fh, 430)
        cy = fh * (0.5 - 0.06 * k)
        cy = min(max(cy, alto / 2), fh - alto / 2)
        im.paste(f.crop((int(cx - W / 2), int(cy - alto / 2), int(cx + W / 2), int(cy + alto / 2))), (0, 560))
        d = ImageDraw.Draw(im, "RGBA")
        y = texto_pop(im, t, T_FOTO, 260, "Kingfish size & bag limits?", fuente("titulo", 84), BLANCO, inter=1.05)
        texto_pop(im, t, T_FOTO + 0.2, y + 16, "Seriola lalandi · Haku", fuente("normal", 40), OCRE)
        d.text((W - 20, 560 + alto + 8), "Photo: Nholtzha, CC BY-SA 3.0, Wikimedia Commons (cropped)",
               font=fuente("normal", 24), fill=CREMA, anchor="rt")
        y = 1080
        y = texto_pop(im, t, T_FOTO + 0.4, y, "Set per MPI fishing area, and they change.", fuente("negrita", 60),
                      BLANCO, ancho=W - 140)
        texto_pop(im, t, T_FOTO + 1.4, y + 30, "Check the NZ Fishing Rules app before you go.", fuente("normal", 52),
                  CREMA, ancho=W - 160)
        return im

    def cierre(self, t):
        im = Image.new("RGB", (W, H), COBALTO)
        d = ImageDraw.Draw(im)
        texto_pop(im, t, T_CIERRE, 600, "Costaviva tells you", fuente("titulo", 86), BLANCO)
        texto_pop(im, t, T_CIERRE + 0.15, 700, "when to go", fuente("titulo", 86), OCRE)
        # El botón late (algo se mueve también en el cierre).
        s = 1 + 0.045 * math.sin((t - T_CIERRE) * 2 * math.pi * 1.4)
        bw, bh = (W - 500) / 2 * s, 55 * s
        d.rounded_rectangle([W / 2 - bw, 935 - bh, W / 2 + bw, 935 + bh], radius=int(bh), fill=OCRE)
        d.text((W / 2, 935), "Link in bio", font=fuente("titulo", int(62 * s)), fill=NAVY, anchor="mm")
        centrado(d, 1040, "costaviva.org · 14-day free trial", fuente("negrita", 42), CREMA)
        pastilla(im, 1150, "Send this to your fishing mate", t=t, t0=T_CIERRE + 0.3)
        olas(d, t)
        return im


def main():
    sal = sys.argv[1]
    os.makedirs(sal, exist_ok=True)
    z, lats, lons = base.gebco(os.path.join(sal, "gebco_nz.npz"))
    foto = Image.open(os.path.join(RAIZ, "assets", "img", "especies", "nz-kingfish.webp")).convert("RGB")
    foto = foto.crop((0, 60, foto.width, foto.height))  # fuera el logotipo de la chaqueta
    reel = Reel(base.Mapa(z, lats, lons), foto)
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    musica.guardar(wav, DUR, 11, "pesca", reel=os.environ.get("REEL_ID", "reel-especie-nz-kingfish"), animo="base",
                   cierre=DUR - T_CIERRE)
    mp4 = os.path.join(sal, "kingfish.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(int(round(DUR * FPS))):
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=8x4",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "kingfish-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
