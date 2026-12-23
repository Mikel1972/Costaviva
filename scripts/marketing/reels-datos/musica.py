"""Música original sintetizada para los reels de datos (sin licencias de terceros).

La misma receta que la del reel del agua que se enfría (2026-12-11): pad,
bajo, arpegio en corcheas y bombo suave. Cambian el tempo y la progresión
según la `semilla`, para que no suenen todos igual.

Estilo «pesca» (2026-12-20, lubina v4; Mikel: que suene a «salir a
pescar», no a parte meteorológico): más rápido (124-128 bpm), acordes
mayores, bombo en cada tiempo desde el primer compás, palmada en 2 y 4,
charles abierto a contratiempo, bajo en corcheas y arpegio en
semicorcheas. También sintetizado: sin pistas de terceros ni voces.

Con ACE-Step (2026-12-23, Mikel eligió la «pista 1»): si se pasa `reel`
(--reel), cada reel lleva su propia pista instrumental generada en local con
ACE-Step 1.5 (scripts/marketing/musica-ace/ace.py). Si ACE-Step no está o
falla, sale esta sintetizada y se avisa (::warning:: en Actions).

Uso: python musica.py salida.wav segundos [semilla] [estilo] [--reel id] [--animo base|vacia|temporal] [--cierre s]
Con MUSICA_INFORME=<ruta.json> deja ahí de dónde salió la música
({"fuente": "ace"|"sintetizada", ...}): la leen los robots para el aviso
«Música generada con IA (ACE-Step)» del texto del post.
"""
import argparse
import json
import os
import sys
import wave

import numpy as np

PROGRESIONES = [
    [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],  # Am F C G
    [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]],  # C G Am F
    [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]],  # Dm Bb F C
    [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]],  # Em C G D
]


def generar(dur, semilla=0, sr=44100):
    rng = np.random.default_rng(semilla)
    bpm = [96, 100, 104, 108][semilla % 4]
    acordes = PROGRESIONES[(semilla // 4) % len(PROGRESIONES)]
    beat = 60 / bpm
    n = int(sr * dur)
    out = np.zeros(n)

    def nota(m):
        return 440 * 2 ** ((m - 69) / 12)

    def env(L, a=0.005, r=0.3):
        e = np.ones(L)
        A = max(1, int(a * sr))
        e[:A] = np.linspace(0, 1, A)
        R = min(int(r * sr), L)
        e[-R:] *= np.linspace(1, 0, R)
        return e

    def add(s, start):
        i = int(start * sr)
        j = min(n, i + len(s))
        if i < n:
            out[i:j] += s[:j - i]

    compas = 4 * beat
    for k in range(int(dur / compas) + 1):
        ac = acordes[k % 4]
        t0 = k * compas
        L = int(compas * sr)
        tt = np.arange(L) / sr
        pad = sum(np.sin(2 * np.pi * nota(m) * tt) + 0.3 * np.sin(2 * np.pi * nota(m) * 2.003 * tt) for m in ac)
        add(0.05 * pad * env(L, 0.6, 0.8), t0)
        for b in range(4):
            Lb = int(beat * sr)
            tb = np.arange(Lb) / sr
            add(0.22 * np.sin(2 * np.pi * nota(ac[0] - 12) * tb) * np.exp(-tb * 3), t0 + b * beat)
        seq = [ac[0] + 12, ac[1] + 12, ac[2] + 12, ac[1] + 12] * 2
        for s_, m in enumerate(seq):
            Ls = int(beat / 2 * sr)
            ts = np.arange(Ls) / sr
            add(0.10 * (np.sin(2 * np.pi * nota(m) * ts) + 0.4 * np.sin(2 * np.pi * nota(m) * 2 * ts)) * np.exp(-ts * 7), t0 + s_ * beat / 2)
        if k >= 1:
            for b in range(4):
                Lk = int(0.25 * sr)
                tk = np.arange(Lk) / sr
                f = 50 + 80 * np.exp(-tk * 30)
                add(0.35 * np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-tk * 12), t0 + b * beat)
                Lh = int(0.05 * sr)
                add(0.03 * rng.standard_normal(Lh) * np.exp(-np.arange(Lh) / sr * 80), t0 + b * beat + beat / 2)
    F = int(0.3 * sr)
    out[:F] *= np.linspace(0, 1, F)
    out[-int(1.5 * sr):] *= np.linspace(1, 0, int(1.5 * sr))
    out /= np.max(np.abs(out)) * 1.12
    return np.stack([out, np.roll(out, int(0.012 * sr))], 1), sr


PROGRESIONES_PESCA = [
    [[50, 54, 57], [57, 61, 64], [59, 62, 66], [55, 59, 62]],  # D A Bm G
    [[55, 59, 62], [50, 54, 57], [52, 55, 59], [48, 52, 55]],  # G D Em C
]


def generar_pesca(dur, semilla=0, sr=44100):
    """Ritmo de salir a pescar: alegre y con empuje desde el primer segundo."""
    rng = np.random.default_rng(semilla)
    bpm = [124, 128][semilla % 2]
    acordes = PROGRESIONES_PESCA[(semilla // 2) % len(PROGRESIONES_PESCA)]
    beat = 60 / bpm
    n = int(sr * dur)
    out = np.zeros(n)

    def nota(m):
        return 440 * 2 ** ((m - 69) / 12)

    def add(s, start):
        i = int(start * sr)
        j = min(n, i + len(s))
        if 0 <= i < n:
            out[i:j] += s[:j - i]

    def pluck(f, L, dec):
        t = np.arange(L) / sr
        # Cuerda pulsada: fundamental + armónicos que se apagan antes.
        return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t) * np.exp(-t * 6) + 0.25 * np.sin(6 * np.pi * f * t) * np.exp(-t * 10)) * np.exp(-t * dec)

    compas = 4 * beat
    for k in range(int(dur / compas) + 1):
        ac = acordes[k % 4]
        t0 = k * compas
        # Acorde a contratiempo («skank») para el empuje.
        for b in range(4):
            Lc = int(beat / 2 * sr)
            add(0.045 * sum(pluck(nota(m + 12), Lc, 9) for m in ac), t0 + b * beat + beat / 2)
        # Bajo en corcheas (tónica y octava).
        for c in range(8):
            Lb = int(beat / 2 * sr)
            m = ac[0] - 12 + (12 if c % 4 == 3 else 0)
            add(0.20 * pluck(nota(m), Lb, 8), t0 + c * beat / 2)
        # Arpegio en semicorcheas.
        seq = [ac[0] + 24, ac[1] + 12, ac[2] + 12, ac[1] + 24]
        for s_ in range(16):
            Ls = int(beat / 4 * sr)
            add(0.055 * pluck(nota(seq[s_ % 4]), Ls, 14), t0 + s_ * beat / 4)
        for b in range(4):
            # Bombo en cada tiempo.
            Lk = int(0.22 * sr)
            tk = np.arange(Lk) / sr
            f = 55 + 95 * np.exp(-tk * 35)
            add(0.42 * np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-tk * 13), t0 + b * beat)
            # Charles abierto a contratiempo.
            Lh = int(0.09 * sr)
            add(0.05 * rng.standard_normal(Lh) * np.exp(-np.arange(Lh) / sr * 40), t0 + b * beat + beat / 2)
            # Palmada en 2 y 4.
            if b % 2 == 1:
                Lp = int(0.12 * sr)
                add(0.13 * rng.standard_normal(Lp) * np.exp(-np.arange(Lp) / sr * 30), t0 + b * beat)
    F = int(0.05 * sr)
    out[:F] *= np.linspace(0, 1, F)
    out[-int(1.2 * sr):] *= np.linspace(1, 0, int(1.2 * sr))
    out /= np.max(np.abs(out)) * 1.12
    return np.stack([out, np.roll(out, int(0.010 * sr))], 1), sr


