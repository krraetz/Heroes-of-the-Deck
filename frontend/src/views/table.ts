import { cardBack, cardEl, cardSuit, isFool, isHero, leadSuit, SUIT_NAMES } from "../cards";
import { cls, el } from "../dom";
import { SUITS, type GamePlayer, type GameState, type Suit } from "../protocol";
import { avatar } from "../ui";
import { openScoreboard, scoreTable } from "./scoreboard";

/**
 * Spieltisch (Abbildung 4). Jede Person sieht sich selbst unten, die anderen
 * im Uhrzeigersinn links, oben und rechts. Von den anderen gibt es nur Name,
 * Ansage, Stiche und Kartenanzahl – mehr schickt der Server nicht (FA-03).
 *
 * Aufbau von oben nach unten:
 *   Kopfzeile   Runde, Stich, Raum, Trumpf, Punktetabelle
 *   Tisch       Mitspielende rundherum, in der Mitte der Stich
 *   Hinweis     „Du bist am Zug“ mit Knöpfen für Trumpfwahl oder Ansage
 *   unten       eigene Person und Handkarten
 */

interface TableOptions {
  game: GameState;
  roomCode: string;
  waitingForServer: boolean; // Aktion gesendet, Antwort fehlt noch → Knöpfe sperren
  onChooseTrump: (suit: Suit) => void;
  onBid: (tricks: number) => void;
  onPlay: (card: string) => void;
  onLeave: () => void;
}

/** Leichte Drehung der Karten im Stich, damit sie wie hingelegt aussehen. */
const TRICK_TILT = [-4, 3, -2, 4, -3, 2];

function playerAt(game: GameState, seat: number): GamePlayer {
  return game.players.find((p) => p.seat === seat)!;
}

function nameOf(game: GameState, seat: number | null): string {
  const player = game.players.find((p) => p.seat === seat);
  return player ? player.name : "?";
}

/** Ansage und gemachte Stiche als zwei kleine Felder. */
function stats(player: GamePlayer): HTMLElement {
  const bid = player.bid === null ? "–" : String(player.bid);
  return el(
    "div",
    { class: "stats" },
    el("span", { class: "stat" }, "Ansage ", el("b", null, bid)),
    el("span", { class: "stat" }, "Stiche ", el("b", null, player.tricks)),
  );
}

// --- Kopfzeile -------------------------------------------------------------------

function roundInfo(game: GameState, roomCode: string): string {
  const parts = [`Runde ${game.round} von ${game.total_rounds}`];
  if (game.phase === "playing") {
    // Stiche, die schon gemacht wurden, + 1 = aktueller Stich
    const tricksDone = game.players.reduce((sum, p) => sum + p.tricks, 0);
    parts.push(`Stich ${tricksDone + 1} von ${game.round}`);
  }
  parts.push(`Raum ${roomCode}`);
  return parts.join(" · ");
}

function trumpInfo(game: GameState): HTMLElement {
  const box = el("div", { class: "trump" }, el("span", { class: "muted" }, "Trumpf"));

  if (game.phase === "trump_choice") {
    // Ein Held wurde aufgedeckt, die gebende Person wählt gerade
    box.append(cardEl("held-1", { size: "sm" }), el("span", { class: "trump-name" }, "wird gewählt"));
  } else if (game.trump !== null) {
    // Aufgedeckte Karte zeigen (außer es war ein Held), daneben die Kreatur der Trumpffarbe
    if (game.trump_card !== null && !isHero(game.trump_card)) {
      box.append(cardEl(game.trump_card, { size: "sm" }));
    }
    box.append(el("span", { class: `creature-icon card-${game.trump}`, "aria-hidden": "true" }));
    box.append(el("span", { class: `trump-name text-${game.trump}` }, SUIT_NAMES[game.trump]));
  } else if (game.trump_card !== null && isFool(game.trump_card)) {
    box.append(el("span", { class: "trump-name muted" }, "Kein Trumpf (Narr)"));
  } else {
    // letzte Runde: alle Karten verteilt, keine Trumpfkarte übrig
    box.append(el("span", { class: "trump-name muted" }, "Kein Trumpf"));
  }
  return box;
}

function topBar(options: TableOptions): HTMLElement {
  return el(
    "header",
    { class: "topbar" },
    el("div", { class: "game-title tiny" }, "Heroes of the Deck"),
    el("div", { class: "round-info" }, roundInfo(options.game, options.roomCode)),
    el(
      "div",
      { class: "topbar-right" },
      trumpInfo(options.game),
      el("button", { class: "btn btn-outline", type: "button", onclick: () => openScoreboard(options.game) }, "Punktetabelle"),
    ),
  );
}

// --- Mitspielende ----------------------------------------------------------------

