#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/../.."
out=build/supabase/functions
mkdir -p "$out"/{scrapbook-ingest,scraplet}
bundle() {
  if [[ -n "${ESBUILD:-}" ]]; then "$ESBUILD" "$@"
  else pnpm dlx esbuild@0.25.11 "$@"
  fi
}
for fn in scrapbook-ingest scraplet; do
  inject=()
  if [[ "$fn" == scrapbook-ingest ]]; then inject=(--inject:./scripts/edge/runtime.mjs); fi
  bundle "scripts/edge/$fn.mjs" --bundle --minify-syntax --platform=node --format=esm --target=es2022 \
    --alias:next/server=./scripts/edge/http.mjs \
    --alias:@/app/lib/db/db=./scripts/edge/database.mjs \
    "${inject[@]}" \
    --define:process.env.NODE_ENV='"production"' \
    --alias:postgres=npm:postgres@3.4.7 '--external:npm:*' \
    --outfile="$out/$fn/index.js"
done
if grep -Eq 'app/lib/db/db.ts|local-test|dotenv' "$out/scrapbook-ingest/index.js"; then
  echo 'Unexpected local database or development code in Edge bundle' >&2
  exit 1
fi
