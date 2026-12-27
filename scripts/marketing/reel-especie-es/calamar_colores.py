"""Reel ES «¿De qué color, la jibionera?» (2026-12-26, idea de Mikel). Sin IA.

Animación con voz, dibujada en canvas (calamar-colores/escena.html, pintada
fotograma a fotograma con Chromium por calamar-colores/render.mjs).

1. Dos pescadores a contraluz en un espigón del Cantábrico al atardecer: uno
   saca txipirones y el otro nada («¿Por qué tú sacas y yo no?» / «Mira el
   color de tu jibionera»).
2. El ojo del calamar: no distingue colores, ve brillo y contraste (los tres
   señuelos pierden el color).
3. Tres escenas bajo el agua en pantalla doble, «Así lo ves tú» arriba y
   «Así lo ve el calamar» abajo (en un solo tono): de noche y con agua turbia
   la luminiscente; con agua clara y sol, natural o UV. Con agua turbia, el
   índice del calamar baja.
4. Lo que está prohibido en recreativa: las luces para atraer.
5. El móvil con el índice del calamar y el agua de tu spot → costaviva.org.

Datos, solo lo que el cliente ve en la web o fuentes citables:
- Colores: ficha «Jibionera (egi)» de Aprende (assets/datos/formacion.json,
  `colores`).
- Con agua turbia el índice del calamar baja: `reglas.turbidez.preferencia`
  del calamar en assets/datos/especies.json (turbia −0,3, muy turbia −1).
- Visión: los cefalópodos tienen un solo pigmento visual (máximo hacia
  470-500 nm): no distinguen colores; ven brillo, contraste y luz polarizada
  (revisiones en PMC: PMC3049017, PMC8611331).
- RD 347/2011, art. 12.d: prohibido «el empleo de cualquier medio de atracción
  o concentración artificial de las especies a capturar y, de forma expresa,
  el uso de luces a tal objeto». No dice nada de la pintura luminiscente: no se
  afirma que la jibionera luminiscente esté prohibida.

Voces: Piper (TTS local, sin API) con voces de licencia libre:
  narrador  es_ES-davefx-medium (conjunto CC0)
  el que no saca  es_ES-carlfm-medium (dominio público, LibriVox)
  el que saca     es_ES-sharvard-medium, voz M (Sharvard Corpus, CC BY 3.0)
Los modelos no van en el repo: VOCES_DIR=<carpeta con los .onnx y .onnx.json>
(huggingface.co/rhasspy/piper-voices); `pip install piper-tts`.
Efectos: sintetizados aquí (efectos()), suaves y cosidos a cada escena.
CORTES_NARRADOR=«4.3,7.2,…» corta el audio único del narrador en la pausa más cercana a cada instante.
MUSICA_WAV=<pista> usa una música hecha aparte. Si no, «pesca» de musica.py (o ACE-Step con REEL_ID), bajo la voz con
compresión lateral: sube en los huecos y baja cuando se habla.

Con voces grabadas aparte (Speechma u otra): VOCES_AUDIO=<carpeta con voz1.mp3 … voz8.mp3>
en lugar de VOCES_DIR; el crédito de Piper se quita (Speechma no pide atribución).

Uso: VOCES_DIR=... python calamar_colores.py SALIDA_DIR
     → SALIDA_DIR/calamar-colores.mp4 y calamar-colores-hoja.jpg
     SOLO=0,5,12 → solo esos fotogramas en PNG.
"""
import array
import json
import os
import subprocess
import sys
import wave

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
import musica  # noqa: E402

FPS, SR = 30, 22050
VOCES = {
    "narrador": ("es_ES-davefx-medium", None),
    "a": ("es_ES-carlfm-medium", None),       # el que no saca
    "b": ("es_ES-sharvard-medium", 0),        # el que saca
}

