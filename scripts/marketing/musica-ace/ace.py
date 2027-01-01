"""Música de los reels con ACE-Step 1.5: una pista instrumental DISTINTA por reel.

ACE-Step 1.5 (github.com/ACE-Step/ACE-Step-1.5, licencia MIT; su ficha del
modelo dice que lo generado se puede usar comercialmente) corre en local, en
CPU, sin API de pago ni IA de terceros en la nube. Lo llama `musica.guardar`
(reels-datos/musica.py) cuando se le pasa `reel=`; si ACE-Step no está o
falla, `musica.guardar` vuelve a la música sintetizada de siempre y lo dice.

Reglas (CLAUDE.md «Música con ACE-Step»):
- Siempre instrumental, sin voces. Nunca nombres de artistas, canciones ni
  «al estilo de» nadie: el caption es el estilo suave que pidió Mikel
  (2026-12-24; antes el B y la pista 1) con un retoque suave por ánimo.
- Cada reel, su pista: semilla = hash(reel + intento); el registro
  datos-robots/marketing/musica-usada.json (sin datos personales) impide
  repetir la misma semilla con el mismo caption.
- El modelo de lenguaje (5Hz LM) nunca se carga (thinking y CoT apagados):
  en CPU se va a 15 GB.

Entorno: ACE_STEP_DIR (clon de ACE-Step con sus checkpoints), opcional
ACE_STEP_PYTHON (por defecto $ACE_STEP_DIR/.venv/bin/python) y
ACESTEP_CHECKPOINTS_DIR. Sin ACE_STEP_DIR, o con MUSICA_ACE=0, no se usa.
"""
import datetime
import hashlib
import json
import os
import re
import subprocess
import tempfile

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.abspath(os.path.join(AQUI, "..", "..", ".."))
REGISTRO = os.path.join(RAIZ, "datos-robots", "marketing", "musica-usada.json")

# Estilo suave (Mikel, 2026-12-24: la B le pareció «muy estridente»): sin
# metales ni platillos, cuerdas y piano cálidos, percusión suave. Antes, el
# estilo B (cinematográfico con metales, 24/12) y la pista 1 (23/12).
BASE = ("gentle cinematic instrumental, warm soft strings and piano, light acoustic guitar, subtle soft percussion, "
        "calm and evocative, mellow, no brass, no cymbals, no synthesizer, {bpm} bpm, major key")
# Variación suave por ánimo, siempre sobre el estilo suave: (añadido al caption, bpm).
ANIMOS = {
    "base": ("", 90),          # especie, curiosidad, NZ / inglés
    "vacia": ("slowly evolving, sense of wonder", 90),       # «Vacía el mar»
    "temporal": ("a little more movement, steady soft pulse", 100),  # temporal / después del temporal
}
SIN_VOCES = "no vocals"
LUFS, PICO_DB = -18.0, -2.0   # más suave (Mikel, 24/12: «muy estridente»); antes −16 LUFS y pico −1 dBFS
# Ánimo «suave» (PR #1088: reels de especie y evergreen, y los que suenan con
# ellos, como Rías Baixas): desde el 24/12 es el mismo caption que el de por
# defecto y el mismo volumen.
SUAVE = BASE.format(bpm=90)
VOLUMEN = {"suave": (LUFS, PICO_DB)}
MIN_ACE_S = 10                 # ACE-Step no genera menos de 10 s


class NoDisponible(RuntimeError):
    """ACE-Step no está instalado o se ha apagado: toca la sintetizada."""


def normalizar_animo(animo):
    a = (animo or "base").lower()
    if a == "suave":
        return "suave"
    if a in ("vacia", "vacía", "vacia-el-mar", "vacía-el-mar"):
        return "vacia"
    if a.startswith("temporal") or a in ("despues-del-temporal", "después-del-temporal", "lubina", "fondo", "costa"):
        return "temporal"
    return "base"


def caption(animo=None):
    # ACE_CAPTION (solo a mano, workflow musica-reel.yml): probar variantes para
    # que Mikel elija; siempre instrumental.
    propio = os.environ.get("ACE_CAPTION", "").strip()
    if propio:
        return propio if SIN_VOCES in propio else f"{propio}, {SIN_VOCES}"
    if normalizar_animo(animo) == "suave":
        return f"{SUAVE}, {SIN_VOCES}"
    extra, bpm = ANIMOS[normalizar_animo(animo)]
    texto = BASE.format(bpm=bpm)
    return ", ".join(x for x in (texto, extra, SIN_VOCES) if x)


def bpm(animo=None):
    if os.environ.get("ACE_BPM", "").strip().isdigit():
        return int(os.environ["ACE_BPM"])
    return 90 if normalizar_animo(animo) == "suave" else ANIMOS[normalizar_animo(animo)][1]


