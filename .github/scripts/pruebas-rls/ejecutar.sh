#!/usr/bin/env bash
# Pruebas de RLS automáticas (comun, estandares/seguridad.md, ampliación 3).
#
#   ejecutar.sh produccion   copia el ESQUEMA de producción (sin datos) a la
#                            base de prueba local y prueba la RLS
#   ejecutar.sh autoprueba   carga el esquema de juguete con fallos plantados
#                            y comprueba que el motor los encuentra todos
#
# Variables:
#   PRUEBA           base de prueba local (desechable). Se niega a seguir si
#                    no es localhost: el motor crea usuarios y filas.
#   SUPABASE_DB_URL  solo en modo produccion; solo se lee (pg_dump
#                    --schema-only, los buckets y la lista de extensiones,
#                    todo en transacciones de solo lectura).
set -euo pipefail
cd "$(dirname "$0")"
MODO="${1:?uso: ejecutar.sh produccion|autoprueba}"
: "${PRUEBA:?falta PRUEBA}"
RESUMEN="${GITHUB_STEP_SUMMARY:-/dev/null}"

case "$PRUEBA" in
  *@localhost:*|*@127.0.0.1:*|*@localhost/*|*@127.0.0.1/*) ;;
  *) echo "::error::PRUEBA no es una base local: el motor nunca se ejecuta contra producción."; exit 1 ;;
esac

local_psql() { psql "$PRUEBA" -X -q "$@"; }

if [ "$MODO" = produccion ]; then
  if [ -z "${SUPABASE_DB_URL:-}" ]; then
    echo "::error::Falta el secret SUPABASE_DB_URL."
    exit 1
  fi
  # pg_dump necesita el modo sesión del pooler (5432), no el 6543.
  URL="${SUPABASE_DB_URL/:6543\//:5432/}"

  # Las extensiones de producción (pg_dump --schema=public no las crea). En
  # una transacción de solo lectura; pg_dump ya trabaja siempre en una.
  psql "$URL" -X -q -tA -F ' ' -c "begin transaction read only" \
    -c "select e.extname, n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname <> 'plpgsql'" \
    -c "commit" > extensiones.txt

  # Solo el esquema: ni una fila de datos de usuarios. Más los buckets de
  # storage (su configuración: nombre y si es público), que las policies
  # de storage.objects necesitan.
  pg_dump "$URL" --schema-only --schema=public --schema=auth --schema=storage --file=esquema.sql
  pg_dump "$URL" --data-only --table=storage.buckets --file=buckets.sql
  echo "Esquema de producción copiado ($(grep -c '^CREATE TABLE' esquema.sql) tablas en public, auth y storage)."

  # La imagen trae auth y storage de una versión antigua: se borran para que
  # entren tal como están en producción (igual que copia-bd.yml).
  local_psql -c "drop schema if exists auth cascade; drop schema if exists storage cascade;" 2> /dev/null
  while read -r ext esq; do
    local_psql -c "create schema if not exists \"$esq\"; create extension if not exists \"$ext\" with schema \"$esq\";" > /dev/null 2>&1 || true
  done < extensiones.txt
  # Es solo esquema (sin datos), así que los errores se pueden enseñar.
  local_psql -f esquema.sql > /dev/null 2> restaurar.log || true
  local_psql -f buckets.sql > /dev/null 2>> restaurar.log || true
  N=$(grep -c 'ERROR' restaurar.log || true)
  echo "Esquema restaurado con $N avisos (objetos que la imagen ya trae, roles que no existen...)."
  grep 'ERROR' restaurar.log | sort | uniq -c | sort -rn | head -20 || true
  rm -f esquema.sql buckets.sql extensiones.txt
  CONFIG=config.sql
else
  local_psql -v ON_ERROR_STOP=1 -f autoprueba/supabase-minimo.sql -f autoprueba/esquema.sql > /dev/null
  CONFIG=autoprueba/config.sql
fi

local_psql -v ON_ERROR_STOP=1 -f motor.sql -f "$CONFIG" -c "select rls_prueba.ejecutar()" > /dev/null

consulta() { local_psql -tA -F $'\t' -c "$1"; }
FALLOS=$(consulta "select count(*) from rls_prueba.resultado where estado = 'FALLO'")
AVISOS=$(consulta "select count(*) from rls_prueba.resultado where estado = 'AVISO'")
PROBADAS=$(consulta "select count(distinct tabla) from rls_prueba.fila")
LADO=$(consulta "select count(distinct f.tabla) from rls_prueba.fila f join rls_prueba.tabla t using (tabla) where t.tipo = 'lado'")
OKS=$(consulta "select count(*) from rls_prueba.resultado where estado = 'OK'")

if [ "$MODO" = autoprueba ]; then
  consulta "select tabla || '|' || operacion || '|' || actor from rls_prueba.resultado where estado = 'FALLO'" | LC_ALL=C sort > obtenido.txt
  if diff -u autoprueba/esperado.txt obtenido.txt; then
    echo "Autoprueba bien: el motor encuentra los $FALLOS fallos plantados y nada más."
    echo "### Autoprueba del motor de RLS: bien ($FALLOS fallos plantados encontrados)" >> "$RESUMEN"
    rm -f obtenido.txt
    exit 0
  fi
  echo "::error::La autoprueba no da lo esperado (arriba, la diferencia): el motor ha cambiado de comportamiento."
  consulta "select estado, tabla, operacion, actor, detalle from rls_prueba.resultado where estado in ('FALLO', 'AVISO') order by 1, 2"
  rm -f obtenido.txt
  exit 1
fi

{
  echo "### Pruebas de RLS"
  echo ""
  echo "Tablas probadas: $PROBADAS ($LADO con dueño). Comprobaciones bien: $OKS. Fallos: **$FALLOS**. Avisos: $AVISOS."
  echo ""
} >> "$RESUMEN"

if [ "$FALLOS" -gt 0 ]; then
  echo ""
  echo "FALLOS (quién puede hacer qué donde no debe):"
  consulta "select tabla, upper(operacion), detalle from rls_prueba.resultado where estado = 'FALLO' order by tabla, id" |
    while IFS=$'\t' read -r tabla op detalle; do
      echo "::error title=RLS ${tabla} ${op}::${detalle}"
      echo "  - ${tabla} · ${op} · ${detalle}"
    done
  {
    echo "| Tabla | Operación | Qué pasa |"
    echo "|---|---|---|"
    consulta "select tabla, upper(operacion), detalle from rls_prueba.resultado where estado = 'FALLO' order by tabla, id" |
      while IFS=$'\t' read -r tabla op detalle; do echo "| \`$tabla\` | $op | $detalle |"; done
    echo ""
  } >> "$RESUMEN"
fi

if [ "$AVISOS" -gt 0 ]; then
  echo ""
  echo "AVISOS (no fallan, pero esa parte no se ha podido comprobar):"
  consulta "select coalesce(tabla, '-'), operacion, detalle from rls_prueba.resultado where estado = 'AVISO' order by tabla, id" |
    while IFS=$'\t' read -r tabla op detalle; do
      echo "::warning title=RLS ${tabla} ${op}::${detalle}"
      echo "  - ${tabla} · ${op} · ${detalle}"
    done
  {
    echo "<details><summary>Avisos ($AVISOS)</summary>"
    echo ""
    consulta "select coalesce(tabla, '-'), operacion, detalle from rls_prueba.resultado where estado = 'AVISO' order by tabla, id" |
      while IFS=$'\t' read -r tabla op detalle; do echo "- \`$tabla\` $op: $detalle"; done
    echo "</details>"
    echo ""
  } >> "$RESUMEN"
fi

{
  echo "<details><summary>Para revisar (no fallan)</summary>"
  echo ""
  consulta "select coalesce(tabla, '-'), detalle from rls_prueba.resultado where estado = 'INFO' order by tabla, id" |
    while IFS=$'\t' read -r tabla detalle; do echo "- \`$tabla\`: $detalle"; done
  echo ""
  echo "Compartido a propósito (config.sql):"
  consulta "select distinct tabla, detalle from rls_prueba.resultado where estado = 'OK' and detalle like '%a propósito%' order by 1" |
    while IFS=$'\t' read -r tabla detalle; do echo "- \`$tabla\`: $detalle"; done
  echo "</details>"
} >> "$RESUMEN"

if [ "$LADO" -eq 0 ]; then
  echo "::error::No se ha podido probar ninguna tabla con dueño: la prueba no ha comprobado nada."
  exit 1
fi
if [ "$FALLOS" -gt 0 ]; then
  echo ""
  echo "::error::$FALLOS fallo(s) de RLS. Si alguno es a propósito, decláralo en .github/scripts/pruebas-rls/config.sql con el motivo."
  exit 1
fi
echo "RLS bien: $OKS comprobaciones en $PROBADAS tablas, ningún fallo."