function opponent(game: GameState, player: GamePlayer): HTMLElement {
  const connected = player.connected !== false;
  const onTurn = game.turn === player.seat;

  // Verdeckte Karten, höchstens 10 zeichnen, den Rest als Zahl
  const backs = el("div", { class: "backs" });
  const shown = Math.min(player.cards, 10);
  for (let i = 0; i < shown; i++) backs.append(cardBack());
  if (player.cards > shown) backs.append(el("span", { class: "backs-more" }, `+${player.cards - shown}`));

  return el(
    "div",
    { class: cls("opponent", onTurn && "on-turn", !connected && "offline") },
    el(
      "div",
      { class: "opponent-id" },
      avatar(player.name, player.seat),
      el(
        "div",
        { class: "opponent-text" },
        el("div", { class: "opponent-name" }, player.name, player.seat === game.dealer ? el("span", { class: "tag" }, "Geber") : null),
        stats(player),
        connected ? null : el("div", { class: "offline-note" }, "getrennt"),
      ),
    ),
    backs,
  );
}

/**
 * Verteilt die anderen um den Tisch. Im Uhrzeigersinn ab der eigenen Person
 * sitzt der nächste Platz links, der letzte rechts, alle dazwischen oben.
 */
function seatOthers(game: GameState): { left: GamePlayer; top: GamePlayer[]; right: GamePlayer } {
  const others: GamePlayer[] = [];
  for (let i = 1; i < game.players.length; i++) {
    const seat = (game.seat + i) % game.players.length;
    others.push(playerAt(game, seat));
  }
  return {
    left: others[0],
    top: others.slice(1, others.length - 1),
    right: others[others.length - 1], // mindestens 3 Personen, also nie dieselbe wie links
  };
}

// --- Tischmitte --------------------------------------------------------------------

/**
 * In der Mitte liegt der laufende Stich. Ist er leer, bleibt der zuletzt
 * gewonnene Stich abgedunkelt liegen – auch der letzte Stich der Vorrunde,
 * denn danach teilt der Server sofort die nächste Runde aus.
 */
function felt(game: GameState): HTMLElement {
  const last = game.last_trick;
  const showLastTrick = game.trick.length === 0 && last !== null && game.phase !== "finished";
  const cards = showLastTrick ? last.cards : game.trick;

  const trickRow = el("div", { class: cls("trick", showLastTrick && "trick-last") });
  cards.forEach((played, i) => {
    trickRow.append(
      el(
        "div",
        { class: "trick-slot" },
        cardEl(played.card, { size: "md", tilt: TRICK_TILT[i % TRICK_TILT.length] }),
        el("span", { class: "trick-name" }, nameOf(game, played.seat)),
      ),
    );
  });

  const notes: string[] = [];
  if (showLastTrick) {
    const winner = nameOf(game, last.winner);
    if (last.round === game.round) {
      notes.push(`${winner} hat den Stich gemacht`);
    } else {
      notes.push(`${winner} hat den letzten Stich von Runde ${last.round} gemacht`);
    }
  }
  notes.push(phaseNote(game));

  // Der Tisch leuchtet in der Trumpffarbe (Klasse glow-<farbe>)
  return el(
    "div",
    { class: "felt-area" },
    el(
      "div",
      { class: cls("felt", game.trump !== null && `glow-${game.trump}`) },
      el(
        "div",
        { class: "felt-inner" },
        cards.length > 0 ? trickRow : null,
        ...notes.filter((note) => note !== "").map((note) => el("p", { class: "felt-note" }, note)),
      ),
    ),
  );
}

/** Ein Satz in der Tischmitte, was gerade passiert. */
function phaseNote(game: GameState): string {
  if (game.phase === "trump_choice") {
    const who = game.dealer === game.seat ? "du wählst" : `${nameOf(game, game.dealer)} wählt`;
    return `Ein Held wurde aufgedeckt – ${who} die Trumpffarbe.`;
  }
  if (game.phase === "bidding") {
    const done = game.players.filter((p) => p.bid !== null);
    const sum = done.reduce((total, p) => total + (p.bid ?? 0), 0);
    return `Ansagen: ${done.length} von ${game.players.length} · zusammen ${sum} von ${game.round} Stichen`;
  }
  if (game.phase === "playing" && game.trick.length > 0) {
    const lead = leadSuit(game.trick);
    return lead === null ? "Keine Farbe angespielt – alles darf gespielt werden" : `Angespielt: ${SUIT_NAMES[lead]}`;
  }
  if (game.phase === "playing") {
    return game.turn === game.seat ? "Du spielst aus" : `${nameOf(game, game.turn)} spielt aus`;
  }
  return "";
}

// --- Hinweis „am Zug“ mit Knöpfen ----------------------------------------------------

function waitingBanner(text: string): HTMLElement {
  return el("div", { class: "turn-banner waiting-banner" }, text);
}

