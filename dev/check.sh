#!/bin/zsh
# Prüft vor einem Commit: Go-Tests, ESLint, Typen und Unit-Tests, alles gleichzeitig.
# Browser-Tests siehe FORK.md.
cd "${0:A:h}/.."
logs=$(mktemp -d)
trap 'rm -rf "$logs"' EXIT

names=()
run() { # <Name> <Befehl>
  names+=($1)
  { $2 > "$logs/$1" 2>&1 && touch "$logs/$1.ok"; } &
}

go_tests() {
  docker run --rm -v "$PWD":/src:ro -v homebox-dev_go-mod:/go/pkg/mod -v homebox-dev_go-build:/root/.cache/go-build \
    -w /src/backend golang:1.27-alpine sh -c 'test -z "$(gofmt -l app internal | tee /dev/stderr)" && go vet ./internal/data/repo ./app/api/... && go test ./internal/... ./app/api/...'
}
lint() {
  local files=(${(f)"$(cd frontend && { git diff --name-only --relative --diff-filter=d HEAD; git ls-files -o --exclude-standard; } | grep -E '\.(vue|ts)$' | grep -v 'lib/api/types' | sort -u)"})
  (( $#files )) || { echo "nichts geändert"; return 0; }
  cd frontend && npx eslint $files
}
types() { cd frontend && npx nuxi typecheck; }
unit() { cd frontend && npx vitest run lib composables --exclude '**/api/**'; }

run go go_tests; run eslint lint; run typen types; run unit unit
wait

failed=0
for name in $names; do
  if [[ -f "$logs/$name.ok" ]]; then echo "ok      $name"; else echo "FEHLER  $name"; tail -40 "$logs/$name"; failed=1; fi
done
exit $failed
