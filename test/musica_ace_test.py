"""Música con ACE-Step (2026-12-23): sin el modelo (ni torch).

- Semilla distinta por reel y el registro nunca repite semilla + caption.
- El caption nunca nombra artistas ni «al estilo de», y siempre es instrumental.
- Respaldo: sin ACE-Step, o si falla, sale la sintetizada de musica.py y se dice.
- Con un ACE-Step de mentira (si hay ffmpeg): recorte, fundido y registro.

Uso: python -I test/musica_ace_test.py
"""
import json
import os
import re
import shutil
import stat
import sys
import tempfile
import wave

RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "reels-datos"))
sys.path.insert(0, os.path.join(RAIZ, "scripts", "marketing", "musica-ace"))
import ace  # noqa: E402
import musica  # noqa: E402

PROHIBIDO = re.compile(r"style of|in the style|estilo de|inspired by|sounds like|à la|like [A-Z]|feat\.|cover of|"
                       r"vocal(?!s\b)|singer|voice|lyrics|\brap\b|choir", re.I)
FALLOS = []


def prueba(f):
    try:
        f()
        print(f"ok   {f.__name__}")
    except AssertionError as e:
        FALLOS.append(f.__name__)
        print(f"FALLO {f.__name__}: {e}")
    return f


def limpiar_entorno():
    for k in ("ACE_STEP_DIR", "ACE_STEP_PYTHON", "MUSICA_ACE", "MUSICA_INFORME"):
        os.environ.pop(k, None)


@prueba
def semillas_distintas_por_reel():
    reels = [f"2026-12-{d:02d}-{f}-{z}" for d in range(1, 29) for f in ("sst", "temporal", "vacia") for z in ("asturias", "nz-hauraki")]
    s = [ace.semilla(r) for r in reels]
    assert len(set(s)) == len(s), "dos reels con la misma semilla"
    assert ace.semilla("x") == ace.semilla("x"), "la semilla no es estable"
    assert ace.semilla("x", 0) != ace.semilla("x", 1), "el intento no cambia la semilla"
    assert all(0 <= x < 2 ** 31 for x in s)


@prueba
def el_registro_no_repite():
    registro = []
    vistos = set()
    for _ in range(5):  # el mismo reel cinco veces: cinco pistas distintas
        e = ace.elegir("2026-12-24-temporal-costa-norte", "temporal", registro)
        assert (e["semilla"], e["caption"]) not in vistos, "repite semilla + caption"
        vistos.add((e["semilla"], e["caption"]))
        registro.append(e)
    assert [e["intento"] for e in registro] == [0, 1, 2, 3, 4]
    # El registro del repo tampoco repite.
    reg = ace.leer_registro(ace.REGISTRO)
    pares = [(e["semilla"], e["caption"]) for e in reg]
    assert len(pares) == len(set(pares)), "musica-usada.json repite semilla + caption"
    for e in reg:
        assert set(e) <= {"reel", "intento", "semilla", "animo", "caption", "duracion", "fecha"}, f"campo inesperado en el registro: {e}"
        assert "@" not in json.dumps(e), "el registro no lleva emails"


@prueba
def caption_sin_artistas_e_instrumental():
    base = "gentle cinematic instrumental, warm soft strings and piano, light acoustic guitar, subtle soft percussion, calm and evocative, mellow, no brass, no cymbals, no synthesizer"
    for animo in (None, "base", "especie", "curiosidad", "nz", "vacia", "vacía", "temporal", "temporal-lubina", "despues-del-temporal"):
        c = ace.caption(animo)
        assert c.startswith(base), f"{animo}: no parte del estilo suave"
        assert "instrumental" in c and "no vocals" in c, f"{animo}: no es instrumental"
        assert "major key" in c, f"{animo}: no está en mayor"
        assert not PROHIBIDO.search(c.replace("no vocals", "")), f"{animo}: caption con algo prohibido: {c}"
        assert c == c.lower(), f"{animo}: mayúsculas (¿un nombre propio?): {c}"
    assert "sense of wonder" in ace.caption("vacia") and "90 bpm" in ace.caption("vacia")
    assert "steady soft pulse" in ace.caption("temporal") and "100 bpm" in ace.caption("temporal")
    assert all("no brass" in ace.caption(a) and "no cymbals" in ace.caption(a) for a in ("base", "vacia", "temporal"))
    assert (ace.LUFS, ace.PICO_DB) == (-18.0, -2.0), "más suave: −18 LUFS, pico −2 dBFS"
    # El ánimo «suave» (PR #1088) es el mismo caption que el de por defecto.
    assert ace.caption("suave") == ace.caption("base") == "gentle cinematic instrumental, warm soft strings and piano, light acoustic guitar, subtle soft percussion, calm and evocative, mellow, no brass, no cymbals, no synthesizer, 90 bpm, major key, no vocals"
    assert ace.caption("nz") == ace.caption(None) == ace.caption("especie")
    assert ace.normalizar_animo("cualquiera") == "base"
    os.environ["ACE_CAPTION"], os.environ["ACE_BPM"] = "warm cinematic instrumental, 105 bpm, major key", "105"
    assert ace.caption("vacia") == "warm cinematic instrumental, 105 bpm, major key, no vocals" and ace.bpm("vacia") == 105
    os.environ.pop("ACE_CAPTION"); os.environ.pop("ACE_BPM")
    assert ace.bpm("vacia") == 90