ESTILOS = {"pesca": generar_pesca}


sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "musica-ace"))
import ace  # noqa: E402


def informar(info):
    ruta = os.environ.get("MUSICA_INFORME")
    if ruta:
        with open(ruta, "w") as f:
            json.dump(info, f, ensure_ascii=False)
    return info


def guardar(ruta, dur, semilla=0, estilo=None, reel=None, animo=None, cierre=2.0):
    """Música del reel en `ruta` (WAV). Con `reel`, ACE-Step; si no puede, la sintetizada."""
    motivo = "sin id de reel"
    if reel:
        try:
            return informar(ace.generar(ruta, dur, reel, animo, cierre))
        except ace.NoDisponible as e:
            motivo = f"ACE-Step no disponible ({e})"
        except Exception as e:  # noqa: BLE001 — cualquier fallo de ACE-Step: la sintetizada, nunca un reel sin música
            motivo = f"ACE-Step falló ({str(e)[-300:]})"
        aviso = "::warning::" if os.environ.get("GITHUB_ACTIONS") else ""
        print(f"{aviso}Música: {motivo}; uso la sintetizada de musica.py (reel {reel}).", file=sys.stderr, flush=True)
    sintetizada(ruta, dur, semilla, estilo)
    return informar({"fuente": "sintetizada", "reel": reel, "motivo": motivo})


def sintetizada(ruta, dur, semilla=0, estilo=None):
    st, sr = (ESTILOS[estilo] if estilo else generar)(dur, semilla)
    w = wave.open(ruta, "wb")
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(sr)
    w.writeframes((st * 32767).astype("<i2").tobytes())
    w.close()


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("salida")
    ap.add_argument("segundos", type=float)
    ap.add_argument("semilla", type=int, nargs="?", default=0)
    ap.add_argument("estilo", nargs="?", default=None)
    ap.add_argument("--reel")
    ap.add_argument("--animo")
    ap.add_argument("--cierre", type=float, default=2.0)
    a = ap.parse_args()
    guardar(a.salida, a.segundos, a.semilla, a.estilo or None, reel=a.reel, animo=a.animo, cierre=a.cierre)
