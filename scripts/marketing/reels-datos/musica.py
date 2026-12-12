"""Música original sintetizada para los reels de datos (sin licencias de terceros).

La misma receta que la del reel del agua que se enfría (2026-12-11): pad,
bajo, arpegio en corcheas y bombo suave. Cambian el tempo y la progresión
según la `semilla`, para que no suenen todos igual.

Uso: python musica.py salida.wav segundos [semilla]
"""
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


def guardar(ruta, dur, semilla=0):
    st, sr = generar(dur, semilla)
    w = wave.open(ruta, "wb")
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(sr)
    w.writeframes((st * 32767).astype("<i2").tobytes())
    w.close()


if __name__ == "__main__":
    guardar(sys.argv[1], float(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 0)
