"""Corre DENTRO del entorno de ACE-Step 1.5 (su .venv): genera una pista.

No se importa desde los reels: lo lanza `ace.py` con el Python de ACE-Step
(ACE_STEP_PYTHON o $ACE_STEP_DIR/.venv/bin/python). Solo el DiT turbo, el VAE
y el codificador de texto: el modelo de lenguaje (5Hz LM) NO se carga nunca
(en CPU se va a 15 GB y revienta), y nada se descarga aquí (HF_HUB_OFFLINE).

Uso: python ejecutar_ace.py peticion.json
  peticion: {"caption", "duracion", "semilla", "bpm", "salida_dir", "pasos"}
Escribe en salida_dir la pista WAV e imprime al final una línea
`ACE_WAV=<ruta>`.
"""
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")
os.environ.setdefault("ACESTEP_VAE_DECODE_CHUNK_SIZE", "32")  # sin esto, el VAE revienta en CPU


def main(ruta):
    p = json.load(open(ruta))
    raiz = os.environ["ACE_STEP_DIR"]
    sys.path.insert(0, raiz)
    import acestep.model_downloader as md
    # Sin el LM: que la comprobación del «modelo principal» no exija sus pesos
    # (si no, intentaría bajarse 3,5 GB que no usamos).
    md.MAIN_MODEL_COMPONENTS[:] = [c for c in md.MAIN_MODEL_COMPONENTS if "lm" not in c.lower()]
    from acestep.handler import AceStepHandler
    from acestep.llm_inference import LLMHandler
    from acestep.inference import GenerationParams, GenerationConfig, generate_music

    dit = AceStepHandler()
    msg, ok = dit.initialize_service(project_root=raiz, config_path="acestep-v15-turbo", device="cpu",
                                     use_flash_attention=False, compile_model=False,
                                     offload_to_cpu=False, offload_dit_to_cpu=False)
    if not ok:
        raise SystemExit(f"ACE-Step no arranca: {msg}")
    llm = LLMHandler()  # sin inicializar: nunca se carga el LM
    params = GenerationParams(
        caption=p["caption"], lyrics="[Instrumental]", instrumental=True,
        bpm=p.get("bpm"), duration=float(p["duracion"]), inference_steps=int(p.get("pasos", 8)),
        seed=int(p["semilla"]), thinking=False, use_cot_metas=False, use_cot_caption=False,
        use_cot_language=False,
    )
    config = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[int(p["semilla"])], audio_format="wav")
    res = generate_music(dit, llm, params, config, save_dir=p["salida_dir"])
    if not res.success or not res.audios:
        raise SystemExit(f"ACE-Step falló: {getattr(res, 'error', None) or getattr(res, 'status_message', '')}")
    print(f"ACE_WAV={res.audios[0]['path']}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
