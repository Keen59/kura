#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"

api_backup=""
restore_api() {
  if [[ -n "$api_backup" && -d "$api_backup" ]]; then
    rm -rf src/app/api
    mv "$api_backup" src/app/api
    api_backup=""
  fi
}
trap restore_api EXIT

if [[ -d src/app/api ]]; then
  api_backup="$(mktemp -d)/api"
  mv src/app/api "$api_backup"
fi

export GITHUB_PAGES=1
export PAGES_BASE_PATH="${PAGES_BASE_PATH:-/kura}"
npx next build
touch out/.nojekyll

if [[ -f out/index.html && ! -f out/404.html ]]; then
  cp out/index.html out/404.html
fi

echo "GitHub Pages paketi out/ içinde. Site adresi: https://bora399.github.io${PAGES_BASE_PATH}/"