@prueba
def respaldo_sin_ace():
    limpiar_entorno()
    with tempfile.TemporaryDirectory() as tmp:
        os.environ["MUSICA_INFORME"] = os.path.join(tmp, "informe.json")
        os.environ["MUSICA_REGISTRO"] = os.path.join(tmp, "registro.json")
        ruta = os.path.join(tmp, "m.wav")
        info = musica.guardar(ruta, 3.0, 1, "pesca", reel="prueba-sin-ace", animo="base")
        assert info["fuente"] == "sintetizada" and "ACE_STEP_DIR" in info["motivo"], info
        assert json.load(open(os.environ["MUSICA_INFORME"]))["fuente"] == "sintetizada"
        with wave.open(ruta) as w:
            assert w.getnchannels() == 2 and abs(w.getnframes() / w.getframerate() - 3.0) < 0.01
        assert not os.path.exists(os.environ["MUSICA_REGISTRO"]), "el respaldo no apunta en el registro"
        os.environ["MUSICA_ACE"] = "0"
        os.environ["ACE_STEP_DIR"] = tmp
        assert musica.guardar(ruta, 2.0, reel="x")["fuente"] == "sintetizada"
    limpiar_entorno()


def ace_falso(tmp, ok=True):
    """Un «Python de ACE-Step» de mentira: lee la petición y deja un WAV (o falla)."""
    py = os.path.join(tmp, "python-falso")
    with open(py, "w") as f:
        f.write(f"""#!{sys.executable}
import json, math, os, struct, sys, wave
if {not ok}:
    print("RuntimeError: sin memoria", file=sys.stderr); sys.exit(3)
p = json.load(open(sys.argv[-1]))
sr = 48000; n = int(sr * p["duracion"])
ruta = os.path.join(p["salida_dir"], "falsa.wav")
w = wave.open(ruta, "wb"); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
w.writeframes(b"".join(struct.pack("<hh", v, v) for v in (int(8000 * math.sin(2 * math.pi * 220 * i / sr)) for i in range(n))))
w.close()
print("ACE_WAV=" + ruta)
""")
    os.chmod(py, os.stat(py).st_mode | stat.S_IEXEC)
    os.environ["ACE_STEP_DIR"] = tmp
    os.environ["ACE_STEP_PYTHON"] = py


@prueba
def respaldo_si_ace_falla():
    limpiar_entorno()
    with tempfile.TemporaryDirectory() as tmp:
        ace_falso(tmp, ok=False)
        os.environ["MUSICA_REGISTRO"] = os.path.join(tmp, "registro.json")
        ruta = os.path.join(tmp, "m.wav")
        info = musica.guardar(ruta, 2.5, 0, None, reel="prueba-falla")
        assert info["fuente"] == "sintetizada" and "falló" in info["motivo"], info
        assert os.path.getsize(ruta) > 1000
        assert ace.leer_registro() == []
    limpiar_entorno()


@prueba
def ace_de_mentira_recorta_y_apunta():
    if not shutil.which("ffmpeg"):
        print("     (sin ffmpeg: se salta)")
        return
    limpiar_entorno()
    with tempfile.TemporaryDirectory() as tmp:
        ace_falso(tmp)
        os.environ["MUSICA_REGISTRO"] = os.path.join(tmp, "registro.json")
        ruta = os.path.join(tmp, "m.wav")
        a = musica.guardar(ruta, 13.4, 0, "pesca", reel="reel-x", animo="base", cierre=1.8)
        assert a["fuente"] == "ace", a
        with wave.open(ruta) as w:
            assert w.getframerate() == 44100 and w.getnchannels() == 2
            assert abs(w.getnframes() / 44100 - 13.4) < 0.05, w.getnframes() / 44100
            w.setpos(w.getnframes() - 200)
            cola = w.readframes(200)
            assert max(abs(int.from_bytes(cola[i:i + 2], "little", signed=True)) for i in range(0, len(cola), 2)) < 200, "no funde al final"
        b = musica.guardar(ruta, 13.4, 0, "pesca", reel="reel-x", animo="base")
        reg = ace.leer_registro()
        assert len(reg) == 2 and reg[0]["semilla"] != reg[1]["semilla"], "el mismo reel repitió pista"
        assert b["intento"] == 1
    limpiar_entorno()


@prueba
def b_suave_para_especie_y_evergreen():
    # Mikel, 24/12: la B «muy estridente» en lubina y agua turbia → B suave, sin metales ni platillos, a −18 LUFS.
    c = ace.caption("suave")
    assert c.startswith("gentle cinematic instrumental") and c.endswith("no vocals")
    assert "no brass" in c and "no cymbals" in c and "no synthesizer" in c and "90 bpm" in c
    assert not PROHIBIDO.search(c.replace("no vocals", ""))
    assert ace.bpm("suave") == 90 and ace.VOLUMEN["suave"] == (-18.0, -2.0)
    assert ace.normalizar_animo("suave") == "suave"


if __name__ == "__main__":
    os.environ.pop("MUSICA_REGISTRO", None)
    if FALLOS:
        print(f"{len(FALLOS)} fallo(s): {', '.join(FALLOS)}")
        sys.exit(1)
    print("musica_ace_test: todo bien")

