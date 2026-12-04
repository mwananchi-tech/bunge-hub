#!/usr/bin/env bash
# Run the README's local setup commands (steps 1 and 2: start PostgreSQL,
# populate the database) exactly as written, then check the database has data.
#
# The commands are read from README.md rather than copied here, so the check
# fails as soon as the README drifts from what actually works. Where the README
# gives macOS and Linux variants, the Linux one runs (`date -v` is skipped).
#
#   scripts/check-readme-setup.sh --print   # show the commands, run nothing
#   scripts/check-readme-setup.sh           # run them (needs docker, cargo, network)
set -euo pipefail

cd "$(dirname "$0")/.."

# Lines inside ```bash fences from "### 1." up to "### 3.", with `\` line
# continuations joined, comments and blank lines dropped.
extract() {
  awk '
    /^### 1\./ { in_steps = 1 }
    /^### 3\./ { in_steps = 0 }
    in_steps && /^```bash/ { in_block = 1; next }
    in_block && /^```/ { in_block = 0; next }
    in_block { print }
  ' README.md |
    sed -e ':a' -e '/\\$/N; s/\\\n[[:space:]]*/ /; ta' |
    grep -v -e '^[[:space:]]*#' -e '^[[:space:]]*$' |
    grep -v -e 'date -v'
}

commands=$(extract)

require() {
  if ! grep -q -- "$1" <<<"$commands"; then
    echo "README setup steps no longer contain a '$1' command; update README.md or this script." >&2
    exit 1
  fi
}
require 'docker compose up'
require 'cargo install'
require 'msingi-pipeline ingest'

if [[ "${1:-}" == "--print" ]]; then
  echo "$commands"
  exit 0
fi

# Run in this shell so `export DATABASE_URL=...` carries into later commands.
while IFS= read -r cmd; do
  echo "::group::$cmd"
  eval "$cmd"
  echo "::endgroup::"
done <<<"$commands"

count() {
  docker compose exec -T postgres psql "${DATABASE_URL:?README step 1 should export DATABASE_URL}" \
    -Atc "SELECT count(*) FROM $1"
}

sittings=$(count sittings)
members=$(count members)
echo "sittings=$sittings members=$members"
if (( sittings == 0 || members == 0 )); then
  echo "The README setup ran but left no sittings or members in the database." >&2
  exit 1
fi
