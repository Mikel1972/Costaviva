"""Reel NZ «Where do kahawai live?» (2026-12-23, @costaviva.nz). Sin IA.

Sigue el reel del snapper (10/12, 352 reproducciones, el mejor de NZ): la
pregunta «Where do … live?» arriba desde el fotograma 0, un mapa de fondo
real en el que la franja donde vive la especie se rellena en naranja, el pez
y un cierre corto. Aquí, toda Nueva Zelanda.

Datos, todos de la ficha `nz-kahawai` de assets/datos/especies.json:
- Hábitat 0-150 m, puertos, estuarios y desembocaduras (MPI, verificado).
- Freza: enero-febrero frente al norte de la Isla Norte (MPI).
- Tallas y cupos: la ficha NO lleva cifras a propósito (cambian; solo el
  enlace a la página de MPI de cada área). El reel dice eso: cada área de
  MPI tiene sus reglas; mirarlas en la app NZ Fishing Rules.
Fondo: GEBCO Compilation Group (2026) GEBCO 2026 Grid (dominio público).
Foto: Lek Khauv, CC BY 4.0, Wikimedia Commons (datos/especies-fotos.json).
Música: pista propia de ACE-Step (musica-ace/ace.py) o, si no puede, la sintetizada «pesca».

Uso: python kahawai.py SALIDA_DIR   (descarga GEBCO por OPeNDAP de CEDA)
Deja SALIDA_DIR/kahawai.mp4 y SALIDA_DIR/kahawai-hoja.jpg (2 fps).
"""
import math
import os
import subprocess
import sys
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import comun  # noqa: E402
import musica  # noqa: E402

W, H, FPS = 1080, 1920, 30
MAP_Y0, MAP_H = 420, 1500
NAVY, OCRE, CREMA, COBALTO = comun.NAVY, comun.OCRE, comun.CREMA, comun.COBALTO
BLANCO = (252, 249, 242)
L = comun.letras()

# Tiempos (s)
T_LLENA = 6.5      # la franja 0-150 m se rellena de 0 a 6,5 s
T_ZOOM = (6.8, 9.0)  # vuelo al norte de la Isla Norte
T_FOTO = 12.0      # el pez y las reglas
T_PUENTE = 16.6    # «Costaviva tells you when to go»
T_CIERRE = 17.6    # tarjeta quieta (≤ 2 s)
DUR = 19.4

GEBCO_DAP = ("https://dap.ceda.ac.uk/thredds/dodsC/bodc/gebco/global/gebco_2026/"
             "ice_surface_elevation/netcdf/GEBCO_2026.nc")


def gebco(cache):
    if os.path.exists(cache):
        d = np.load(cache)
        return d["z"], d["lats"], d["lons"]
    N, S = 240, 2
    f0, f1 = int((-47.7 + 90) * N), int((-34.0 + 90) * N)
    c0, c1 = int((166.0 + 180) * N), int((179.0 + 180) * N)
    tr = []
    for a in range(f0, f1 + 1, S * 300):
        b = min(f1, a + S * 300 - 1)
        r = urllib.parse.quote(f"[{a}:{S}:{b}][{c0}:{S}:{c1}]")
        t = urllib.request.urlopen(f"{GEBCO_DAP}.ascii?elevation{r}", timeout=300).read().decode()
        fil = [x for x in t.split("\n") if x.startswith("[")]
        tr.append(np.array([[float(v) for v in x.split(",")[1:]] for x in fil], dtype=np.float32))
    z = np.concatenate(tr)
    lats = -90 + (np.arange(f0, f1 + 1, S)[: z.shape[0]] + 0.5) / N
    lons = -180 + (np.arange(c0, c1 + 1, S)[: z.shape[1]] + 0.5) / N
    np.savez_compressed(cache, z=z, lats=lats, lons=lons)
    return z, lats, lons


def suave(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3 - 2 * t)


