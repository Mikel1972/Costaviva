"""Máscara de tierra de cada zona (una vez, a mano; se comitea el PNG).

GEBCO_2026 (15", ~460 m; dominio público, se cita «GEBCO Compilation Group
(2026) GEBCO 2026 Grid») por OPeNDAP de CEDA, como reel-fondo. Para cada zona
de zonas.json guarda mascaras/<id>.png: gris de 8 bits del tamaño del mapa del
vídeo (1080 x MAP_H), 255 = tierra, con la costa suavizada (supermuestreo 3x).
La temperatura del agua de Copernicus es más gruesa (2-5 km): con esta
máscara la costa sale fina y los pueblos caen en su sitio.

Uso:  python preparar_mascaras.py [id ...]     (sin ids = todas)
      python preparar_mascaras.py --hoja salida.png   (vista previa con los rótulos)
"""
import math
import os
import sys
import urllib.parse
import urllib.request

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import comun  # noqa: E402
import geo  # noqa: E402

GEBCO_DAP = ("https://dap.ceda.ac.uk/thredds/dodsC/bodc/gebco/global/gebco_2026/"
             "ice_surface_elevation/netcdf/GEBCO_2026.nc")
N = 240  # celdas por grado


def gebco(lon0, lat0, lon1, lat1):
    f0, f1 = math.floor((lat0 + 90) * N) - 1, math.ceil((lat1 + 90) * N) + 1
    c0, c1 = math.floor((lon0 + 180) * N) - 1, math.ceil((lon1 + 180) * N) + 1
    trozos = []
    paso = 400  # filas por petición (el servidor corta respuestas muy grandes)
    for a in range(f0, f1 + 1, paso):
        b = min(f1, a + paso - 1)
        r = urllib.parse.quote(f"[{a}:1:{b}][{c0}:1:{c1}]")
        with urllib.request.urlopen(f"{GEBCO_DAP}.ascii?elevation{r}", timeout=180) as resp:
            texto = resp.read().decode()
        filas = [l for l in texto.split("\n") if l.startswith("[")]
        trozos.append(np.array([[float(x) for x in l.split(",")[1:]] for l in filas], dtype=np.float32))
    z = np.concatenate(trozos)  # sur -> norte
    lats = -90 + (np.arange(f0, f1 + 1) + 0.5) / N
    lons = -180 + (np.arange(c0, c1 + 1) + 0.5) / N
    return z, lats, lons


def mascara(z, aumento=1, datos=None):
    """aumento > 1: máscara fina (aumento × el tamaño del mapa) para acercar la
    cámara dentro de la caja (temporal de costa, 2026-12-17)."""
    lon0, lat0, lon1, lat1 = comun.caja(z)
    e, lats, lons = datos or gebco(lon0, lat0, lon1, lat1)
    S = 3 if aumento == 1 else 2
    w, h = comun.W * aumento, comun.MAP_H * aumento
    xs = lon0 + (np.arange(w * S) + 0.5) / (w * S) * (lon1 - lon0)
    ys = lat1 - (np.arange(h * S) + 0.5) / (h * S) * (lat1 - lat0)
    ix = np.clip(np.round((xs - lons[0]) * N).astype(int), 0, len(lons) - 1)
    iy = np.clip(np.round((ys - lats[0]) * N).astype(int), 0, len(lats) - 1)
    tierra = (e[iy][:, ix] > 0).astype(np.float32)
    m = tierra.reshape(h, S, w, S).mean(axis=(1, 3))
    return Image.fromarray(np.round(m * 255).astype(np.uint8), "L")


def main():
    args = sys.argv[1:]
    todas = comun.zonas()["zonas"]
    if args[:1] == ["--hoja"]:
        return hoja(args[1], todas)
    ids = args or [z["id"] for z in todas]
    for z in todas:
        if z["id"] not in ids:
            continue
        datos = gebco(*comun.caja(z))
        im = mascara(z, datos=datos)
        ruta = os.path.join(comun.AQUI, "mascaras", f"{z['id']}.png")
        im.save(ruta, optimize=True)
        print(z["id"], comun.caja(z), f"{os.path.getsize(ruta) // 1024} KB", flush=True)
        # Zonas con acercamiento de cámara (formatos-zonas.json temporal.<id>.zoom): también la fina.
        aumento = ((geo.config("temporal", z["id"]) or {}).get("mascaraAumento"))
        if aumento:
            ruta = os.path.join(comun.AQUI, "mascaras", f"{z['id']}-x{aumento}.png")
            mascara(z, aumento, datos).save(ruta, optimize=True)
            print(f"  fina x{aumento}: {os.path.getsize(ruta) // 1024} KB", flush=True)


def hoja(salida, todas):
    """Vista previa de todas las zonas con sus rótulos, para afinar cajas."""
    from PIL import ImageDraw, ImageFont
    L = comun.letras()
    f = ImageFont.truetype(L["negrita"], 34)
    mini = []
    for z in todas:
        ruta = os.path.join(comun.AQUI, "mascaras", f"{z['id']}.png")
        if not os.path.exists(ruta):
            continue
        im = Image.new("RGB", (comun.W, comun.H), comun.NAVY)
        m = np.asarray(Image.open(ruta), np.float32)[..., None] / 255
        mapa = (1 - m) * np.array([43, 143, 191]) + m * np.array(comun.CREMA)
        im.paste(Image.fromarray(mapa.astype(np.uint8)), (0, comun.MAP_Y0))
        d = ImageDraw.Draw(im)
        c = comun.caja(z)
        for nombre, lon, lat, lado in z["lugares"]:
            x, y = comun.a_pixel(c, lon, lat)
            d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=comun.NAVY)
            d.text((x + 16 if lado == "d" else x - 16, y), nombre, font=f, fill=comun.NAVY, anchor="lm" if lado == "d" else "rm")
        d.text((40, 200), z["id"], font=ImageFont.truetype(L["titulo"], 70), fill=comun.CREMA)
        mini.append(im.resize((360, 640)))
    cols = 5
    filas = math.ceil(len(mini) / cols)
    out = Image.new("RGB", (cols * 370, filas * 650), (30, 30, 30))
    for i, t in enumerate(mini):
        out.paste(t, ((i % cols) * 370, (i // cols) * 650))
    out.save(salida)


if __name__ == "__main__":
    main()
