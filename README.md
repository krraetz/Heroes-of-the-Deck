# Heroes of the Deck

Online-Kartenspiel für 3 bis 6 Personen im Browser, angelehnt an Wizard.
Projekt im Kompetenztraining Communications Engineering (JKU, WS 2026/27), Gruppe 6.

Schwerpunkt ist das verteilte System: Ein autoritativer Server hält den Spielzustand,
die Clients senden nur Aktionen und erhalten einen gefilterten Zustand per WebSocket.

## Struktur

- `server/` – Spielserver (Python, FastAPI) mit der Spiellogik in `game.py`
- `tests/` – Unit-Tests (pytest)
- `frontend/` – Web-Frontend (TypeScript, Vite), siehe `frontend/README.md`

## Tests ausführen

    pip install pytest
    pytest tests

## Zusammenarbeit

Jede Person arbeitet auf einem eigenen Branch und merged per Pull Request nach `main`.
