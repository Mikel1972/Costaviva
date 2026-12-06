"""test/rachas_ecmwf_test.py — rachas de ECMWF Open Data (2026-12-06) en
scripts/fuentes/descargar-rachas-ecmwf.py. Sin red y sin eccodes: solo numpy.

Comprueba las claves de celda (las mismas que functions/_lib/rachas-ecmwf.js,
test/rachas-ecmwf.test.js), las celdas alrededor de los spots (también al
otro lado del antimeridiano), los índices en la rejilla de ECMWF (empieza en
lon 180 = -180 y va de norte a sur), la lectura del .index (10fg hasta el
paso 90, 10fg3 después), qué ejecuciones se prueban, el JSON de salida
(m/s x 10, null si falta o es absurdo, celdas de tierra) y que las horas
pasadas se toman de la instantánea anterior sin huecos ni solapes.
Lo corre tests.yml (`python -I test/rachas_ecmwf_test.py`).
"""
import datetime as dt
import importlib.util
import json
import os
import unittest

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA = os.path.join(RAIZ, "scripts", "fuentes", "descargar-rachas-ecmwf.py")
UTC = dt.timezone.utc


def cargar():
    spec = importlib.util.spec_from_file_location("rachas", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


# Rejilla como la de los GRIB2 de ECMWF (comprobado con eccodes el 2026-12-06):
# 1440 x 721, primera latitud 90, primera longitud 180, 0,25°.
GEO = {"lat0": 90.0, "lon0": 180.0, "dlat": -0.25, "dlon": 0.25, "nj": 721, "ni": 1440}


def campo(f):
    """Campo global con valor f(lat, lon) en cada celda."""
    lat = 90 - np.arange(721) * 0.25
    lon = ((180 + np.arange(1440) * 0.25 + 180) % 360) - 180
    return f(lat[:, None], lon[None, :]) * np.ones((721, 1440))


class PruebasRachas(unittest.TestCase):
    def setUp(self):
        self.m = cargar()

    def test_claves_iguales_que_js(self):
        c = self.m.clave
        self.assertEqual(c(173, -12), "43.25_-3.00")
        self.assertEqual(c(0, 0), "0.00_0.00")
        self.assertEqual(c(-1, -1), "-0.25_-0.25")
        self.assertEqual(c(-140, 719), "-35.00_179.75")
        self.assertEqual(c(-140, 720), "-35.00_-180.00")

    def test_celdas_alrededor_y_antimeridiano(self):
        m = self.m
        celdas = m.celdas_para([{"lat": 43.4297, "lon": -2.8103}])
        self.assertEqual(len(celdas), (2 * m.MARGEN + 2) ** 2)
        claves = {m.clave(a, o) for a, o in celdas}
        for k in ("43.25_-3.00", "43.25_-2.75", "43.50_-3.00", "43.50_-2.75"):
            self.assertIn(k, claves)
        nz = {m.clave(a, o) for a, o in m.celdas_para([{"lat": -44.0, "lon": 179.9}])}
        self.assertIn("-44.00_179.75", nz)
        self.assertIn("-44.00_-180.00", nz)

    def test_indices_en_la_rejilla_de_ecmwf(self):
        m = self.m
        f = campo(lambda la, lo: la * 1000 + lo)
        out = m.recortar(f, GEO, [(173, -12), (-176, 719), (-176, -720)])
        self.assertAlmostEqual(out["43.25_-3.00"], 43.25 * 1000 - 3.0)
        self.assertAlmostEqual(out["-44.00_179.75"], -44.0 * 1000 + 179.75)
        self.assertAlmostEqual(out["-44.00_-180.00"], -44.0 * 1000 - 180.0)

    def test_index_10fg_y_10fg3(self):
        m = self.m
        lineas = "\n".join(json.dumps(e) for e in [
            {"param": "10u", "step": "3", "levtype": "sfc", "_offset": 1, "_length": 2},
            {"param": "10fg", "step": "3", "levtype": "sfc", "_offset": 100, "_length": 50},
            {"param": "10fg3", "step": "96", "levtype": "sfc", "_offset": 7, "_length": 9},
            {"param": "lsm", "step": "0", "levtype": "sfc", "_offset": 5, "_length": 6},
        ])
        self.assertEqual(m.linea_racha(lineas, 3), (100, 50, "10fg"))
        self.assertEqual(m.linea_racha(lineas, 96), (7, 9, "10fg3"))
        self.assertIsNone(m.linea_racha(lineas, 6))
        self.assertEqual(m.linea_racha(lineas, 0, ("lsm",)), (5, 6, "lsm"))
        self.assertEqual(m.PASOS[0], 3)
        self.assertEqual(m.PASOS[-1], 144)
        self.assertEqual(len(m.PASOS), 48)

    def test_ejecuciones_candidatas(self):
        m = self.m
        c = m.ejecuciones_candidatas(dt.datetime(2026, 12, 6, 9, 13, tzinfo=UTC))
        self.assertEqual(c[0], dt.datetime(2026, 12, 6, 0, tzinfo=UTC))
        self.assertEqual(c[1], dt.datetime(2026, 12, 5, 12, tzinfo=UTC))
        self.assertTrue(all(t.hour in (0, 12) for t in c))
        self.assertEqual(m.ejecuciones_candidatas(dt.datetime(2026, 12, 6, 21, 13, tzinfo=UTC))[0].hour, 12)
        self.assertIn("/20261206/00z/ifs/0p25/oper/20261206000000-93h-oper-fc.index",
                      m.url_paso(c[0], 0, 93, "index"))

    def test_armar_json(self):
        m = self.m
        celdas = [(173, -12), (173, -11)]
        ej = dt.datetime(2026, 12, 6, 0, tzinfo=UTC)
        campos = [(p, {"43.25_-3.00": 10.04 + p, "43.25_-2.75": float("nan") if p == 6 else 999.0 if p == 9 else 5.0}) for p in (3, 6, 9)]
        inst = m.armar(ej, campos, celdas, tierra={"43.25_-3.00": 1.0, "43.25_-2.75": 0.2},
                       generado=dt.datetime(2026, 12, 6, 9, 15, tzinfo=UTC))
        self.assertEqual(inst["fuente"], "ecmwf")
        self.assertEqual(inst["inicio"], "2026-12-06T03:00:00Z")
        self.assertEqual(inst["n"], 3)
        self.assertEqual(inst["celdas"]["43.25_-3.00"], [130, 160, 190])
        self.assertEqual(inst["celdas"]["43.25_-2.75"], [50, None, None])
        self.assertEqual(inst["tierra"], ["43.25_-3.00"])
        self.assertIn("ECMWF Open Data (CC BY 4.0)", inst["atribucion"])
        with self.assertRaises(ValueError):
            m.armar(ej, [(3, {}), (9, {})], celdas)

    def test_horas_previas_de_la_anterior(self):
        m = self.m
        celdas = [(173, -12)]
        k = "43.25_-3.00"
        # Anterior: ejecución de 12 UTC del día antes, desde las 15 UTC, 48 pasos.
        anterior = {"paso_horas": 3, "inicio": "2026-12-05T15:00:00Z", "n": 48,
                    "celdas": {k: list(range(48))}}
        ej = dt.datetime(2026, 12, 6, 0, tzinfo=UTC)
        campos = [(p, {k: 1.0}) for p in m.PASOS]
        inst = m.armar(ej, campos, celdas, anterior)
        # Nueva: desde 03 UTC del 6; de la anterior, 15, 18, 21 y 00 UTC (4 pasos).
        self.assertEqual(inst["inicio"], "2026-12-05T15:00:00Z")
        self.assertEqual(inst["horas_previas"], 12)
        self.assertEqual(inst["n"], 52)
        self.assertEqual(inst["celdas"][k][:5], [0, 1, 2, 3, 10])
        # Con la anterior muy vieja: como mucho 24 h hacia atrás.
        vieja = {"paso_horas": 3, "inicio": "2026-12-04T03:00:00Z", "n": 48, "celdas": {k: list(range(48))}}
        inst = m.armar(ej, campos, celdas, vieja)
        self.assertEqual(inst["horas_previas"], 24)
        self.assertEqual(inst["inicio"], "2026-12-05T03:00:00Z")
        self.assertEqual(inst["celdas"][k][:8], list(range(8, 16)))
        # Celda que la anterior no tenía: null en las horas previas.
        inst = m.armar(ej, [(p, {k: 1.0, "43.25_-2.75": 2.0}) for p in m.PASOS], [(173, -12), (173, -11)], anterior)
        self.assertEqual(inst["celdas"]["43.25_-2.75"][:5], [None, None, None, None, 20])
        # La misma ejecución (o una posterior a la nueva): nada de la anterior.
        misma = {"paso_horas": 3, "inicio": "2026-12-06T03:00:00Z", "n": 48, "celdas": {k: list(range(48))}}
        self.assertEqual(m.armar(ej, campos, celdas, misma)["horas_previas"], 0)


if __name__ == "__main__":
    unittest.main()
