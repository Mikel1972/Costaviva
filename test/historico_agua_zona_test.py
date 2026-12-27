"""test/historico_agua_zona_test.py — histórico del agua de una zona
(scripts/fuentes/historico-agua-zona.py, 2026-12-27). Sin red, solo numpy.
Lo corre tests.yml (`python -I test/historico_agua_zona_test.py`).
"""
import importlib.util
import os
import unittest
from datetime import date, timedelta

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA = os.path.join(RAIZ, "scripts", "fuentes", "historico-agua-zona.py")


def cargar():
    spec = importlib.util.spec_from_file_location("historico_agua_zona", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class PruebasHistoricoAgua(unittest.TestCase):
    def setUp(self):
        self.m = cargar()

    def test_resumen_anual(self):
        inicio = date(1995, 1, 1)
        dias = (date(1996, 12, 31) - inicio).days + 1
        v = np.full(dias, 20.0)
        k = (date(1996, 2, 20) - inicio).days
        v[k:k + 3] = [24.5, 25.3, 24.1]
        v[400] = np.nan
        r = self.m.resumen_anual(inicio, v)
        self.assertEqual(sorted(r), [1995, 1996])
        self.assertEqual(r[1995]["max"], 20.0)
        self.assertEqual(r[1996]["max"], 25.3)
        self.assertEqual(r[1996]["fecha_max"], "1996-02-21")
        self.assertEqual(r[1996]["dias_24"], 3)
        self.assertEqual(r[1996]["dias_25"], 1)
        self.assertEqual(r[1996]["dias"], 365)

    def test_anio_incompleto_no_cuenta(self):
        inicio = date(2026, 1, 1)
        r = self.m.resumen_anual(inicio, np.full(200, 21.0))
        self.assertEqual(r, {})

    def test_media_spots_ignora_nan(self):
        a = np.array([[20.0, np.nan], [22.0, 24.0]])
        self.assertEqual(list(self.m.media_spots(a)), [21.0, 24.0])

    def test_md(self):
        inicio = date(1995, 1, 1)
        v = np.full(365, 21.0)
        r = self.m.resumen_anual(inicio, v)
        md = self.m.texto_md("hauraki", 1995, 1995, r, {"nz-x": r}, {"nz-x": [-36.7, 175.0]})
        self.assertIn("| 1995 |", md)
        self.assertIn("Copernicus Marine", md)
        self.assertNotIn("open-meteo", md.lower())


if __name__ == "__main__":
    unittest.main()