def semilla(reel, intento=0):
    h = hashlib.sha256(f"{reel}:{intento}".encode()).hexdigest()
    return int(h[:8], 16) & 0x7FFFFFFF


def leer_registro(ruta=None):
    ruta = ruta or os.environ.get("MUSICA_REGISTRO") or REGISTRO
    try:
        with open(ruta) as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def guardar_registro(entradas, ruta=None):
    ruta = ruta or os.environ.get("MUSICA_REGISTRO") or REGISTRO
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    with open(ruta, "w") as f:
        json.dump(entradas, f, ensure_ascii=False, indent=1)
        f.write("\n")


def elegir(reel, animo=None, registro=None):
    """Semilla y caption que nunca se han usado juntos (intento 0, 1, 2…)."""
    usados = {(e["semilla"], e["caption"]) for e in (registro or [])}
    cap = caption(animo)
    intento = 0
    while (semilla(reel, intento), cap) in usados:
        intento += 1
    return {"reel": reel, "intento": intento, "semilla": semilla(reel, intento), "caption": cap,
            "animo": normalizar_animo(animo), "bpm": bpm(animo)}


def python_ace():
    if os.environ.get("MUSICA_ACE", "1") == "0":
        raise NoDisponible("MUSICA_ACE=0")
    raiz = os.environ.get("ACE_STEP_DIR")
    if not raiz or not os.path.isdir(raiz):
        raise NoDisponible("sin ACE_STEP_DIR")
    py = os.environ.get("ACE_STEP_PYTHON") or os.path.join(raiz, ".venv", "bin", "python")
    if not os.path.exists(py):
        raise NoDisponible(f"no existe {py}")
    return raiz, py


def _ffmpeg(*args, capturar=False):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", *args], check=True,
                       capture_output=True, text=True)
    return r.stderr if capturar else None


def postproceso(entrada, salida, dur, cierre=2.0, lufs=LUFS, pico=PICO_DB):
    """Recorta a la duración del reel, iguala el volumen (LUFS) y funde bajo la tarjeta de cierre."""
    cierre = max(0.5, min(float(cierre), dur / 2))
    medida = _ffmpeg("-i", entrada, "-af", f"atrim=0:{dur:.3f},loudnorm=I={lufs}:TP={pico}:LRA=11:print_format=json",
                     "-f", "null", "-", capturar=True)
    m = json.loads(re.findall(r"\{[^{}]*\}", medida)[-1])
    filtro = (f"atrim=0:{dur:.3f},asetpts=PTS-STARTPTS,"
              f"loudnorm=I={lufs}:TP={pico}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
              f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,"
              f"aresample=44100,afade=t=in:st=0:d=0.05,afade=t=out:st={dur - cierre:.3f}:d={cierre:.3f}")
    _ffmpeg("-i", entrada, "-af", filtro, "-ac", "2", "-ar", "44100", "-c:a", "pcm_s16le", salida)


def generar(ruta, dur, reel, animo=None, cierre=2.0, registro_ruta=None, timeout=1200):
    """Pista ACE-Step en `ruta` (WAV 44,1 kHz estéreo). Devuelve lo apuntado en el registro."""
    raiz, py = python_ace()
    registro = leer_registro(registro_ruta)
    e = elegir(reel, animo, registro)
    with tempfile.TemporaryDirectory() as tmp:
        peticion = os.path.join(tmp, "peticion.json")
        with open(peticion, "w") as f:
            json.dump({"caption": e["caption"], "duracion": max(MIN_ACE_S, int(dur) + 1), "semilla": e["semilla"],
                       "bpm": e["bpm"], "salida_dir": tmp}, f)
        env = {**os.environ, "ACE_STEP_DIR": raiz, "ACESTEP_VAE_DECODE_CHUNK_SIZE": "32", "HF_HUB_OFFLINE": "1"}
        r = subprocess.run([py, "-I", os.path.join(AQUI, "ejecutar_ace.py"), peticion], env=env, cwd=raiz,
                           capture_output=True, text=True, timeout=timeout)
        wavs = re.findall(r"^ACE_WAV=(.+)$", r.stdout, re.M)
        if r.returncode != 0 or not wavs:
            lineas = [x for x in (r.stderr or r.stdout).splitlines() if x.strip()]
            raise RuntimeError(f"ACE-Step salió con {r.returncode}: {' | '.join(lineas[-3:])[-280:]}")
        postproceso(wavs[-1].strip(), ruta, dur, cierre, *VOLUMEN.get(e["animo"], (LUFS, PICO_DB)))
    apunte = {**{k: e[k] for k in ("reel", "intento", "semilla", "animo", "caption")},
              "duracion": round(float(dur), 2), "fecha": datetime.date.today().isoformat()}
    registro = leer_registro(registro_ruta)  # releído: otro reel pudo apuntar mientras tanto
    registro.append(apunte)
    guardar_registro(registro, registro_ruta)
    return {"fuente": "ace", **apunte}