# (quién, lo que se dice, lo que sale en pantalla, escena)
GUION = [
    ("a", "¿Pero por qué tú sacas txipirones y yo nada?", "¿Por qué tú sacas txipirones y yo nada?", "muelle"),
    ("b", "¿Qué color de señuelo estás usando?", "¿Qué color de señuelo estás usando?", "muelle"),
    ("narrador", "El calamar no distingue colores. Lo que ve es el brillo y el contraste.",
     "El calamar no distingue colores: ve brillo y contraste", "ojo"),
    ("narrador", "De noche, la luminiscente es la que brilla.", "De noche: LUMINISCENTE, la que brilla", "noche"),
    ("narrador", "Con agua turbia, también: es la que más destaca. Pero con agua turbia, nuestro índice del calamar baja.",
     "Agua turbia: LUMINISCENTE. Y el índice del calamar baja", "turbia"),
    ("narrador", "Con agua clara y sol, natural o UV: parece una gamba de verdad.",
     "Agua clara y sol: NATURAL o UV", "clara"),
    ("narrador", "Ojo: en recreativa están prohibidas las luces para atraer, como focos o poteras con luz.",
     "Prohibido en recreativa: luces para atraer", "prohibido"),
    ("narrador", "¿Cómo está hoy el agua en tu spot? Mira el índice del calamar en Costaviva.",
     "¿Cómo está hoy el agua en tu spot?", "movil"),
]
HUECO, INICIO, CIERRE = 0.22, 0.15, 2.2
COMPARTIR = (3.0, 6.0)
CREDITO = "Voces: Piper (davefx CC0 · carlfm dominio público · Sharvard Corpus CC BY 3.0)"


NARRADOR = [i for i, g in enumerate(GUION) if g[0] == "narrador"]


def partir_narrador(dir_audio, tmp):
    """Si el narrador viene en un solo audio (voz3.mp3 sin voz4…), lo corta por las pausas más largas.

    Hacen falta tantos cortes como frases menos uno: se toman los silencios más largos (las pausas
    entre frases deben ser más largas que las de dentro de cada frase).
    """
    orig = next((os.path.join(dir_audio, f"voz{NARRADOR[0] + 1}.{e}") for e in ("mp3", "wav", "m4a")
                 if os.path.exists(os.path.join(dir_audio, f"voz{NARRADOR[0] + 1}.{e}"))), None)
    if not orig or any(os.path.exists(os.path.join(dir_audio, f"voz{i + 1}.mp3")) for i in NARRADOR[1:]):
        return None
    ruta = os.path.join(tmp, "narrador.wav")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", orig, "-ac", "1", "-ar", str(SR), ruta], check=True)
    w = wave.open(ruta)
    a = array.array("h", w.readframes(w.getnframes()))
    n = SR // 100  # ventanas de 10 ms
    voz = [max((abs(x) for x in a[i:i + n]), default=0) > 700 for i in range(0, len(a), n)]
    silencios, i = [], 0
    while i < len(voz):
        if not voz[i]:
            j = i
            while j < len(voz) and not voz[j]:
                j += 1
            if i > 0 and j < len(voz):
                silencios.append((j - i, i, j))
            i = j
        else:
            i += 1
    guia = os.environ.get("CORTES_NARRADOR")  # «4.3,7.2,…»: la pausa más cercana a cada instante
    if guia:
        cortes = [min(silencios, key=lambda x: abs((x[1] + x[2]) / 200 - float(c))) for c in guia.split(",")]
    else:
        cortes = sorted(sorted(silencios, reverse=True)[:len(NARRADOR) - 1], key=lambda x: x[1])
    if len(cortes) < len(NARRADOR) - 1:
        sys.exit("No encuentro pausas suficientes en el audio del narrador.")
    print("Pausas entre frases (s):", [round(c[0] / 100, 2) for c in cortes],
          "· la siguiente más larga:", round(sorted(silencios, reverse=True)[len(NARRADOR) - 1][0] / 100, 2)
          if len(silencios) >= len(NARRADOR) and not guia else "-", file=sys.stderr)
    trozos, ini = [], 0
    for _, i0, j0 in cortes:
        trozos.append(a[ini * n:i0 * n])
        ini = j0
    trozos.append(a[ini * n:])
    return dict(zip(NARRADOR, trozos))


def de_archivos(dir_audio, tmp):
    """Voces grabadas aparte (Speechma, o tu voz): voz1.mp3 … voz8.mp3, una por frase, en orden.
    El narrador puede venir entero en voz3.mp3 (se corta por las pausas)."""
    clips = []
    narr = partir_narrador(dir_audio, tmp) or {}
    for i in range(len(GUION)):
        if i in narr:
            clips.append(narr[i])
            continue
        orig = next((os.path.join(dir_audio, f"voz{i + 1}.{e}") for e in ("mp3", "wav", "m4a")
                     if os.path.exists(os.path.join(dir_audio, f"voz{i + 1}.{e}"))), None)
        if not orig:
            sys.exit(f"Falta voz{i + 1}.mp3 en {dir_audio}")
        ruta = os.path.join(tmp, f"voz{i}.wav")
        # mono 22,05 kHz y sin silencios al principio y al final
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", orig, "-ac", "1", "-ar", str(SR), "-af",
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse,"
                        "silenceremove=start_periods=1:start_threshold=-45dB,areverse", ruta], check=True)
        w = wave.open(ruta)
        clips.append(array.array("h", w.readframes(w.getnframes())))
    return clips


