# Frontend – Heroes of the Deck

Web-Frontend nach dem UI-Entwurf im Projektportfolio (Abschnitt 2.1.6):
Startseite, Warteraum und Spieltisch mit Punktetabelle. TypeScript mit Vite,
ohne Framework. Die Verbindung zum Server läuft über die WebSocket-API des
Browsers unter `/ws`.

Hinweis: Der Code wurde mit Claude (Anthropic) nach dem UI-Entwurf und dem
Nachrichtenprotokoll aus dem Projektportfolio erstellt.

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
cd frontend
npm install
npm run dev
```

Vite startet auf <http://localhost:5173> und leitet `/ws` an den Spielserver
auf `localhost:8000` weiter. Der Server muss also parallel laufen. Ohne Server
erscheint oben „Keine Verbindung zum Server“, und das Frontend versucht es
laufend erneut.

Vom Handy im selben WLAN: `http://<IP-des-Rechners>:5173` (Vite zeigt die
Adresse beim Start unter „Network“ an).

Fertige Dateien für den Server erzeugen:

```bash
npm run build
```

Das Ergebnis liegt in `frontend/dist/`. Liefert der FastAPI-Server diesen
Ordner aus, läuft alles unter einer Adresse und ohne Vite.

## Aufbau

| Datei | Inhalt |
|---|---|
| `src/main.ts` | Ablauf: Nachrichten empfangen, passende Ansicht zeichnen, Aktionen senden |
| `src/connection.ts` | WebSocket-Verbindung mit automatischem Neuaufbau |
| `src/protocol.ts` | Typen für alle Nachrichten (Portfolio 2.1.4) |
| `src/session.ts` | Raumcode und Token speichern (Wiederverbinden, UC-06) |
| `src/views/start.ts` | Startseite (Abbildung 2) |
| `src/views/lobby.ts` | Warteraum (Abbildung 3) |
| `src/views/table.ts` | Spieltisch (Abbildung 4) |
| `src/views/scoreboard.ts` | Punktetabelle |
| `src/cards.ts` | Karten-IDs wie in `server/game.py` und Kartendarstellung |
| `src/assets/kreaturen/` | Kreaturen der Farben (Startseite) und Porträts für die Karten |
| `src/assets/startseite/` | Hintergrund der Startseite |
| `src/assets/spieltisch/` | Hintergrund (auch Warteraum), Tisch und Kartenrücken der Spielansicht |
| `src/style.css` | Gestaltung, inkl. Smartphone-Ansicht |

Das Frontend entscheidet nichts selbst. Welche Karten spielbar sind, kommt vom
Server (`playable`); abgedunkelt werden nur die übrigen Karten (FA-06).

Ablauf in `main.ts`: Klick → `sendGameAction(...)` → Server prüft → neue
`state`-Nachricht → `handleState()` → `render()` zeichnet die passende Ansicht
neu. Jede Ansicht ist eine Funktion, die aus dem Zustand HTML-Elemente baut
(`renderStart`, `renderLobby`, `renderTable`).

## TypeScript kurz erklärt (für Java-Kenntnisse)

| Schreibweise | Bedeutung | In Java etwa |
|---|---|---|
| `let x = 5;` / `const y = 5;` | Variable / unveränderliche Variable | `int x = 5;` / `final int y = 5;` |
| `function f(name: string): number` | Typ steht **nach** dem Namen | `int f(String name)` |
| `(card) => onPlay(card)` | Arrow-Funktion (kurze anonyme Funktion) | Lambda `card -> onPlay(card)` |
| `type Suit = "feuer" \| "sturm"` | Nur diese Werte erlaubt | `enum Suit { FEUER, STURM }` |
| `Joined \| null` | Wert oder `null` | Referenz, die `null` sein kann |
| `bid?: number` | Feld darf fehlen | – |
| `a ?? b` | `a`, außer es ist `null`/`undefined`, dann `b` | `a != null ? a : b` |
| `` `Runde ${n}` `` | Text mit eingesetztem Wert | `"Runde " + n` |
| `x!` | „ist sicher nicht null“ | – |
| `interface Joined { ... }` | Beschreibt die Felder eines Objekts | Klasse nur mit Feldern |
| `el("div", { class: "x" }, "Text")` | eigener Helfer aus `dom.ts`: erzeugt `<div class="x">Text</div>` | – |

## Was das Frontend vom Server erwartet

Nachrichten wie in der Protokolltabelle im Portfolio:

- Client → Server: `create_room {name}`, `join_room {code, name, token?}`,
  `leave_room {}`, `start_game {}`, `choose_trump {suit}`, `bid {tricks}`,
  `play_card {card}`
- Server → Client: `joined {room_code, seat, token}`, `state {...}`,
  `error {code, message}`

Im Spiel ist `state` genau `Game.view_for(seat)` aus `server/game.py`,
ergänzt um `connected` je Person.

**Noch abzustimmen:** Für den Warteraum gibt es in `game.py` keinen Zustand.
Das Frontend erwartet dafür vorerst:

```json
{ "type": "state", "payload": {
    "phase": "lobby",
    "version": 3,
    "host": 0,
    "players": [
      { "seat": 0, "name": "Philipp", "connected": true },
      { "seat": 1, "name": "Leon", "connected": true }
    ]
} }
```

Außerdem:

- **Wiederverbinden:** Nach einem Abbruch schickt das Frontend `join_room` mit
  dem Token aus `joined`. Der Server antwortet wieder mit `joined` und dem
  aktuellen `state`. Lehnt er ab (`error`), geht das Frontend zur Startseite.
- **`version`:** Das Frontend verwirft einen `state`, dessen `version` kleiner
  ist als die zuletzt erhaltene. Beim Wechsel vom Warteraum ins Spiel darf die
  Nummer neu beginnen.
- **Einladungslink:** `…/?code=K7Q2`. Das Frontend füllt damit das Feld
  „Raumcode“ auf der Startseite aus.