function turnArea(options: TableOptions): HTMLElement | null {
  const { game, waitingForServer } = options;
  const myTurn = game.turn === game.seat;
  const current = nameOf(game, game.turn);

  if (game.phase === "trump_choice") {
    if (!myTurn) return waitingBanner(`${current} wählt die Trumpffarbe …`);
    const buttons = SUITS.map((suit) =>
      el(
        "button",
        { class: `btn btn-suit suit-${suit}`, type: "button", disabled: waitingForServer, onclick: () => options.onChooseTrump(suit) },
        el("span", { class: `creature-icon card-${suit}`, "aria-hidden": "true" }),
        SUIT_NAMES[suit],
      ),
    );
    return el("div", { class: "turn-area" }, el("div", { class: "turn-banner" }, "Du gibst – wähle die Trumpffarbe"), el("div", { class: "choice-row" }, ...buttons));
  }

  if (game.phase === "bidding") {
    if (!myTurn) return waitingBanner(`${current} sagt an …`);
    // Knöpfe 0 bis Rundenzahl (so viele Karten hat jede Person)
    const buttons: HTMLElement[] = [];
    for (let tricks = 0; tricks <= game.round; tricks++) {
      buttons.push(
        el("button", { class: "btn btn-bid", type: "button", disabled: waitingForServer, onclick: () => options.onBid(tricks) }, String(tricks)),
      );
    }
    return el("div", { class: "turn-area" }, el("div", { class: "turn-banner" }, "Du bist dran – wie viele Stiche machst du?"), el("div", { class: "choice-row" }, ...buttons));
  }

  if (game.phase === "playing") {
    if (!myTurn) return waitingBanner(`${current} ist am Zug`);
    // Hinweis auf Farbzwang, wenn der Server nicht alle Handkarten freigibt
    const lead = leadSuit(game.trick);
    const mustFollow = lead !== null && game.playable.length < game.hand.length && game.playable.some((card) => cardSuit(card) === lead);
    const text = mustFollow && lead !== null ? `Du bist am Zug – ${SUIT_NAMES[lead]} muss bedient werden` : "Du bist am Zug";
    return el("div", { class: "turn-banner" }, text);
  }

  return null; // Spielende
}

// --- Eigene Person und Handkarten ------------------------------------------------------

function myBadge(game: GameState): HTMLElement {
  const me = playerAt(game, game.seat);
  return el(
    "div",
    { class: cls("me-badge", game.turn === game.seat && "on-turn") },
    avatar(me.name, me.seat),
    el(
      "div",
      null,
      el("div", { class: "opponent-name" }, `${me.name} (du)`, me.seat === game.dealer ? el("span", { class: "tag" }, "Geber") : null),
      stats(me),
    ),
  );
}

function hand(options: TableOptions): HTMLElement {
  const { game, waitingForServer } = options;
  const canPlay = game.phase === "playing" && game.turn === game.seat;
  const count = game.hand.length;

  // Je mehr Karten, desto stärker überlappen sie (Anteil der Kartenbreite, siehe style.css)
  let overlap = 0.08;
  if (count > 14) overlap = -0.67;
  else if (count > 10) overlap = -0.55;
  else if (count > 8) overlap = -0.4;
  else if (count > 6) overlap = -0.24;

  const row = el("div", { class: "hand", style: { "--overlap": String(overlap) } });
  game.hand.forEach((card, index) => {
    // Fächer: Karten links nach links gedreht, rechts nach rechts, Mitte gerade
    const fromCenter = index - (count - 1) / 2;
    const tilt = fromCenter * Math.min(5, 24 / count);
    const playable = game.playable.includes(card);

    row.append(
      cardEl(card, {
        size: "lg",
        tilt,
        // Abgedunkelt wird nur, wenn man am Zug ist (FA-06); sonst wäre alles grau
        disabled: canPlay && !playable,
        onClick: canPlay && playable && !waitingForServer ? () => options.onPlay(card) : undefined,
      }),
    );
  });
  return row;
}

// --- Spielende -----------------------------------------------------------------------

function finishOverlay(options: TableOptions): HTMLElement {
  const { game } = options;
  const winners = game.winners ?? [];
  const winnerNames = winners.map((seat) => nameOf(game, seat));
  const best = Math.max(...game.totals);

  let text = `${winnerNames[0]} gewinnt mit ${best} Punkten`;
  if (winnerNames.length > 1) text = `${winnerNames.join(" und ")} gewinnen mit ${best} Punkten`;

  return el(
    "div",
    { class: "overlay" },
    el(
      "div",
      { class: "panel panel-gold finish-panel" },
      el("h2", { class: "panel-title center" }, winners.includes(game.seat) ? "Du hast gewonnen!" : "Spielende"),
      el("p", { class: "center finish-text" }, text),
      scoreTable(game),
      el("button", { class: "btn btn-primary btn-block", type: "button", onclick: options.onLeave }, "Zurück zur Startseite"),
    ),
  );
}

// --- Ganze Ansicht -------------------------------------------------------------------

export function renderTable(options: TableOptions): HTMLElement {
  const { game } = options;
  const { left, top, right } = seatOthers(game);

  return el(
    "div",
    { class: "page page-table" },
    topBar(options),
    el(
      "div",
      { class: "table-grid" },
      el("div", { class: "zone zone-left" }, opponent(game, left)),
      el("div", { class: "zone zone-top" }, ...top.map((player) => opponent(game, player))),
      el("div", { class: "zone zone-right" }, opponent(game, right)),
      felt(game),
    ),
    turnArea(options),
    el("div", { class: "bottom" }, myBadge(game), hand(options)),
    game.phase === "finished" ? finishOverlay(options) : null,
  );
}
