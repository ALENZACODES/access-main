#!/usr/bin/env bash
# Builds the App as a static site for Render (or any static host that serves from the site root).
# It runs the same steps as the Pages workflow (deploy/pages.yml), with the site at "/" instead of
# "/access-main/". See docs/deploy/RENDER.md.
#
# Render settings: Build Command `bash scripts/render-build.sh`, Publish Directory `apps/web/dist`,
# environment variable NODE_VERSION=22. Nothing here reads a secret, and nothing is uploaded.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
export VITE_BASE="${VITE_BASE:-/}"
npm_cmd=(npx --yes npm@11.6.2)

"${npm_cmd[@]}" ci
node scripts/sync-lanes.mjs

# The pack is generated, not committed: build it from the access-maps commit that lanes.lock.json pins.
maps_sha="$(node deploy/lock-commit.mjs lanes.lock.json access-maps)"
maps_dir="$root/.cache/access-maps"
if [ ! -d "$maps_dir/.git" ] || [ "$(git -C "$maps_dir" rev-parse HEAD 2>/dev/null)" != "$maps_sha" ]; then
  rm -rf "$maps_dir"
  mkdir -p "$maps_dir"
  git -C "$maps_dir" init --quiet
  git -C "$maps_dir" remote add origin https://github.com/ALENZACODES/access-maps.git
  git -C "$maps_dir" sparse-checkout set data pack tiles packages schema scripts sources src
  git -C "$maps_dir" fetch --quiet --depth 1 origin "$maps_sha"
  git -C "$maps_dir" checkout --quiet FETCH_HEAD
fi
(cd "$maps_dir" && "${npm_cmd[@]}" ci && npm run build:web-pack && npm run verify:web-pack)

npm run build
node scripts/stage-pages.mjs --maps "$maps_dir" --base "$VITE_BASE"
node scripts/stage-pages.mjs --check-only --base "$VITE_BASE"
