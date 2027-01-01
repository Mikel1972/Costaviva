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

# --- Mar de fondo (2026-12-20): ola de la observación y series con periodo --------
# (sellos.py no usa PIL; temporal/analizar.py sí, por sst/analizar.py: en CI, sin PIL, se salta.)
import importlib.util  # noqa: E402
import sellos as sellos_py  # noqa: E402

if importlib.util.find_spec("PIL"):
    from temporal.analizar import fondo as analizar_fondo  # noqa: E402

    _cfg = geo.config("temporal", "costa-norte-fondo")
    assert _cfg["modo"] == "fondo" and all(c["ruta"].endswith(".mp4") for c in _cfg["observacion"]["clips"])
    _lats = np.arange(44.6, 42.9, -0.05)
    _lons = np.arange(-9.5, -1.5, 0.05)
    _horas = np.array([f"2026-12-20T{h:02d}:00" for h in range(8, 20)])
    _olas = np.full((len(_horas), len(_lats), len(_lons)), 3.0, np.float32)
    _olas[:, _lats < 43.2, :] = np.nan  # tierra
    _olas[3] = np.where(np.isfinite(_olas[3]), 7.4, np.nan)  # 11:00 UTC: 7,4 m
    _per = np.where(np.isfinite(_olas), 18.0, np.nan).astype(np.float32)
    _d = {"olas": _olas, "lats": _lats, "lons": _lons, "horas": _horas, "periodo": _per}
    _z = comun.zona("costa-norte-fondo")[0]
    _f = analizar_fondo(_z, _d, _cfg)
    assert _f["observacion"]["modelo"] == {"ola": 7.4, "periodo": 18.0, "fuente": "datos"}, _f["observacion"]["modelo"]
    assert [c["nombre"] for c in _f["ciudades"]] == [c[0] for c in _cfg["ciudades"]]
    assert _f["ciudades"][0]["periodo"][0] == 18.0
    # Sin la hora del vídeo en los datos, la cifra apuntada (y dice de dónde sale).
    _d2 = {**_d, "horas": np.array([f"2026-12-21T{h:02d}:00" for h in range(8, 20)])}
    assert analizar_fondo(_z, _d2, _cfg)["observacion"]["modelo"]["fuente"] == "apuntado"
    # Lubina v2 (2026-12-20): la boca de río con la pluma más clara en UNA imagen del satélite.
    from temporal.analizar import zoom_rio, caja_rio  # noqa: E402

    _cl = geo.config("temporal", "costa-norte-lubina")
    _sl = np.arange(44.4, 43.1, -0.01)
    _so = np.arange(-4.3, -1.4, 0.01)
    _SA, _SO = np.meshgrid(_sl, _so, indexing="ij")
    _spm = np.full((2, len(_sl), len(_so)), 0.15, np.float32)
    _spm[:, _sl < 43.44, :] = np.nan  # tierra
    _dpas = np.hypot((_SO + 3.97) * 81, (_SA - 43.455) * 111)
    _spm[1][(_dpas < 6) & np.isfinite(_spm[1])] = 12.0  # pluma del Pas el segundo día
    _dl = {"spm": _spm, "spm_lats": _sl, "spm_lons": _so, "spm_fechas": np.array(["2026-12-18", "2026-12-19"]), "lats": _lats, "lons": _lons}
    _mar = np.ones((len(_lats), len(_lons)), bool)
    _r = zoom_rio(_dl, _cl, _mar)
    assert _r["nombre"] == "Pas" and _r["fecha"] == "2026-12-19" and _r["indice"] == 1 and _r["pueblo"] == "Liencres", _r
    assert _r["tomada"]["spm"] == 12.0 and _r["limpia"]["spm"] < 1 and _r["mar_adentro"] == 0.15, _r
    _c = caja_rio(-3.97, 43.455, 0.4)
    _x, _y = comun.a_pixel(_c, -3.97, 43.455)
    assert abs(_x - comun.W / 2) < 1 and abs((_y - comun.MAP_Y0) / comun.MAP_H - 0.55) < 0.01
    # Con nubes en todo el encuadre no hay boca de río.
    assert zoom_rio({**_dl, "spm": np.full_like(_spm, np.nan)}, _cl, _mar) is None
# Un sello con `y` propia sigue fundiéndose como los demás.
_g = {"sellos": [{"desde": 0, "hasta": 7.5, "tipo": "prevision", "titulo": "PREVISIÓN OFICIAL", "fuente": "Copernicus (UE)", "y": 1412},
                 {"desde": 7.5, "hasta": None, "tipo": "prevision", "titulo": "PREVISIÓN OFICIAL", "fuente": "Copernicus (UE)"}]}
assert [s[0].get("y") for s in sellos_py.activos(_g, 1.0)] == [1412]
assert [s[0].get("y") for s in sellos_py.activos(_g, 10.0)] == [None]
# Música de salir a pescar (lubina v4): sintetizada, sin silencio al principio.
if importlib.util.find_spec("numpy"):
    import musica  # noqa: E402

    _st, _sr = musica.generar_pesca(4.0, 0)
    assert _st.shape == (int(4.0 * _sr), 2) and abs(_st).max() <= 1.0
    assert np.sqrt((_st[: _sr // 2, 0] ** 2).mean()) > 0.02, "suena desde el primer medio segundo"
print("mar de fondo: ok")
