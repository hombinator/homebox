# Eigener Fork von Homebox

Hard Fork von [sysadminsmedia/homebox](https://github.com/sysadminsmedia/homebox),
abgezweigt bei `v0.27.1`, seither auf dem Stand `9554e65f`. Lizenz bleibt AGPL-3.0. Betrieb: Repo `homelab`,
`stacks/homebox` und `stacks/homebox-test`.

## Branches

| Branch | Zweck |
|---|---|
| `mario` | Hauptbranch, hier wird entwickelt |
| `main` | unveränderter Stand des Originals, nie direkt ändern |

Es gibt keinen regelmässigen Abgleich. Einzelne Fixes, vor allem für die Sicherheit,
per `git fetch upstream` und `git cherry-pick -x <commit>` übernehmen.

## Ablauf

1. Eine Änderung pro Branch, Pull Request gegen `mario` in diesem Repo.
2. Nach dem Merge baut GitHub `ghcr.io/hombinator/homebox:sha-<commit>`.
3. Diesen Tag in `homelab/stacks/homebox-test` eintragen und mit einer Datenkopie testen.
4. Nach dem OK: `git tag v0.27.1-mario.1 && git push origin v0.27.1-mario.1`.
   Laufen die Tests durch, bekommt dasselbe Image die Versionsnummer.
5. Backup prüfen, Version in `homelab/stacks/homebox` eintragen.

## Entwickeln auf dem Mac

In VS Code den Ordner öffnen, **Cmd+Shift+B**, dann <http://localhost:3000>. Anmeldung:
`demo@example.com` / `demodemo`. Nötig sind OrbStack, Node und pnpm, aber kein Go.

- Oberfläche (`frontend/`): Änderungen erscheinen sofort.
- Backend (`backend/`): startet bei jeder Änderung neu, dauert ein paar Sekunden.
- Daten liegen in `backend/.data`, nur Beispiele. Zurücksetzen mit dem Task
  *Dev-Daten zurücksetzen*, vorher den Dev-Modus beenden.
- Ohne VS Code: `./dev/backend.sh` und `./dev/frontend.sh` in zwei Terminals.

## Regeln

- Datenbankänderungen vorher ankündigen und begründen. Danach führt nur noch das
  Backup zurück zum Original.
- Anmeldung und Zugriffsrechte nur anfassen, wenn nötig, mit eigener Prüfung.
- Die API stabil halten, Homebox Companion hängt daran.
- `/location/<id>`, `/item/<id>` und `/a/<id>` müssen bleiben, sie stehen auf
  gedruckten Etiketten.
- Keine persönlichen Daten und keine Secrets, das Repo ist öffentlich.

## Entscheide

- **2026-12-28:** Hard Fork statt eigener App, weil Homebox das meiste schon kann.
  Workflows des Originals zum Veröffentlichen entfernt, Images nur für amd64.
- **2026-12-28:** Tests nur mit SQLite, Postgres wird nicht betrieben.
- **2026-12-28:** Stand des Originals vom 2026-12-27 (`9554e65f`, noch kein Release)
  komplett übernommen, wegen Etiketten-Vorlagen sowie Farben und Symbolen für Typen.
  Einzeln übernehmen ging nicht sinnvoll, viele spätere Korrekturen hängen daran. Die
  Datenbank bekommt dabei nur neue Tabellen und Spalten.
- **2026-12-28:** Dev-Container des Originals entfernt, er verträgt sich nicht mit dem
  Dev-Modus (kein Docker, falsche Pakete für den Mac).
