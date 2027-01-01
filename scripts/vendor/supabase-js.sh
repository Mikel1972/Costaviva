#!/bin/bash
# scripts/vendor/supabase-js.sh — rehace assets/vendor/supabase-js-<versión>/
# (2027-01-01): @supabase/supabase-js en UN fichero ESM alojado aquí, en vez de
# esm.sh (un host de fuera y ~15 módulos en cascada antes de comprobar la
# sesión). Otra versión = otra carpeta; cambiar después todas las importaciones
# y VERSION/INTEGRIDAD de test/supabase-propio.test.js.
# Uso: bash scripts/vendor/supabase-js.sh 2.121.0
set -euo pipefail
V=${1:?versión}
RAIZ=$(cd "$(dirname "$0")/../.." && pwd)
D="$RAIZ/assets/vendor/supabase-js-$V"
T=$(mktemp -d)
cd "$T"
npm init -y >/dev/null
npm i --no-audit --no-fund --no-package-lock "@supabase/supabase-js@$V" esbuild@0.24.2 >/dev/null
echo 'export * from "@supabase/supabase-js";' > entrada.mjs
mkdir -p "$D"
npx esbuild entrada.mjs --bundle --format=esm --platform=browser --target=es2020 --minify --legal-comments=eof --outfile="$D/supabase.esm.js"
{
  echo "supabase.esm.js: @supabase/supabase-js $V y sus dependencias, empaquetadas con esbuild 0.24.2"
  echo "(scripts/vendor/supabase-js.sh). Licencias de cada paquete:"
  for p in node_modules/@supabase/* node_modules/tslib node_modules/iceberg-js; do
    f=$(ls "$p" | grep -i '^licen' | head -1)
    echo; echo "=============== $(node -p "require('./$p/package.json').name + '@' + require('./$p/package.json').version") ($(node -p "require('./$p/package.json').license"))"
    cat "$p/$f"
  done
} > "$D/LICENSE"
echo "sha384-$(openssl dgst -sha384 -binary "$D/supabase.esm.js" | base64 -w0)"
rm -rf "$T"
