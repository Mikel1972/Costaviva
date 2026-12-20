"""Partes puras en Python del robot de reels de datos (2026-12-12)."""
import os
import sys

RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts", "marketing", "reels-datos")
sys.path.insert(0, RAIZ)
import comun  # noqa: E402
from corrientes.analizar import cambios_de_sentido  # noqa: E402

assert comun.escala(13.2, 14.1) == (11.0, 17.0), comun.escala(13.2, 14.1)
assert comun.escala(12.0, 21.5) == (12.0, 22.0)
lon0, lat0, lon1, lat1 = comun.caja(comun.zona("galicia-rias-baixas")[0])
assert lat1 - lat0 == 1.35 or abs(lat1 - lat0 - 1.35) < 1e-9
x, y = comun.a_pixel((lon0, lat0, lon1, lat1), lon0, lat1)
assert (round(x), round(y)) == (0, comun.MAP_Y0)
assert cambios_de_sentido([0.5, 0.3, 0.05, -0.05, -0.4, -0.2, 0.3]) == 2
assert cambios_de_sentido([0.5, 0.08, -0.08, 0.5]) == 0, "el ruido cerca de 0 no cuenta"
FORMATOS = ("sst", "temporal", "corrientes", "frentes", "bonito", "afloramiento", "pluma", "viento", "faros", "vacia")
for z in comun.zonas()["zonas"]:
    assert all(f in FORMATOS for f in comun.formatos_de(z)), z["id"]

# --- Formatos nuevos (2026-12-13) ---------------------------------------
import numpy as np  # noqa: E402
import geo  # noqa: E402
from frentes.analizar import frentes, gradiente, mediana3  # noqa: E402
from afloramiento.analizar import indice_afloramiento, rumbo_desde  # noqa: E402
from pluma.analizar import compuesto, distancias, pluma  # noqa: E402
from viento.analizar import galerna, clase  # noqa: E402

# Manchas unidas (8 vecinos).
m = np.array([[1, 1, 0, 0], [0, 1, 0, 1], [0, 0, 0, 1]], bool)
et, tam = geo.componentes(m)
assert sorted(tam[1:].tolist()) == [2, 3], tam
assert geo.cercano([["A", 0, 0], ["B", 1, 1]], 0.9, 0.9)[0] == "B"

# Frente: escalón de 2 °C en 10 km (0,1° de longitud a 43°N ≈ 8 km) sale; campo liso, no.
lats = np.arange(43.5, 42.5, -0.02)
lons = np.arange(-10.0, -9.0, 0.02)
LA, LO = np.meshgrid(lats, lons, indexing="ij")
t = (14 + 2 / (1 + np.exp(-(LO + 9.5) / 0.02))).astype(np.float32)
g, gx, gy = gradiente(mediana3(t), lats, lons)
assert np.nanmax(g) > 0.2 and np.nanmax(gx) > 0, np.nanmax(g)
f, *_ = frentes(t, lats, lons, 0.1)
assert f.any() and abs(float(LO[f].mean()) + 9.5) < 0.05
liso = (14 + 0.001 * (LO + 10)).astype(np.float32)
assert not frentes(liso, lats, lons, 0.1)[0].any()
t2 = t.copy(); t2[:, :10] = np.nan  # tierra al oeste: el borde con tierra no es frente
assert not np.isfinite(gradiente(t2, lats, lons)[0][:, 9]).any()

# Afloramiento: viento del norte (tensión hacia el sur) = positivo; 0,1 N/m² a 42°N ≈ 1000 m³/s/km.
ia = indice_afloramiento(-0.1, 42.0)
assert 900 < ia < 1100, ia
assert indice_afloramiento(0.1, 42.0) < 0
assert round(rumbo_desde(0, -5)) == 0 and round(rumbo_desde(-5, 0)) == 90

# Pluma: compuesto con lo último sin nubes (≤ 4 días) y unida a la boca.
pila = np.full((3, 5, 5), np.nan, np.float32)
pila[0] = 1.0
pila[2, :2] = 9.0
c, e = compuesto(pila)
assert c[2, 0, 0] == 9.0 and e[2, 0, 0] == 0 and c[2, 4, 4] == 1.0 and e[2, 4, 4] == 2
la = np.arange(42.0, 41.9, -0.01)[:5]
lo = np.arange(-9.0, -8.95, 0.01)[:5]
d = distancias(la, lo, -9.0, 42.0)
campo = np.full((5, 5), 1.0, np.float32); campo[:3, :3] = 10.0
assert pluma(campo, d).sum() == 9
assert pluma(np.full((5, 5), np.nan, np.float32), d) is None, "sin dato junto a la boca no se mide"

# Viento: levante/poniente y giro de galerna.
assert clase("estrecho", -5, 0) == "levante" and clase("estrecho", 5, 0) == "poniente" and clase("estrecho", 0.5, 3) == "calma"
lect = [{"kn": 8, "dir": 160}, {"kn": 9, "dir": 170}, {"kn": 28, "dir": 300}, {"kn": 25, "dir": 310}]
assert galerna(lect)["indice"] == 2
assert galerna([{"kn": 8, "dir": 300}, {"kn": 28, "dir": 300}]) is None, "sin sur antes no es galerna"
# Rótulo «Mándaselo a quien pesca contigo» (2026-12-20): solo en su ventana, con fundido.
import sellos  # noqa: E402
gc = {"compartir": {"texto": "Mándaselo a quien pesca contigo", "desde": 5, "hasta": 7.5}}
assert sellos.alfa_compartir(gc, 4.0) == 0 and sellos.alfa_compartir(gc, 8.0) == 0
assert sellos.alfa_compartir(gc, 6.0) == 1.0 and 0 < sellos.alfa_compartir(gc, 5.1) < 1
assert sellos.alfa_compartir({}, 6.0) == 0, "sin `compartir` no hay rótulo"
print("reels_datos_test ok")
