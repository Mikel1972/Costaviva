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
for z in comun.zonas()["zonas"]:
    assert all(f in ("sst", "temporal", "corrientes") for f in comun.formatos_de(z)), z["id"]
print("reels_datos_test ok")