def sintetizar(dir_voces, tmp):
    clips = []
    for i, (quien, texto, _, _) in enumerate(GUION):
        modelo, hablante = VOCES[quien]
        ruta = os.path.join(tmp, f"voz{i}.wav")
        args = [sys.executable, "-m", "piper", "-m", os.path.join(dir_voces, modelo + ".onnx"), "-f", ruta,
                "--length-scale", "0.86"]
        if hablante is not None:
            args += ["-s", str(hablante)]
        subprocess.run(args, input=texto.encode(), check=True, capture_output=True)
        w = wave.open(ruta)
        clips.append(array.array("h", w.readframes(w.getnframes())))
    return clips


def plan(clips):
    t, tiempos = INICIO, []
    for a in clips:
        d = len(a) / SR
        tiempos.append([t, t + d])
        t += d + HUECO
    dur = t - HUECO + 0.4 + CIERRE
    n = SR // FPS
    env = [[round(max((abs(x) for x in a[i:i + n]), default=0) / 32767, 3) for i in range(0, len(a), n)] for a in clips]
    return {"tiempos": tiempos, "dur": dur, "cierre": CIERRE, "compartir": list(COMPARTIR), "credito": CREDITO,
            "quien": [g[0] for g in GUION], "textos": [g[2] for g in GUION], "escenas": [g[3] for g in GUION], "env": env}


def efectos(p, sr=44100):
    """Efectos de sonido sintetizados, suaves, cosidos a la animación (escena.html)."""
    import numpy as np
    rng = np.random.default_rng(3)
    n = int(p["dur"] * sr)
    out = np.zeros(n)

    def poner(t, x, vol):
        i = int(t * sr)
        if 0 <= i < n:
            out[i:i + len(x)] += vol * x[:n - i]

    def ruido(d):
        return rng.standard_normal(int(d * sr))

    def paso_banda(x, lo, hi):
        f = np.fft.rfft(x)
        fr = np.fft.rfftfreq(len(x), 1 / sr)
        f[(fr < lo) | (fr > hi)] = 0
        return np.fft.irfft(f, len(x))

    def env(d, ataque=0.01, caida=6.0):
        t = np.arange(int(d * sr)) / sr
        return np.minimum(1, t / ataque) * np.exp(-caida * t)

    def tono(f0, f1, d, caida=6.0, forma="seno"):
        t = np.arange(int(d * sr)) / sr
        fase = 2 * np.pi * np.cumsum(np.linspace(f0, f1, len(t))) / sr
        x = np.sin(fase) if forma == "seno" else np.sign(np.sin(fase)) * 0.5
        return x * env(d, 0.005, caida)

    def norm(x):
        return x / (np.max(np.abs(x)) + 1e-9)

    splash = norm(paso_banda(ruido(0.7), 300, 5000) * env(0.7, 0.01, 7))
    whoosh_t = np.arange(int(0.5 * sr)) / sr
    whoosh = norm(paso_banda(ruido(0.5), 400, 3000) * np.sin(np.pi * whoosh_t / 0.5) ** 2)
    burbuja = lambda: norm(tono(500 + 400 * rng.random(), 1400 + 600 * rng.random(), 0.09, 30))  # noqa: E731
    brillo = norm(sum(tono(f, f, 0.8, 5) for f in (1568, 2093, 2637)))
    pop = norm(tono(900, 500, 0.06, 40))
    baja = norm(tono(660, 330, 0.5, 4))
    zumbido = norm(paso_banda(tono(110, 110, 0.35, 5, "cuadrada"), 60, 1500))
    campana = norm(tono(1046, 1046, 1.2, 3) + 0.5 * tono(1568, 1568, 1.2, 4))

    poner(0.35, splash, 0.45)
    poner(1.6, splash, 0.25)
    ant = None
    for i, (t0, t1) in enumerate(p["tiempos"]):
        esc = p["escenas"][i]
        if esc != ant and i:
            poner(max(0, t0 - 0.3), whoosh, 0.35)
        if esc in ("noche", "turbia", "clara"):
            poner(t0 + 0.5, brillo, 0.12)
            for k in range(int((t1 - t0) * 2)):
                poner(t0 + 0.3 + k * 0.5 + 0.2 * rng.random(), burbuja(), 0.10)
            if esc == "turbia":
                poner(t0 + 2.7, baja, 0.22)
        if esc == "ojo":
            poner(t0 + 2.0, brillo, 0.12)
        if esc == "prohibido":
            poner(t0 + 0.1, zumbido, 0.25)
        if esc == "movil":
            for k in range(3):
                poner(t0 + 0.6 + 0.45 * k, pop, 0.3)
            poner(t0 + 2.2, pop, 0.35)
        ant = esc
    poner(p["dur"] - p["cierre"], campana, 0.25)
    return np.stack([out, out], 1)