class Mapa:
    def __init__(self, z, lats, lons):
        z = z[::-1]  # norte arriba
        self.lats, self.lons = lats[::-1], lons
        self.z = z
        tierra = z > 0
        # Sombreado de la tierra (luz del noroeste) y mar por profundidad.
        gy, gx = np.gradient(np.where(tierra, z, 0) / 400.0)
        sombra = np.clip(0.78 + 0.9 * (-gx * 0.7 + gy * 0.7), 0.45, 1.12)
        prof = np.clip(-z, 0, 5000) / 5000.0
        mar = np.stack([np.interp(prof, [0, 0.05, 1], [c0, c1, c2]) for c0, c1, c2 in
                        ((34, 22, 7), (74, 52, 20), (138, 104, 48))], -1)
        tie = np.array(CREMA, dtype=np.float32)[None, None, :] * sombra[..., None]
        self.base = np.where(tierra[..., None], tie, mar).clip(0, 255).astype(np.float32)
        self.tierra = tierra

    def vista(self, lon_c, lat_c, span_lat):
        span_lon = span_lat * (W / MAP_H) / math.cos(math.radians(lat_c))
        lat0, lat1 = lat_c + span_lat / 2, lat_c - span_lat / 2
        lon0, lon1 = lon_c - span_lon / 2, lon_c + span_lon / 2
        dl = self.lats[0] - self.lats[1]
        dx = self.lons[1] - self.lons[0]
        y0 = (self.lats[0] - lat0) / dl
        y1 = (self.lats[0] - lat1) / dl
        x0 = (lon0 - self.lons[0]) / dx
        x1 = (lon1 - self.lons[0]) / dx
        return (x0, y0, x1, y1)

    def render(self, caja, prof_banda):
        x0, y0, x1, y1 = caja
        ix = np.clip(np.linspace(x0, x1, W), 0, self.z.shape[1] - 1.001)
        iy = np.clip(np.linspace(y0, y1, MAP_H), 0, self.z.shape[0] - 1.001)
        jx, jy = ix.astype(int), iy.astype(int)
        fx, fy = (ix - jx)[None, :], (iy - jy)[:, None]

        def bil(a):
            a00 = a[jy][:, jx]; a01 = a[jy][:, jx + 1]; a10 = a[jy + 1][:, jx]; a11 = a[jy + 1][:, jx + 1]
            if a.ndim == 3:
                f_x, f_y = fx[..., None], fy[..., None]
            else:
                f_x, f_y = fx, fy
            return (a00 * (1 - f_x) + a01 * f_x) * (1 - f_y) + (a10 * (1 - f_x) + a11 * f_x) * f_y

        rgb = bil(self.base)
        zz = bil(self.z)
        if prof_banda > 0:
            # Franja 0..prof_banda: naranja (más claro en lo somero).
            m = np.clip((zz + prof_banda) / 25.0, 0, 1) * np.clip(-zz / 8.0, 0, 1)
            k = np.clip(-zz / 150.0, 0, 1)[..., None]
            col = np.array(OCRE, np.float32) * (1 - 0.25 * k) + np.array((255, 214, 90), np.float32) * 0.0
            rgb = rgb * (1 - 0.92 * m[..., None]) + col * 0.92 * m[..., None]
        return Image.fromarray(rgb.clip(0, 255).astype(np.uint8))


def fuente(clave, tam):
    return ImageFont.truetype(L[clave], tam)


def centrado(d, y, texto, f, color, ancho=W - 100, inter=1.12):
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


def pastilla(im, y, texto, alfa=1.0, t=None, t0=None):
    """«Send this to your fishing mate», solo texto (24/12: el móvil dibujado
    con flecha parecía un carácter roto «▯→»). Con t0 entra con pop."""
    if t0 is not None:
        pop(im, t, t0, lambda c, d: pastilla(c, y, texto), alfa)
        return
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


def texto_pop(im, t, t0, y, texto, f, color, ancho=W - 100, inter=1.12):
    pop(im, t, t0, lambda c, d: centrado(d, y, texto, f, color, ancho=ancho, inter=inter))
    return centrado(ImageDraw.Draw(Image.new("RGBA", (1, 1))), y, texto, f, color, ancho=ancho, inter=inter)


def olas(d, t, y0=1340):
    """Dos líneas de olas que avanzan sin parar (puente y cierre nunca quietos)."""
    for k, (amp, lon, vel, dy) in enumerate(((16, 180, 160, 0), (11, 130, -120, 46))):
        pts = [(x, y0 + dy + amp * math.sin(2 * math.pi * (x + vel * t) / lon)) for x in range(0, W + 9, 8)]
        d.line(pts, fill=OCRE if k == 0 else CREMA, width=5, joint="curve")


def banda_arriba(im, titulo, sub, t=None, t0=None):
    """Sin t0 (gancho y portada del fotograma 0): quietos y legibles desde el
    primer fotograma. Con t0: título y subtítulo entran con pop."""
    d = ImageDraw.Draw(im)
    if t0 is not None:
        d.rectangle([0, 0, W, MAP_Y0], fill=NAVY)
        y = texto_pop(im, t, t0, 92, titulo, fuente("titulo", 96), BLANCO, inter=1.05)
        texto_pop(im, t, t0 + 0.2, y + 22, sub, fuente("negrita", 44), OCRE)
        return
    d.rectangle([0, 0, W, MAP_Y0], fill=NAVY)
    y = centrado(d, 92, titulo, fuente("titulo", 96), BLANCO, inter=1.05)
    centrado(d, y + 22, sub, fuente("negrita", 44), OCRE)


