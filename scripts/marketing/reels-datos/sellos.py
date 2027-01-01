"""Qué sellos «PREVISIÓN OFICIAL» / «DATOS REALES» se ven en cada instante
(2026-12-19, Mikel: «si un reel tiene datos reales y previsión, debiera cambiar
de uno a otro»). Sin PIL, para poder probarlo desde node (test/reels-formatos).

El guion trae `sello` (un solo sello para todo el reel) o `sellos`, una lista
de tramos {desde, hasta, tipo, titulo, fuente, panel?} en segundos (`hasta`
null = hasta el cierre). Cada tipo tiene su esquina fija (Mikel: «uno en cada
esquina para que se vea claramente el cambio»): previsión arriba a la
derecha, datos reales arriba a la izquierda (bajo la pastilla de la fecha).
Al cambiar de tramo, el sello que sale se funde en su esquina y el que entra
aparece en la suya con un pequeño latido. Dos tramos a la vez con distinto
`panel` (pantalla partida) se apilan en la misma esquina si son del mismo tipo.
"""
import math

FUNDIDO = 0.3  # s del fundido cruzado
LATIDO = 0.45  # s del latido al entrar


def _rampa(x):
    return max(0.0, min(1.0, x))


def activos(g, t):
    """[(sello, alfa 0-1, escala, hueco)] de los sellos visibles en t."""
    tramos = g.get("sellos")
    if not tramos:
        s = g.get("sello")
        return [(s, 1.0, 1.0, 0)] if s else []
    h = FUNDIDO / 2
    vis = []
    for s in tramos:
        a, b = s.get("desde") or 0, s.get("hasta")
        entra = 1.0 if a <= 0 else _rampa((t - (a - h)) / FUNDIDO)
        sale = 1.0 if b is None else _rampa(((b + h) - t) / FUNDIDO)
        alfa = min(entra, sale)
        if alfa <= 0:
            continue
        escala = 1.0
        edad = t - (a - h)
        if a > 0 and 0 <= edad < LATIDO:
            escala = 1.0 + 0.14 * math.sin(math.pi * edad / LATIDO)
        vis.append([s, alfa, escala, 0])
    # Hueco dentro de su esquina: un panel distinto, un hueco más abajo; sin
    # panel (o el mismo panel) comparten hueco y solo se funden.
    for tipo in ("prevision", "medido"):
        paneles = []
        for v in vis:
            if v[0]["tipo"] != tipo:
                continue
            p = v[0].get("panel")
            if p not in paneles:
                paneles.append(p)
            v[3] = paneles.index(p)
    return [tuple(v) for v in vis]


def alfa_compartir(g, t, fundido=0.3):
    """Rótulo opcional «Mándaselo a quien pesca contigo» (2026-12-20, Mikel:
    el visionado medio es de ~12 s y casi nadie ve el cierre): `compartir`
    del guion = {texto, desde, hasta} en segundos. Opacidad 0-1 en t, con
    fundido de entrada y salida."""
    c = g.get("compartir")
    if not c:
        return 0.0
    a, b = float(c["desde"]), float(c["hasta"])
    return max(0.0, min(1.0, (t - a) / fundido, (b - t) / fundido))
