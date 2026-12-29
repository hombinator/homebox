#!/bin/zsh
# Erzeugt nach Änderungen an der API die Swagger-Dateien und die TypeScript-Typen neu.
# Läuft in einer Kopie, damit go.mod und go.sum im Repo unverändert bleiben.
set -euo pipefail
cd "${0:A:h}/.."
repo=$PWD
copy=$(mktemp -d)
trap 'rm -rf "$copy"' EXIT

git ls-files -co --exclude-standard | while IFS= read -r file; do [[ -f $file ]] && print -r -- "$file"; done > "$copy/.files"
rsync -a --files-from="$copy/.files" ./ "$copy/"
cd "$copy"

go_run() { # <Ordner> <Befehl>
  docker run --rm -e CGO_ENABLED=0 -v "$copy":/src -v homebox-dev_go-mod:/go/pkg/mod -v homebox-dev_go-build:/root/.cache/go-build \
    -w "/src/$1" golang:1.27-alpine sh -c "$2"
}

go_run backend/app/api/static 'go install github.com/swaggo/swag/cmd/swag@v1.16.6 >/dev/null 2>&1 &&
  swag init --quiet --dir=../,../../../internal/core/services,../../../internal/data/repo --parseDependency'

docs=backend/app/api/static/docs
npx -y -p swagger2openapi swagger2openapi --outfile $docs/openapi-3.json $docs/swagger.json
npx -y -p swagger2openapi swagger2openapi --yaml --outfile $docs/openapi-3.yaml $docs/swagger.json
cp $docs/swagger.json docs/public/api/swagger-2.0.json
cp $docs/swagger.yaml docs/public/api/swagger-2.0.yaml
cp $docs/openapi-3.json docs/public/api/openapi-3.0.json
cp $docs/openapi-3.yaml docs/public/api/openapi-3.0.yaml

npx -y swagger-typescript-api generate --no-client --modular --path $docs/swagger.json --output frontend/lib/api/types >/dev/null
go_run backend 'go run ./app/tools/typegen/main.go ../frontend/lib/api/types/data-contracts.ts' >/dev/null

for dir in $docs docs/public/api frontend/lib/api/types; do rsync -rc "$dir/" "$repo/$dir/"; done
echo "Fertig, Änderungen mit git diff ansehen"
