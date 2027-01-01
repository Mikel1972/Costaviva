#!/usr/bin/env bash
# scripts/temporal/grabador/bucle.sh — lo lanza grabador-temporal.yml.
# Grabador del temporal (2026-12-17, TEMPORAL). Una pasada por franja de
# 30 min durante ~5 h 20 min (el job dura como mucho 6 h), y para antes si
# llega el 2026-12-22 00:00 UTC. Cada pasada se sube al repo con [skip ci]
# (sin despliegue de Cloudflare Pages). Los fotogramas se quedan en
# /tmp/fotogramas-temporal y el workflow los sube como artefacto privado.
set -u
D=datos-robots/temporal-2026-12
FOTOS=/tmp/fotogramas-temporal
FIN=$(date -u -d 2026-12-22T00:00:00Z +%s)
INICIO=$(date -u +%s)
LIMITE=$((INICIO + 320 * 60))
mkdir -p "$FOTOS"
git config user.name "github-actions[bot]"
git config user.email "noreply@anthropic.com"

pasada() {
  git pull -q --rebase origin main || { git rebase --abort 2>/dev/null; echo "::warning::git pull falló"; }
  python3 scripts/temporal/grabador/boyas.py --salida /tmp/boyas-grabador.json --horas 4 || echo "::warning::boyas.py falló"
  node scripts/temporal/grabador/grabar.mjs --boyas /tmp/boyas-grabador.json --dir "$D" --fotos "$FOTOS" || echo "::warning::grabar.mjs falló"
  git add "$D"
  if git diff --cached --quiet; then echo "Sin cambios."; return 0; fi
  git commit -qm "Grabador del temporal [skip ci]"
  for i in 1 2 3 4 5; do
    git pull -q --rebase origin main && git push -q origin HEAD:main && return 0
    git rebase --abort 2>/dev/null || true
    sleep $((5 * i))
  done
  echo "::warning::No se pudo subir $D (se reintenta en la siguiente pasada)"
}

while :; do
  AHORA=$(date -u +%s)
  [ "$AHORA" -ge "$FIN" ] && { echo "Fin de la grabación (22/12)."; break; }
  [ "$AHORA" -ge "$LIMITE" ] && { echo "Fin de este job; sigue el siguiente de la cola."; break; }
  pasada
  # Siguiente franja de 30 min, a los 5 min de empezar (Copernicus y el edge
  # ya tienen lo nuevo).
  AHORA=$(date -u +%s)
  SIGUIENTE=$(( (AHORA / 1800 + 1) * 1800 + 300 ))
  [ "$SIGUIENTE" -ge "$LIMITE" ] && { echo "La siguiente franja ya es del próximo job."; break; }
  sleep $((SIGUIENTE - AHORA))
done