def main():
    sal = os.path.abspath(sys.argv[1])
    os.makedirs(sal, exist_ok=True)
    if os.environ.get("VOCES_AUDIO"):
        clips = de_archivos(os.environ["VOCES_AUDIO"], sal)
    else:
        voces = os.environ.get("VOCES_DIR") or sys.exit("Falta VOCES_DIR (modelos de Piper) o VOCES_AUDIO (voz1.mp3…).")
        clips = sintetizar(voces, sal)
    p = plan(clips)
    if os.environ.get("VOCES_AUDIO"):
        p["credito"] = ""
    ruta_plan = os.path.join(sal, "plan.json")
    json.dump(p, open(ruta_plan, "w"), ensure_ascii=False)
    render = os.path.join(AQUI, "calamar-colores", "render.mjs")
    if os.environ.get("SOLO"):
        subprocess.run(["node", render, ruta_plan, sal, "--solo", os.environ["SOLO"]], check=True)
        print(json.dumps({"dur": p["dur"], "tiempos": p["tiempos"]}))
        return
    vz = os.path.join(sal, "voz.wav")
    out = array.array("h", [0]) * int(p["dur"] * SR)
    for a, (t0, _) in zip(clips, p["tiempos"]):
        i0 = int(t0 * SR)
        trozo = a[:max(0, len(out) - i0)]
        out[i0:i0 + len(trozo)] = trozo
    w = wave.open(vz, "wb")
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
    w.close()
    mus = os.path.join(sal, "musica.wav")
    if os.environ.get("MUSICA_WAV"):  # pista hecha aparte (p. ej. ACE-Step con musica-reel.yml)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.environ["MUSICA_WAV"], "-t", f"{p['dur']:.2f}", "-af",
                        f"afade=t=out:st={p['dur'] - 1.2:.2f}:d=1.2", mus], check=True)
    else:
        musica.guardar(mus, p["dur"], 26, "pesca", reel=os.environ.get("REEL_ID"), animo="base", cierre=CIERRE)
    import numpy as np
    fx = os.path.join(sal, "efectos.wav")
    x = (np.clip(efectos(p), -1, 1) * 32767).astype("<i2")
    w = wave.open(fx, "wb")
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(44100)
    w.writeframes(x.tobytes())
    w.close()
    audio = os.path.join(sal, "audio.wav")
    # Música viva y presente; se aparta (compresión lateral) cuando habla alguien.
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", vz, "-i", mus, "-i", fx, "-filter_complex",
                    "[0:a]aresample=44100,pan=stereo|c0=c0|c1=c0,highpass=f=90,acompressor=threshold=-20dB:ratio=3,volume=1.8,asplit[v][vs];"
                    "[1:a]aresample=44100,volume=0.7[m];[2:a]volume=0.8[fx];"
                    "[m][vs]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=350[md];"
                    "[v][md][fx]amix=inputs=3:duration=longest:normalize=0,loudnorm=I=-15:TP=-1.5[o]",
                    "-map", "[o]", audio], check=True)
    mudo = os.path.join(sal, "mudo.mp4")
    if not (os.environ.get("REUSAR_MUDO") and os.path.exists(mudo)):  # mismo plan: solo cambia el sonido
        subprocess.run(["node", render, ruta_plan, mudo], check=True)
    mp4 = os.path.join(sal, "calamar-colores.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mudo, "-i", audio, "-c:v", "copy", "-c:a", "aac", "-b:a", "160k",
                    "-shortest", "-movflags", "+faststart", mp4], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp4, "-vf", "fps=1,scale=216:384,tile=8x5",
                    "-frames:v", "1", "-q:v", "3", os.path.join(sal, "calamar-colores-hoja.jpg")], check=True)
    print(json.dumps({"mp4": mp4, "dur": p["dur"], "tiempos": p["tiempos"]}))


if __name__ == "__main__":
    main()
