"""test/radar_hf_test.py — corrientes de radar HF (2026-12-08) en
scripts/fuentes/descargar-radar-hf.py. Sin red y sin netCDF4: solo numpy.

Comprueba el filtro de calidad (solo QCflag, GDOP_QC y VART_QC = 1; nada
enmascarado ni absurdo), las horas (días desde 1950 -> ISO UTC), el recorte
a <= 30 km de spots y boyas, «ultimo» (por celda, la última hora buena de
ayer y hoy) y que el índice conserva las redes que hoy no han llegado.
Lo corre tests.yml (`python -I test/radar_hf_test.py`).
"""
import importlib.util
import os
import unittest

import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RUTA = os.path.join(RAIZ, "scripts", "fuentes", "descargar-radar-hf.py")


def cargar():
    spec = importlib.util.spec_from_file_location("radar", RUTA)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


R = cargar()
# 2026-12-08T00:00Z en días desde 1950-01-01
D0 = 28100.0


def dia_sintetico():
    lat = np.array([43.40, 43.45])
    lon = np.array([-2.80, -2.70])
    dias = np.array([D0, D0 + 1 / 24])
    u = np.ma.masked_all((2, 2, 2))
    v = np.ma.masked_all((2, 2, 2))
    uno = np.ones((2, 2, 2), dtype=np.int8)
    qc, gdop, vart = uno.copy(), uno.copy(), uno.copy()
    u[0, 0, 0], v[0, 0, 0] = 0.10, 0.0      # buena
    u[1, 0, 0], v[1, 0, 0] = 0.20, -0.10    # buena, hora siguiente
    u[0, 1, 1], v[0, 1, 1] = 0.30, 0.30     # GDOP malo
    gdop[0, 1, 1] = 4
    u[1, 1, 1], v[1, 1, 1] = 0.05, 0.05     # VART sin control (0): fuera
    vart[1, 1, 1] = 0
    u[0, 0, 1], v[0, 0, 1] = 4.0, 0.0       # absurda (> 3 m/s)
    u[1, 1, 0], v[1, 1, 0] = -0.12, 0.08    # buena
    return lat, lon, dias, u, v, qc, gdop, vart


class Radar(unittest.TestCase):
    def test_filtro_calidad_y_horas(self):
        res = R.procesar(*dia_sintetico())
        self.assertEqual(res["horas"], ["2026-12-08T00:00Z", "2026-12-08T01:00Z"])
        self.assertEqual(sorted(res["datos"]), [[0, 0, 0, 10, 0], [1, 0, 0, 20, -10], [1, 1, 0, -12, 8]])

    def test_recorte_cerca_de_puntos(self):
        lat, lon, dias, u, v, qc, gdop, vart = dia_sintetico()
        dia = {**R.procesar(lat, lon, dias, u, v, qc, gdop, vart), "lat": list(lat), "lon": list(lon)}
        # Un spot junto a (43.40, -2.80): la celda (43.45, -2.80) está a ~5,6 km.
        cerca = R.cerca_de_puntos(dia, [{"lat": 43.40, "lon": -2.80}], 3)
        self.assertEqual(sorted(cerca["datos"]), [[0, 0, 0, 10, 0], [1, 0, 0, 20, -10]])
        self.assertEqual(len(R.cerca_de_puntos(dia, [{"lat": 43.40, "lon": -2.80}], 30)["datos"]), 3)
        self.assertIs(R.cerca_de_puntos(dia, None, 30), dia)

    def test_ultimo_y_fichero_dia(self):
        meta = {"institucion": "AZTI; Ifremer", "cita": "c", "licencia": R.LICENCIA}
        ayer = {**meta, "lat": [43.4, 43.45], "lon": [-2.8, -2.7], "horas": ["2026-12-07T22:00Z", "2026-12-07T23:00Z"],
                "datos": [[0, 0, 0, 1, 1], [1, 1, 1, 5, 5]]}
        hoy = {**meta, "lat": [43.4, 43.45], "lon": [-2.8, -2.7], "horas": ["2026-12-08T09:00Z"],
               "datos": [[0, 0, 0, 7, -3]]}
        u = R.ultimo("EUSKOOS", [ayer, hoy], "2026-12-08T14:00:00Z")
        self.assertEqual(u["hora_ultima"], "2026-12-08T09:00Z")
        self.assertEqual(u["horas"], ["2026-12-07T23:00Z", "2026-12-08T09:00Z"])
        self.assertEqual(u["puntos"], [[43.4, -2.8, 7, -3, 1], [43.45, -2.7, 5, 5, 0]])
        self.assertEqual(u["doi"], "10.48670/moi-00041")
        self.assertEqual(u["atribucion"], "Generated using E.U. Copernicus Marine Service Information")
        self.assertEqual(u["caja"], [43.4, 43.45, -2.8, -2.7])
        import datetime as dt
        f = R.fichero_dia("EUSKOOS", dt.date(2026, 12, 8), hoy)
        self.assertEqual(f["fecha"], "2026-12-08")
        self.assertEqual(f["datos"], [[0, 0, 0, 7, -3]])
        self.assertEqual(f["institucion"], "AZTI; Ifremer")

    def test_indice_conserva_redes_caidas(self):
        anterior = {"redes": {"Lisboa": {"caja": [38, 39, -10, -9], "hora_ultima": "2026-12-07T10:00Z"}}}
        nuevo = {"EUSKOOS": {"caja": [43.3, 44.6, -3.2, -1.2], "institucion": "AZTI", "hora_ultima": "2026-12-08T09:00Z", "puntos": [[1, 2, 3, 4, 0]]}}
        i = R.indice(nuevo, anterior, "2026-12-08T14:00:00Z")
        self.assertEqual(set(i["redes"]), {"EUSKOOS", "Lisboa"})
        self.assertEqual(i["redes"]["Lisboa"]["hora_ultima"], "2026-12-07T10:00Z")
        self.assertEqual(i["redes"]["EUSKOOS"]["n_puntos"], 1)
        self.assertEqual(R.indice(nuevo, None, "x")["redes"].keys(), {"EUSKOOS"})

    def test_url(self):
        import datetime as dt
        self.assertTrue(R.url_red("EUSKOOS", dt.date(2026, 12, 8)).endswith(
            "/cmems_obs-ins_glo_phy-cur_nrt_radar-total_irr_202211/latest/20261208/GL_TV_HF_HFR-EUSKOOS-Total_20261208.nc"))
        self.assertTrue(R.url_red("EUSKOOS", dt.date(2026, 12, 8)).startswith("https://s3.waw3-1.cloudferro.com/mdl-native-03/"))


if __name__ == "__main__":
    unittest.main()
