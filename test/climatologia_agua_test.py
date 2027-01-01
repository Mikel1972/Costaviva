"""test/climatologia_agua_test.py — climatología del agua de cada spot
(scripts/fuentes/climatologia-agua.py, 2026-12-09). Sin red, solo numpy.

Comprueba el calendario de 366 días (el mismo índice que indiceDia() de
assets/js/avisos-agua.js), el percentil tipo 7, la ventana de 11 días de
Hobday, el suavizado circular de 31 días, que sin años suficientes no se
inventa nada, la forma del fichero y que los datasets son los de Copernicus
Marine (nunca Open-Meteo). Lo corre tests.yml
(`python -I test/climatologia_agua_test.py`).
"""
import importlib.util
import math
import os
import unittest
from datetime import date, timedelta

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA = os.path.join(RAIZ, "scripts", "fuentes", "climatologia-agua.py")


def cargar():
    spec = importlib.util.spec_from_file_location("climatologia_agua", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class PruebasClimatologiaAgua(unittest.TestCase):
    def setUp(self):
        self.m = cargar()

    def test_calendario_366(self):
        m = self.m
        self.assertEqual(m.indice_dia(date(2025, 1, 1)), 0)
        self.assertEqual(m.indice_dia(date(2024, 2, 29)), 59)
        self.assertEqual(m.indice_dia(date(2025, 3, 1)), 60)
        self.assertEqual(m.indice_dia(date(2026, 8, 20)), 232)  # igual que el test de JS
        self.assertEqual(m.indice_dia(date(2025, 12, 31)), 365)
        self.assertEqual(m.fecha_en(2025, 59), date(2025, 3, 1))  # 29-F de un año no bisiesto
        self.assertEqual(m.fecha_en(2024, 59), date(2024, 2, 29))

    def test_percentil_tipo_7(self):
        m = self.m
        self.assertEqual(m.percentil([1, 2, 3, 4, 5], 0.5), 3)
        self.assertAlmostEqual(m.percentil([1, 2, 3, 4, 5], 0.9), 4.6)
        self.assertAlmostEqual(m.percentil([5, 1, math.nan, 3], 0.1), 1.4)
        self.assertTrue(math.isnan(m.percentil([], 0.9)))
        v = np.random.default_rng(3).normal(size=101)
        self.assertAlmostEqual(m.percentil(v, 0.9), float(np.percentile(v, 90)))

    def serie(self, f, desde=date(2015, 12, 1), hasta=date(2026, 1, 31)):
        n = (hasta - desde).days + 1
        return desde, np.array([f(desde + timedelta(days=k)) for k in range(n)], dtype=np.float64)

    def test_ventana_de_11_dias_sin_suavizar(self):
        m = self.m
        # El valor de cada día = su día del mes: el 15 de un mes ve 10..20.
        inicio, v = self.serie(lambda d: float(d.day))
        media, p10, p90 = m.climatologia(inicio, v, 2016, 2025, suavizado=1)
        i = m.indice_dia(date(2020, 6, 15))
        self.assertAlmostEqual(media[i], 15)
        vals = list(range(10, 21)) * 10
        self.assertAlmostEqual(p10[i], float(np.percentile(vals, 10)))
        self.assertAlmostEqual(p90[i], float(np.percentile(vals, 90)))
        # Solo cuentan los años de referencia: un 2015 o un 2026 raros no
        # cambian el verano (en los primeros y últimos días del año la
        # ventana sí toma los días vecinos del año de al lado, como Hobday).
        _, v2 = self.serie(lambda d: 100.0 if d.year in (2015, 2026) else float(d.day))
        media2, _, _ = m.climatologia(inicio, v2, 2016, 2025, suavizado=1)
        self.assertAlmostEqual(media2[i], media[i])
        self.assertGreater(media2[m.indice_dia(date(2020, 1, 2))], media[m.indice_dia(date(2020, 1, 2))])

    def test_estacion_suave(self):
        m = self.m
        inicio, v = self.serie(lambda d: 16 + 4 * math.sin(2 * math.pi * (d.timetuple().tm_yday - 120) / 365.25))
        media, p10, p90 = m.climatologia(inicio, v, 2016, 2025)
        self.assertEqual(int(np.isfinite(media).sum()), 366)
        self.assertTrue(np.all(p10 <= media + 1e-9) and np.all(media <= p90 + 1e-9))
        # Máximo hacia finales de julio (día ~211), mínimo hacia finales de enero.
        self.assertTrue(190 <= int(np.argmax(media)) <= 230, int(np.argmax(media)))
        self.assertTrue(np.argmin(media) < 40 or np.argmin(media) > 350)

    def test_suavizado_circular(self):
        m = self.m
        a = np.zeros(366)
        a[0] = 31.0
        s = m.suavizar_circular(a, 31)
        self.assertAlmostEqual(s[0], 1.0)
        self.assertAlmostEqual(s[365], 1.0)  # da la vuelta al año
        self.assertAlmostEqual(s[15], 1.0)
        self.assertAlmostEqual(s[16], 0.0)
        b = np.full(366, np.nan)
        b[:5] = 1
        self.assertTrue(math.isnan(m.suavizar_circular(b, 31)[2]))  # < 2/3 con dato

    def test_sin_anios_suficientes_no_se_inventa(self):
        m = self.m
        # Solo 2023-2025 con dato: 3 años < MIN_ANIOS -> todo NaN.
        inicio, v = self.serie(lambda d: 15.0 if d.year >= 2023 else math.nan)
        media, p10, p90 = m.climatologia(inicio, v, 2016, 2025)
        self.assertEqual(int(np.isfinite(p90).sum()), 0)
        # Un año con menos de 8 de los 11 días no cuenta para ese día.
        inicio, v = self.serie(lambda d: 15.0 if (d.year >= 2019 or d.day % 2) else math.nan)
        media, _, _ = m.climatologia(inicio, v, 2016, 2025, suavizado=1)
        self.assertTrue(np.isfinite(media[m.indice_dia(date(2020, 5, 10))]))

    def test_fichero_y_fuentes(self):
        m = self.m
        j = m.fichero_spot("es", "mundaka", [43.44, -2.69], 2016, 2025,
                           np.full(366, 15.123), np.full(366, 14.0), np.full(366, np.nan))
        self.assertEqual(j["fuentes"], {"agua": "copernicus-ibi-my"})
        self.assertEqual(j["dataset"], "cmems_mod_ibi_phy-temp_my_0.027deg_P1D-m")
        self.assertEqual(j["doi"], "10.48670/moi-00029")
        self.assertEqual(j["atribucion"], "Generated using E.U. Copernicus Marine Service Information")
        self.assertEqual(j["periodo"], [2016, 2025])
        self.assertEqual(len(j["media"]), 366)
        self.assertEqual(j["media"][0], 15.12)
        self.assertIsNone(j["p90"][0])
        self.assertFalse(m.completo(j, 2016, 2025))  # sin p90 no vale
        j["p90"] = [16.0] * 366
        self.assertTrue(m.completo(j, 2016, 2025))
        self.assertFalse(m.completo(j, 2017, 2026))  # otro periodo: se rehace
        nz = m.REGIONES["nz"]
        self.assertEqual(nz["dataset"], "cmems_mod_glo_phy_my_0.083deg_P1D-m")
        self.assertEqual(nz["doi"], "10.48670/moi-00021")
        for r in m.REGIONES.values():
            self.assertTrue(r["fuente"].startswith("copernicus"))
            self.assertNotIn("open", r["dataset"].lower())

    def test_celda_cercana(self):
        m = self.m
        lats = np.arange(43.0, 44.0, 0.1)
        lons = np.arange(-3.0, -2.0, 0.1)
        masc = np.zeros((len(lats), len(lons)), dtype=bool)
        masc[6, 4] = True
        self.assertEqual(m.celda_cercana(lats, lons, masc, 43.5, -2.6), (6, 4))
        self.assertIsNone(m.celda_cercana(lats, lons, np.zeros_like(masc), 43.5, -2.6))


if __name__ == "__main__":
    unittest.main()
