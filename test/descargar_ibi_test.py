"""test/descargar_ibi_test.py — mar de los spots sin Open-Meteo (2026-12-05)
en scripts/fuentes/descargar-ibi.py. Sin red, solo numpy.

Comprueba que el oleaje pide el mar de fondo (VHM0_SW1, VTM01_SW1,
VMDR_SW1), que --region nz usa Copernicus GLOBAL y escribe en
mar/nz/spots.json, y que el paso del oleaje de GLOBAL (cada 3 h) a horario
solo interpola entre dos valores del modelo (las direcciones por vectores),
sin inventar nada antes del primero, después del último ni sobre huecos.
Lo corre tests.yml (`python -I test/descargar_ibi_test.py`).
"""
import importlib.util
import math
import os
import unittest

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA = os.path.join(RAIZ, "scripts", "fuentes", "descargar-ibi.py")


def cargar():
    spec = importlib.util.spec_from_file_location("descargar_ibi", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class PruebasDescargarIbi(unittest.TestCase):
    def setUp(self):
        self.m = cargar()

    def test_variables_y_regiones(self):
        m = self.m
        for v in ("VHM0_SW1", "VTM01_SW1", "VMDR_SW1"):
            self.assertIn(v, m.VARS_OLA)
        self.assertEqual(m.REGIONES["es"]["ds_ola"], "cmems_mod_ibi_wav_anfc_0.027deg_PT1H-i")
        nz = m.REGIONES["nz"]
        self.assertEqual(nz["ds_ola"], "cmems_mod_glo_wav_anfc_0.083deg_PT3H-i")
        self.assertEqual(nz["ds_fis"], "cmems_mod_glo_phy_anfc_0.083deg_PT1H-m")
        self.assertEqual(nz["horas_ola"], 3)
        self.assertEqual(nz["spots"], os.path.join("mar", "nz", "spots.json"))
        self.assertEqual(set(nz["dois"]), {"10.48670/moi-00017", "10.48670/moi-00016"})
        # Las cajas de NZ (latitud negativa) no se pisan con las de España.
        self.assertTrue(m.clave_caja(-36.9, 174.8).startswith("-"))

    def test_rellenar_horas_lineal_y_sin_inventar(self):
        nan = np.nan
        fila = np.array([[nan, 1.0, nan, nan, 4.0, nan, nan, nan, nan, nan, 7.0, nan]], dtype=np.float32)
        r = self.m.rellenar_horas(fila, 3)[0]
        self.assertTrue(math.isnan(r[0]))           # antes del primero
        self.assertAlmostEqual(float(r[2]), 2.0, places=5)
        self.assertAlmostEqual(float(r[3]), 3.0, places=5)
        self.assertTrue(np.isnan(r[5:10]).all())    # hueco de 6 h: nada
        self.assertTrue(math.isnan(r[11]))          # después del último

    def test_rellenar_horas_direcciones_por_vectores(self):
        nan = np.nan
        fila = np.array([[350.0, nan, nan, 20.0]], dtype=np.float32)
        r = self.m.rellenar_horas(fila, 3, direccion=True)[0]
        # De 350° a 20° pasa por el norte, no por el sur.
        circ = lambda a, b: abs((a - b + 180) % 360 - 180)
        self.assertLess(circ(float(r[1]), 0.0), 0.6)
        self.assertLess(circ(float(r[2]), 10.0), 0.6)

    def test_paso_1_no_toca(self):
        fila = np.array([[1.0, np.nan, 3.0]], dtype=np.float32)
        r = self.m.rellenar_horas(fila, 1)
        self.assertTrue(math.isnan(r[0][1]))


if __name__ == "__main__":
    unittest.main()
