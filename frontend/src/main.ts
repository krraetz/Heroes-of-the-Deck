/**
 * Web-Frontend für „Heroes of the Deck“ – Einstiegspunkt.
 *
 * KI-generiert: Dieses Frontend wurde mit Claude (Anthropic) nach dem
 * UI-Entwurf und dem Nachrichtenprotokoll aus dem Projektportfolio erstellt
 * (siehe Projektportfolio, Hinweis zur Verwendung von KI).
 *
 * Ablauf:
 * 1. Das Frontend verbindet sich per WebSocket mit dem Server.
 * 2. Klicks werden als Aktionen an den Server geschickt (z. B. "bid").
 * 3. Der Server prüft die Aktion und schickt jeder Person einen neuen Zustand.
 * 4. Bei jedem neuen Zustand wird die passende Ansicht neu gezeichnet.
 * Das Frontend entscheidet selbst nichts über das Spiel; das macht der Server.
 */

import "./style.css";
import { Connection, type ConnectionStatus } from "./connection";
import { isGameState, type ClientMessage, type GameState, type Joined, type LobbyState, type ServerMessage, type State } from "./protocol";
import { clearSession, loadName, loadStoredSession, loadTabSession, saveName, saveSession, type Session } from "./session";
import { copyText, toast } from "./ui";
import { renderLobby } from "./views/lobby";
import { updateScoreboard } from "./views/scoreboard";
import { renderStart } from "./views/start";
import { renderTable } from "./views/table";

// "!" sagt TypeScript: Das Element gibt es sicher (es steht in index.html).
const root = document.getElementById("app")!;
const banner = document.getElementById("connection-banner")!;
const connection = new Connection();

// --- Zustand des Frontends ---------------------------------------------------

let joined: Joined | null = null; // nach dem Beitreten: Raumcode, eigener Platz, Token
let state: State | null = null; // letzter Zustand vom Server (Warteraum oder Spiel)
let myName = ""; // eigener Name, wird beim Wiederverbinden mitgeschickt
let rejoining = false; // true, solange wir mit Token auf unseren Platz zurückwollen
let waitingForServer = false; // Aktion gesendet, Antwort fehlt noch (verhindert Doppelklicks)
let currentView: "start" | "lobby" | "table" | null = null;
let codeFromLink = readCodeFromUrl(); // Raumcode aus dem Einladungslink …/?code=K7Q2

// --- Adresszeile ---------------------------------------------------------------

function readCodeFromUrl(): string {
  const code = new URLSearchParams(location.search).get("code");
  return code === null ? "" : code.toUpperCase();
}

/** Raumcode in die Adresszeile schreiben (oder entfernen), ohne die Seite neu zu laden. */
function setCodeInUrl(code: string | null): void {
  codeFromLink = code ?? "";
  const url = new URL(location.href);
  if (code) {
    url.searchParams.set("code", code);
  } else {
    url.searchParams.delete("code");
  }
  history.replaceState(null, "", url);
}

function inviteLink(code: string): string {
  return `${location.origin}${location.pathname}?code=${encodeURIComponent(code)}`;
}

// --- Senden --------------------------------------------------------------------

/** Nachricht senden; ohne Verbindung erscheint ein Hinweis. */
function sendToServer(message: ClientMessage): boolean {
  const sent = connection.send(message);
  if (!sent) {
    toast("Keine Verbindung zum Server – bitte kurz warten.", "error");
  }
  return sent;
}

/** Spielaktion senden. Bis die Antwort da ist, sind die Knöpfe gesperrt. */
function sendGameAction(message: ClientMessage): void {
  if (waitingForServer) return;
  if (sendToServer(message)) {
    waitingForServer = true;
    render();
  }
}

// --- Aktionen aus den Ansichten ----------------------------------------------

function createRoom(name: string): void {
  myName = name;
  saveName(name);
  sendToServer({ type: "create_room", payload: { name } });
}

function joinRoom(code: string, name: string): void {
  myName = name;
  saveName(name);
  sendToServer({ type: "join_room", payload: { code, name } });
}

/** Mit dem Token auf den bisherigen Platz zurückkehren (UC-06). */
function rejoin(session: Session): void {
  rejoining = true;
  myName = session.name;
  connection.send({ type: "join_room", payload: { code: session.code, name: session.name, token: session.token } });
}

/** Knopf „Zurückkehren“ auf der Startseite. */
function rejoinLastRoom(): void {
  const session = loadStoredSession();
  if (session === null) return;
  if (!connection.isOpen()) {
    toast("Keine Verbindung zum Server – bitte kurz warten.", "error");
    return;
  }
  rejoin(session);
}

function leaveRoom(): void {
  if (connection.isOpen()) {
    connection.send({ type: "leave_room", payload: {} });
  }
  clearSession();
  joined = null;
  state = null;
  waitingForServer = false;
  setCodeInUrl(null);
  render();
}

async function copy(text: string, what: string): Promise<void> {
  const copied = await copyText(text);
  if (copied) {
    toast(`${what} kopiert`);
  } else {
    toast(`${what} konnte nicht kopiert werden`, "error");
  }
}

// --- Darstellung ---------------------------------------------------------------

/** Passende Ansicht zum aktuellen Zustand anzeigen. */
function render(): void {
  if (joined === null) {
    showStart();
  } else if (isGameState(state)) {
    showTable(joined, state);
  } else {
    showLobby(joined, state);
  }
  updateScoreboard(isGameState(state) ? state : null);
}

