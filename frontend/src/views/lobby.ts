import { cls, el } from "../dom";
import type { LobbyState } from "../protocol";
import { avatar } from "../ui";

/**
 * Warteraum (Abbildung 3): links Raumcode und Einladungslink, rechts die
 * Plätze am Tisch. Nur der Host kann starten, und erst ab 3 Personen.
 */

const MAX_PLAYERS = 6;
const MIN_PLAYERS = 3;
const DECK_SIZE = 60; // Rundenzahl = 60 Karten / Personenzahl (wie in game.py)

interface LobbyOptions {
  code: string;
  mySeat: number;
  lobby: LobbyState | null; // null, solange der erste Zustand noch fehlt
  inviteLink: string;
  onCopy: (text: string, what: string) => void;
  onLeave: () => void;
  onStart: () => void;
}

/** Symbol „Kopieren“ (zwei überlappende Rechtecke). Fester Text, daher innerHTML unbedenklich. */
function copyIcon(): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>';
  return svg;
}

function invitePanel(options: LobbyOptions): HTMLElement {
  return el(
    "section",
    { class: "panel panel-gold" },
    el("h2", { class: "panel-title" }, "Mitspielende einladen"),
    el("p", { class: "field-label" }, "Raumcode"),
    el(
      "div",
      { class: "code-box" },
      el("span", { class: "code-value" }, options.code),
      el(
        "button",
        {
          class: "icon-btn",
          type: "button",
          title: "Raumcode kopieren",
          "aria-label": "Raumcode kopieren",
          onclick: () => options.onCopy(options.code, "Raumcode"),
        },
        copyIcon(),
      ),
    ),
    el("label", { class: "field-label", for: "invite-link" }, "Einladungslink"),
    el(
      "div",
      { class: "row" },
      el("input", { id: "invite-link", class: "input", readonly: true, value: options.inviteLink }),
      el("button", { class: "btn btn-outline", type: "button", onclick: () => options.onCopy(options.inviteLink, "Link") }, "Link kopieren"),
    ),
    el("p", { class: "hint" }, "Wer den Code oder Link hat, kommt über die Startseite in diesen Raum."),
  );
}

function seatGrid(lobby: LobbyState, mySeat: number): HTMLElement {
  const grid = el("div", { class: "seat-grid" });
  const players = [...lobby.players].sort((a, b) => a.seat - b.seat);

  for (const player of players) {
    const isMe = player.seat === mySeat;
    const isHost = player.seat === lobby.host;
    const connected = player.connected !== false; // fehlt das Feld, gilt die Person als verbunden

    let status = "bereit";
    if (isHost) status = "Host";
    else if (!connected) status = "getrennt";

    grid.append(
      el(
        "div",
        { class: cls("seat", isMe && "seat-me", !connected && "offline") },
        avatar(player.name, player.seat),
        el(
          "div",
          { class: "seat-text" },
          el("div", { class: "seat-name" }, isMe ? `${player.name} (du)` : player.name),
          el("div", { class: cls("seat-sub", isHost && "host") }, status),
        ),
      ),
    );
  }

  for (let i = players.length; i < MAX_PLAYERS; i++) {
    grid.append(el("div", { class: "seat seat-free" }, el("div", { class: "avatar empty", "aria-hidden": "true" }), el("div", { class: "seat-name" }, "Freier Platz")));
  }
  return grid;
}

function roundsInfo(count: number): string {
  if (count >= MIN_PLAYERS) {
    return `Bei ${count} Personen werden ${Math.floor(DECK_SIZE / count)} Runden gespielt. Das Spiel kann ab ${MIN_PLAYERS} Personen starten.`;
  }
  const missing = MIN_PLAYERS - count;
  return `Es fehlen noch ${missing} ${missing === 1 ? "Person" : "Personen"}. Das Spiel kann ab ${MIN_PLAYERS} Personen starten.`;
}

function tablePanel(options: LobbyOptions): HTMLElement {
  const lobby = options.lobby;
  const count = lobby === null ? 0 : lobby.players.length;
  const iAmHost = lobby !== null && lobby.host === options.mySeat;

  // Nur der Host bekommt den Start-Knopf, die anderen einen Hinweis
  const startArea = iAmHost
    ? el("button", { class: "btn btn-primary grow", type: "button", disabled: count < MIN_PLAYERS, onclick: options.onStart }, "Spiel starten")
    : el("div", { class: "waiting grow" }, "Warten auf Start …");

  return el(
    "section",
    { class: "panel panel-gold" },
    el(
      "div",
      { class: "panel-head" },
      el("h2", { class: "panel-title" }, "Am Tisch"),
      el("span", { class: "muted" }, `${count} von ${MAX_PLAYERS} Plätzen belegt`),
    ),
    lobby === null ? el("p", { class: "muted" }, "Verbinde mit dem Raum …") : seatGrid(lobby, options.mySeat),
    el("p", { class: "info" }, roundsInfo(count)),
    el("div", { class: "row" }, el("button", { class: "btn btn-ghost", type: "button", onclick: options.onLeave }, "Raum verlassen"), startArea),
    iAmHost ? null : el("p", { class: "hint center" }, "Nur der Host kann das Spiel starten."),
  );
}

export function renderLobby(options: LobbyOptions): HTMLElement {
  return el(
    "div",
    { class: "page page-lobby" },
    el(
      "header",
      { class: "lobby-header" },
      el("h1", { class: "game-title small" }, "Heroes of the Deck"),
      el("p", { class: "page-subtitle" }, "Warteraum"),
    ),
    el("div", { class: "lobby-layout" }, invitePanel(options), tablePanel(options)),
  );
}
