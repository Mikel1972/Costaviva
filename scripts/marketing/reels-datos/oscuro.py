"""Estilo común de los formatos nuevos (2026-12-13): fondo oscuro y el dato
brillando encima, con la fecha u hora siempre a la vista (técnica de
mapped.earth; el arte, los colores y el cierre son de Costaviva).

- `Oscuro`: Video con tierra y costa oscuras.
- `resplandor`: halo alrededor de lo que brilla (frentes, bandas, luces).
Las utilidades puras (config, km, cercano, componentes) están en geo.py.
"""
import numpy as np
from PIL import Image, ImageFilter

import comun
import video
from geo import cercano, componentes, config, km  # noqa: F401 (las usan los formatos)


def resplandor(intensidad, color, radio=7.0, nucleo=1.0, halo=1.3):
    """RGB (MH, W, 3) de luz: núcleo nítido + halo difuso. intensidad 0..1."""
    i = np.clip(intensidad, 0, 1).astype(np.float32)
    im = Image.fromarray((i * 255).astype(np.uint8), "L")
    d = np.asarray(im.filter(ImageFilter.GaussianBlur(radio)), np.float32) / 255
    luz = np.clip(nucleo * i + halo * d, 0, 1.6)
    return luz[..., None] * np.array(color, np.float32)


def pantalla(base, luz):
    """Mezcla «pantalla»: la luz se suma sin quemar."""
    luz = np.clip(luz, 0, 255)
    return 255 - (255 - base) * (255 - luz) / 255


class Oscuro(video.Video):
    fondo_tierra = (34, 39, 54)   # algo más clara que el mar sin dato, para que se lea la costa
    color_costa = (86, 102, 138)
    paleta = "noche"
