#!/usr/bin/env bash
# Backend fuer den Dev-Modus, siehe FORK.md.
set -euo pipefail
cd "$(dirname "$0")/.."
if ! command -v docker >/dev/null; then
  echo "Docker fehlt. Ist der Ordner im Dev-Container offen? Dann in VS Code:" >&2
  echo "Cmd+Shift+P -> 'Dev Containers: Reopen Folder Locally', danach neu starten." >&2
  exit 1
fi
if ! docker info >/dev/null 2>&1; then
  echo "OrbStack laeuft nicht. Bitte starten und nochmals versuchen." >&2
  exit 1
fi
exec docker compose -f compose.dev.yml up --watch