def etiqueta(im, x, y, texto, tam=34, t=None, t0=None):
    if t0 is not None:
        pop(im, t, t0, lambda c, d: etiqueta(c, x, y, texto, tam))
        return
    d = ImageDraw.Draw(im, "RGBA")
    f = fuente("negrita", tam)
    w = d.textlength(texto, font=f)
    d.rounded_rectangle([x - w / 2 - 16, y - tam * 0.75, x + w / 2 + 16, y + tam * 0.75], radius=10, fill=NAVY + (225,))
    d.text((x, y), texto, font=f, fill=CREMA, anchor="mm")


class Reel:
    def __init__(self, mapa, foto):
        self.m = mapa
        self.foto = foto
        self.nz = (172.4, -41.3, 14.2)      # toda NZ
        self.norte = (175.3, -36.9, 5.0)    # norte de la Isla Norte

    def camara(self, t):
        if t < T_ZOOM[0]:
            # zoom lento desde el fotograma 0 (algo se mueve siempre)
            k = t / T_ZOOM[0]
            return (self.nz[0], self.nz[1], self.nz[2] * (1.04 - 0.07 * k))
        k = suave((t - T_ZOOM[0]) / (T_ZOOM[1] - T_ZOOM[0]))
        a = (self.nz[0], self.nz[1], self.nz[2] * 0.97)
        lon = a[0] + (self.norte[0] - a[0]) * k
        lat = a[1] + (self.norte[1] - a[1]) * k
        span = math.exp(math.log(a[2]) + (math.log(self.norte[2]) - math.log(a[2])) * k)
        if t > T_ZOOM[1]:
            span *= 1 - 0.04 * (t - T_ZOOM[1]) / (T_FOTO - T_ZOOM[1])
        return (lon, lat, span)

    def a_pixel(self, lon, lat, cam):
        lon_c, lat_c, span = cam
        span_lon = span * (W / MAP_H) / math.cos(math.radians(lat_c))
        x = (lon - (lon_c - span_lon / 2)) / span_lon * W
        y = MAP_Y0 + ((lat_c + span / 2) - lat) / span * MAP_H
        return x, y

    def fotograma(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        if t < T_FOTO:
            cam = self.camara(t)
            prof = 150 * suave(0.25 + 0.75 * t / T_LLENA) if t < T_LLENA else 150
            prof = max(prof, 60)
            im.paste(self.m.render(self.m.vista(*cam), prof), (0, MAP_Y0))
            d = ImageDraw.Draw(im, "RGBA")
            if t < T_ZOOM[0] + 0.3:
                banda_arriba(im, "Where do kahawai live?", "Harbours, estuaries, river mouths")
                # contador abajo
                y, xc = 1330, 800
                tp = f"0 – {int(round(prof))} m"

                def contador(c, dd):
                    dd.rounded_rectangle([xc - 220, y, xc + 220, y + 150], radius=26, fill=NAVY + (235,))
                    dd.text((xc, y + 40), "DEPTH", font=fuente("negrita", 32), fill=CREMA, anchor="mm")
                    dd.text((xc, y + 100), tp, font=fuente("titulo", 72), fill=OCRE, anchor="mm")
                pop(im, t, 0.5, contador)
                alfa = min(1.0, max(0.0, (t - 0.9) / 0.3), max(0.0, (6.9 - t) / 0.3))
                # Abajo, encima de los créditos: no tapa la costa (Mikel, 24/12).
                alfa = max(0.0, min(1.0, (6.9 - t) / 0.3))
                pastilla(im, 1545, "Send this to your fishing mate", alfa, t=t, t0=1.0)
            else:
                banda_arriba(im, "Spawning: January–February", "Off the northern North Island", t, T_ZOOM[0] + 0.3)
                for i, (nombre, lon, lat) in enumerate((("Northland", 173.75, -35.45), ("Auckland", 174.76, -36.85),
                                                        ("Bay of Plenty", 176.7, -37.6))):
                    x, y = self.a_pixel(lon, lat, cam)
                    if 80 < x < W - 80 and MAP_Y0 + 40 < y < H - 120:
                        etiqueta(im, x, y, nombre, t=t, t0=T_ZOOM[1] - 0.6 + 0.2 * i)
                def mes(c, dd):
                    dd.rounded_rectangle([110, 1500, W - 110, 1610], radius=24, fill=NAVY + (235,))
                    dd.text((W / 2, 1555), "That's next month", font=fuente("titulo", 58), fill=OCRE, anchor="mm")
                pop(im, t, T_ZOOM[1], mes)
            d.text((W - 24, H - 250), "Bathymetry: GEBCO 2026 Grid · Habitat & spawning: MPI",
                   font=fuente("normal", 24), fill=CREMA, anchor="rm")
            return im
        if t < T_PUENTE:
            im.paste(self.foto_frame(t), (0, 0))
            return im
        if t < T_CIERRE:
            return self.puente(t)
        return self.cierre(t)

    def foto_frame(self, t):
        im = Image.new("RGB", (W, H), NAVY)
        k = (t - T_FOTO) / (T_PUENTE - T_FOTO)
        # Pez: zoom lento.
        esc = 1.45 + 0.30 * k  # Ken Burns claro (24/12: antes casi no se movía)
        fw = int(self.foto.width * esc)
        fh = int(self.foto.height * esc)
        f = self.foto.resize((fw, fh), Image.LANCZOS)
        cx = min(max(W / 2 + (fw - W) * (0.2 + 0.6 * k), W / 2), fw - W / 2)
        cy = fh * 0.40
        recorte = f.crop((int(cx - W / 2), int(cy - 330), int(cx + W / 2), int(cy + 330)))
        im.paste(recorte, (0, 430))
        d = ImageDraw.Draw(im, "RGBA")
        d.rectangle([0, 0, W, 430], fill=NAVY)
        y = texto_pop(im, t, T_FOTO, 70, "Kahawai size & bag limits?", fuente("titulo", 84), BLANCO, inter=1.05)
        texto_pop(im, t, T_FOTO + 0.2, y + 18, "Arripis trutta", fuente("normal", 40), OCRE)
        d.text((W - 20, 1078), "Photo: Lek Khauv, CC BY 4.0, Wikimedia Commons", font=fuente("normal", 24),
               fill=CREMA, anchor="rb")
        y = 1120
        y = texto_pop(im, t, T_FOTO + 0.4, y, "They're set for each MPI fishing area, and they change.", fuente("negrita", 60), BLANCO,
                     ancho=W - 140)
        y = texto_pop(im, t, T_FOTO + 1.4, y + 24,
                      "Auckland / Kermadec · Central · Challenger · South-East · Kaikōura · Southland",
                      fuente("negrita", 46), OCRE, ancho=W - 140)
        texto_pop(im, t, T_FOTO + 2.6, y + 26, "Check yours in the NZ Fishing Rules app before you go.",
                  fuente("normal", 50), CREMA, ancho=W - 160)
        return im

    def puente(self, t):
        im = Image.new("RGB", (W, H), COBALTO)
        d = ImageDraw.Draw(im)
        y = 740
        texto_pop(im, t, T_PUENTE, y, "Knowing where they live is half of it", fuente("negrita", 46), CREMA)
        texto_pop(im, t, T_PUENTE + 0.2, y + 110, "Tide, swell, wind, light and water temperature for your bit of coast",
                  fuente("titulo", 62), BLANCO, ancho=W - 160)
        olas(d, t)
        return im

    def cierre(self, t=T_CIERRE + 1.0):
        im = Image.new("RGB", (W, H), COBALTO)
        d = ImageDraw.Draw(im)
        texto_pop(im, t, T_CIERRE, 600, "Costaviva tells you", fuente("titulo", 86), BLANCO)
        texto_pop(im, t, T_CIERRE + 0.15, 700, "when to go", fuente("titulo", 86), OCRE)
        s = 1 + 0.045 * math.sin((t - T_CIERRE) * 2 * math.pi * 1.4)  # el botón late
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
    z, lats, lons = gebco(os.path.join(sal, "gebco_nz.npz"))
    foto = Image.open(os.path.join(RAIZ, "assets", "img", "especies", "nz-kahawai.webp")).convert("RGB")
    reel = Reel(Mapa(z, lats, lons), foto)
    n = int(round(DUR * FPS))
    if os.environ.get("SOLO"):
        for t in map(float, os.environ["SOLO"].split(",")):
            reel.fotograma(t).save(os.path.join(sal, f"f{t:05.2f}.png"))
        return
    wav = os.path.join(sal, "musica.wav")
    # ACE-Step: una pista propia (id «reel-especie-nz-kahawai»); si no puede, la sintetizada «pesca».
    musica.guardar(wav, DUR, 7, "pesca", reel=os.environ.get("REEL_ID", "reel-especie-nz-kahawai"), animo="base", cierre=DUR - T_CIERRE)
    mp4 = os.path.join(sal, "kahawai.mp4")
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}",
                          "-r", str(FPS), "-i", "-", "-i", wav, "-c:v", "libx264", "-pix_fmt", "yuv420p",
                          "-crf", "20", "-preset", "medium", "-c:a", "aac", "-b:a", "160k", "-shortest",
                          "-movflags", "+faststart", mp4], stdin=subprocess.PIPE)
    for i in range(n):  # sin fotograma de cierre fijo: el cierre también se mueve
        p.stdin.write(reel.fotograma(i / FPS).tobytes())
    p.stdin.close()
    p.wait()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=2,scale=216:384,tile=8x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "kahawai-hoja.jpg")], check=True)
    print(mp4)


if __name__ == "__main__":
    main()
