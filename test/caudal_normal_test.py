"""test/caudal_normal_test.py — caudal normal de cada mes
(scripts/fuentes/caudal-normal.py, 2026-12-25). Sin red.

Mediana y cuantiles por mes del calendario con los últimos 30 años que tienen
ese mes medido (≥ 20 días), null con menos de 3 años, y que el fichero
lleva fuente, licencia y código ROEA. Lo corre tests.yml.
"""
import importlib.util
import io
import os
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("caudal_normal", os.path.join(RAIZ, "scripts", "fuentes", "caudal-normal.py"))
CN = importlib.util.module_from_spec(spec)
spec.loader.exec_module(CN)


def filas(anios, mes, valor, dias=28):
    return [(f"{d:02d}/{mes:02d}/{a}", valor(a, d)) for a in anios for d in range(1, dias + 1)]


class Pruebas(unittest.TestCase):
    def test_mediana_y_cuantiles(self):
        n = CN.normales(filas(range(1990, 2000), 12, lambda a, d: float(d)))
        dic = n["meses"][11]
        self.assertEqual(dic["anios"], 10)
        self.assertAlmostEqual(dic["mediana"], 14.5)
        self.assertTrue(dic["p25"] < dic["mediana"] < dic["p75"] < dic["p90"])
        self.assertIsNone(n["meses"][0], "sin enero medido")

    def test_ultimos_30_anios_y_minimo(self):
        n = CN.normales(filas(range(1950, 2000), 1, lambda a, d: 100.0 if a < 1970 else 1.0))
        self.assertEqual(n["meses"][0]["anios"], 30)
        self.assertEqual(n["meses"][0]["mediana"], 1.0, "solo 1970-1999")
        pocos = CN.normales(filas([2020, 2021], 1, lambda a, d: 5.0))
        self.assertIsNone(pocos["meses"][0], "menos de 3 años: null")
        cortos = CN.normales(filas(range(2010, 2020), 1, lambda a, d: 5.0, dias=10))
        self.assertIsNone(cortos["meses"][0], "meses con menos de 20 días no cuentan")

    def test_fichero(self):
        f = CN.construir({"1215": filas(range(2000, 2010), 12, lambda a, d: 6.0)})
        self.assertIn("Anuario de Aforos", f["fuente"])
        self.assertTrue(f["licencia"] and f["atribucion"])
        self.assertEqual(f["rios"]["pas"]["roea"], "1215")
        self.assertNotIn("sella", f["rios"], "sin dato: fuera")

    def test_filtrar_csv(self):
        t = io.StringIO("indroea;fecha;altura;caudal\n1215;01/12/2000;0.3;6.5\n1215;02/12/2000;0.3;\n9999;01/12/2000;1;9\n")
        self.assertEqual(dict(CN.filtrar(t, {"1215"})), {"1215": [("01/12/2000", 6.5)]})

    def test_json_y_js_iguales(self):
        import json
        j = json.load(open(os.path.join(RAIZ, "assets", "datos", "caudal-normal.json"), encoding="utf-8"))
        js = open(os.path.join(RAIZ, "assets", "datos", "caudal-normal.js"), encoding="utf-8").read()
        cuerpo = js[js.index("CaudalNormal = ") + len("CaudalNormal = "):].rstrip().rstrip(";")
        self.assertEqual(json.loads(cuerpo), j)


if __name__ == "__main__":
    unittest.main()
