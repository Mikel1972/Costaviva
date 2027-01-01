"""test/simulaciones_test.py — parte en Python de las simulaciones por
variable (scripts/simulaciones/prevision-copernicus.py e
historico-claridad.py, 2026-12-09). Sin red, solo numpy.

Comprueba que el frente térmico previsto usa el MISMO cálculo que la capa
〰 Frentes (descargar-capas.py), la distancia al frente, que la celda de
clorofila del satélite queda fuera de la franja costera, y que el modo
--prueba deja ficheros con la forma que lee simular.mjs. Lo corre tests.yml
(`python -I test/simulaciones_test.py`).
"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(RAIZ, "scripts", "simulaciones")


def cargar(nombre, fichero):
    spec = importlib.util.spec_from_file_location(nombre, os.path.join(DIR, fichero))
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


class PruebasSimulaciones(unittest.TestCase):
    def setUp(self):
        self.p = cargar("prevision_copernicus", "prevision-copernicus.py")
        self.p.CAPAS.usar_region("es")

    def test_mismo_calculo_que_la_capa(self):
        p = self.p
        # Un escalón de 2 °C entre dos filas: frente térmico en esa línea,
        # igual que calcular_frentes de la capa.
        cfg = p.CAPAS.FRENTES
        temp = np.full((40, 40), 15.0)
        temp[20:, :] = 13.0
        lats = 44.0 - (np.arange(40) + 0.5) * cfg["paso"]
        m = p.mascara_frente_termico(temp, lats, cfg)
        u = np.zeros_like(temp)
        cod, _ = p.CAPAS.calcular_frentes(np.full_like(temp, np.nan), None, temp, u, u, lats)
        capa = (cod & p.CAPAS.BIT["frente_termico"]) > 0
        np.testing.assert_array_equal(m, capa & (cod != 255))
        self.assertTrue(m[19:21, 5:35].all())
        self.assertFalse(m[5, :].any())

    def test_distancia_al_frente(self):
        p = self.p
        lats = np.array([44.0, 43.9, 43.8])
        lons = np.array([-3.0, -2.9, -2.8])
        m = np.zeros((3, 3), dtype=bool)
        m[0, 2] = True  # frente en 44.0 N, 2.8 O
        d = p.distancias_frente(m, lats, lons, [{"id": "a", "lat": 43.8, "lon": -2.8}, {"id": "b", "lat": 40.0, "lon": -2.8}])
        self.assertAlmostEqual(d["a"], 22.2, delta=0.3)
        self.assertIsNone(d["b"])  # a más de 50 km: «sin frente cerca»
        self.assertIsNone(p.distancias_frente(np.zeros((3, 3), dtype=bool), lats, lons, [{"id": "a", "lat": 43.8, "lon": -2.8}])["a"])

    def test_celda_de_clorofila_fuera_de_la_franja_costera(self):
        p = self.p
        paso = 1 / 96
        lats = 44.0 - (np.arange(200) + 0.5) * paso
        lons = -3.0 + (np.arange(200) + 0.5) * paso
        v = np.full((200, 200), 0.5)
        v[120:, :] = np.nan  # tierra al sur
        spot = {"id": "s", "lat": float(lats[121]), "lon": -2.0}
        idx = p.celdas_clorofila(lats, lons, v, [spot], 5.0)
        iy, ix = idx["s"]
        self.assertTrue(np.isfinite(v[iy, ix]))
        self.assertGreaterEqual(float(p.km(lats[iy], lons[ix], lats[119], lons[ix])), 5.0 - 1.2)
        self.assertLess(float(p.km(spot["lat"], spot["lon"], lats[iy], lons[ix])), 10.0)
        # Todo tierra alrededor: sin celda (no se inventa).
        self.assertEqual(p.celdas_clorofila(lats, lons, np.full((200, 200), np.nan), [spot], 5.0), {})

    def test_modo_prueba_es_y_nz(self):
        with tempfile.TemporaryDirectory() as tmp:
            for region, lat, lon in (("es", 43.3, -2.2), ("nz", -37.8, 174.8)):
                puntos = os.path.join(tmp, f"p-{region}.json")
                with open(puntos, "w", encoding="utf-8") as fh:
                    json.dump([{"id": "x", "tipo": "spot", "lat": lat, "lon": lon}, {"id": "boya-1", "tipo": "boya", "lat": lat, "lon": lon}], fh)
                subprocess.run([sys.executable, "-I", os.path.join(DIR, "prevision-copernicus.py"), "--prueba", "--region", region, "--puntos", puntos, "--salida", tmp], check=True, capture_output=True)
                with open(os.path.join(tmp, f"copernicus-{region}.json"), encoding="utf-8") as fh:
                    j = json.load(fh)
                self.assertEqual(j["region"], region)
                self.assertTrue(j["prueba"])
                self.assertIn("Copernicus", j["atribucion"])
                self.assertEqual(set(j["clorofila"]["spots"]), {"x"})  # las boyas no
                self.assertEqual(len(j["clorofila"]["spots"]["x"]), len(j["clorofila"]["fechas"]))
                self.assertEqual(len(j["frentes"]["fechas"]), 10)
                self.assertEqual(len(j["frentes"]["spots"]["x"]), 10)
                self.assertTrue(all(d.startswith("10.48670/") for d in j["dois"]))
            ola = os.path.join(tmp, "ola.json")
            spots = os.path.join(tmp, "mar.json")
            with open(spots, "w", encoding="utf-8") as fh:
                json.dump({"puntos": [{"id": "x", "celda_ola": [43.3, -2.2]}]}, fh)
            subprocess.run([sys.executable, "-I", os.path.join(DIR, "historico-claridad.py"), "--prueba", "--spots", spots, "--slugs", "x,y", "--desde", "2026-09-01", "--hasta", "2026-09-03", "--salida", ola], check=True, capture_output=True)
            with open(ola, encoding="utf-8") as fh:
                o = json.load(fh)
            self.assertEqual(o["horas"], 72)
            self.assertEqual(len(o["spots"]["x"]["hs"]), 72)
            self.assertEqual(o["dois"], ["10.48670/moi-00025"])


if __name__ == "__main__":
    unittest.main()