function showStart(): void {
  // Die Startseite hat Eingabefelder. Sie wird nur beim ersten Anzeigen
  // aufgebaut, sonst wäre Getipptes nach jeder Servernachricht wieder weg.
  if (currentView === "start") return;
  currentView = "start";

  const lastSession = loadStoredSession();
  root.replaceChildren(
    renderStart({
      initialName: myName || loadName(), // eigener Name dieses Tabs, sonst der zuletzt verwendete
      initialCode: codeFromLink,
      lastRoom: lastSession === null ? null : { code: lastSession.code, name: lastSession.name },
      onCreate: createRoom,
      onJoin: joinRoom,
      onRejoin: rejoinLastRoom,
    }),
  );
}

function showLobby(myRoom: Joined, lobby: LobbyState | null): void {
  currentView = "lobby";
  root.replaceChildren(
    renderLobby({
      code: myRoom.room_code,
      mySeat: myRoom.seat,
      lobby,
      inviteLink: inviteLink(myRoom.room_code),
      onCopy: copy,
      onLeave: leaveRoom,
      onStart: () => sendGameAction({ type: "start_game", payload: {} }),
    }),
  );
}

function showTable(myRoom: Joined, game: GameState): void {
  currentView = "table";
  root.replaceChildren(
    renderTable({
      game,
      roomCode: myRoom.room_code,
      waitingForServer,
      onChooseTrump: (suit) => sendGameAction({ type: "choose_trump", payload: { suit } }),
      onBid: (tricks) => sendGameAction({ type: "bid", payload: { tricks } }),
      onPlay: (card) => sendGameAction({ type: "play_card", payload: { card } }),
      onLeave: leaveRoom,
    }),
  );
}

function showConnectionStatus(status: ConnectionStatus): void {
  if (status === "open") {
    banner.hidden = true;
  } else if (status === "connecting") {
    banner.hidden = false;
    banner.textContent = "Verbinde mit dem Server …";
  } else {
    banner.hidden = false;
    banner.textContent = "Keine Verbindung zum Server – neuer Versuch läuft …";
  }
}

/** Kurze Meldung, sobald eine Runde gewertet wurde. */
function announceRoundResult(previous: State | null, next: State): void {
  if (!isGameState(previous) || !isGameState(next)) return;
  if (next.history.length <= previous.history.length) return; // keine neue Runde

  const result = next.history[next.history.length - 1];
  const points = result.points[next.seat];
  const correct = result.bids[next.seat] === result.tricks[next.seat];
  const sign = points > 0 ? "+" : "";
  toast(`Runde ${result.round}: ${correct ? "Ansage erfüllt" : "Ansage verfehlt"}, ${sign}${points} Punkte`);
}

// --- Nachrichten vom Server ----------------------------------------------------

function handleMessage(message: ServerMessage): void {
  if (message.type === "joined") {
    handleJoined(message.payload);
  } else if (message.type === "state") {
    handleState(message.payload);
  } else if (message.type === "error") {
    handleError(message.payload.message);
  }
}

function handleJoined(info: Joined): void {
  joined = info;
  rejoining = false;
  saveSession({ code: info.room_code, token: info.token, name: myName });
  setCodeInUrl(info.room_code);
  render();
}

function handleState(next: State): void {
  if (joined === null) return; // gehört zu keinem Raum, in dem wir sind
  if (isOutdated(next)) return;
  announceRoundResult(state, next);
  state = next;
  waitingForServer = false;
  render();
}

/**
 * Veraltete Zustände verwerfen (Portfolio 2.1.1, Feld "version").
 * Verglichen wird nur innerhalb des Warteraums bzw. innerhalb des Spiels,
 * weil die Nummer beim Spielstart neu beginnen darf.
 */
function isOutdated(next: State): boolean {
  if (state === null) return false;
  if (isGameState(state) !== isGameState(next)) return false;
  return next.version < state.version;
}

function handleError(text: string): void {
  waitingForServer = false;
  if (rejoining) {
    // Raum gibt es nicht mehr oder Token ungültig: zurück zur Startseite
    rejoining = false;
    clearSession();
    joined = null;
    state = null;
    currentView = null; // Startseite neu aufbauen (ohne „Zurückkehren“)
    setCodeInUrl(null);
    toast(`Zurückkehren nicht möglich: ${text}`, "error");
  } else {
    toast(text, "error");
  }
  render();
}

/** Wird bei jeder (Neu-)Verbindung aufgerufen. */
function handleConnected(): void {
  if (joined !== null) {
    // Verbindung war kurz weg: mit dem Token dieses Tabs zurück auf den Platz
    rejoin({ code: joined.room_code, token: joined.token, name: myName });
    return;
  }
  // Seite wurde neu geladen: Platz dieses Tabs wieder einnehmen.
  // Kommt man über einen Link zu einem anderen Raum, wird nichts wiederhergestellt.
  const session = loadTabSession();
  if (session !== null && (codeFromLink === "" || codeFromLink === session.code)) {
    rejoin(session);
  }
}

// --- Start ---------------------------------------------------------------------

connection.onStatus = showConnectionStatus;
connection.onOpen = handleConnected;
connection.onMessage = handleMessage;

render();
connection.connect();
