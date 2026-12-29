#!/usr/bin/env bash
# Oberflaeche fuer den Dev-Modus, siehe FORK.md.
set -euo pipefail
cd "$(dirname "$0")/../frontend"

# Pakete enthalten Programme fuer genau ein System. Kamen sie aus einem anderen
# (z. B. Linux-Container), neu installieren.
system=$(uname -sm)
if [ -d node_modules ] && [ "$(cat node_modules/.system 2>/dev/null)" != "$system" ]; then
  echo "Pakete passen nicht zu $system, installiere neu ..."
  rm -rf node_modules .nuxt
fi
pnpm install --frozen-lockfile
echo "$system" > node_modules/.system

# Ohne Backend zeigt die Seite nur einen Fehler.
url=${BACKEND_URL:-http://localhost:7745}/api/v1/status
echo "Warte auf das Backend, beim ersten Mal 1 bis 2 Minuten ..."
for _ in $(seq 300); do
  curl -fs -m 2 "$url" >/dev/null && exec pnpm dev "$@"
  sleep 1
done
echo "Backend antwortet nicht, siehe Terminal 'Backend'." >&2
exit 1
