/**
 * Nachrichtenprotokoll zwischen Browser und Server (Projektportfolio 2.1.4).
 * Jede Nachricht ist ein JSON-Objekt mit "type" und "payload".
 *
 * Der Spielzustand entspricht Game.view_for() aus server/game.py.
 * Der Zustand im Warteraum (LobbyState) ist dort noch nicht festgelegt;
 * das hier angenommene Format steht in frontend/README.md.
 *
 * Zur Schreibweise:
 *   type A = B | C      A ist entweder B oder C.
 *   name?: string       Feld darf fehlen.
 *   number | null       Zahl oder null (z. B. noch keine Ansage).
 */

export type Suit = "feuer" | "sturm" | "wald" | "sterne";
export const SUITS: Suit[] = ["feuer", "sturm", "wald", "sterne"];

// --- Client → Server -------------------------------------------------------

/**
 * Alle Nachrichten, die der Browser senden darf. TypeScript meldet beim
 * Entwickeln einen Fehler, wenn z. B. bei "bid" das Feld "tricks" fehlt.
 */
export type ClientMessage =
  | { type: "create_room"; payload: { name: string } }
  | { type: "join_room"; payload: { code: string; name: string; token?: string } }
  | { type: "leave_room"; payload: {} }
  | { type: "start_game"; payload: {} }
  | { type: "choose_trump"; payload: { suit: Suit } }
  | { type: "bid"; payload: { tricks: number } }
  | { type: "play_card"; payload: { card: string } };

// --- Server → Client -------------------------------------------------------

export type ServerMessage =
  | { type: "joined"; payload: Joined }
  | { type: "state"; payload: State }
  | { type: "error"; payload: { code: string; message: string } };

/** Antwort auf create_room bzw. join_room. */
export interface Joined {
  room_code: string;
  seat: number; // eigener Platz
  token: string; // zum Wiederverbinden
}

/** Zustand im Warteraum (Annahme, siehe README). */
export interface LobbyState {
  phase: "lobby";
  version: number;
  host: number; // Platz der Person, die den Raum erstellt hat
  players: { seat: number; name: string; connected?: boolean }[];
}

/** Gefilterter Spielzustand für eine Person (Game.view_for). */
export interface GameState {
  version: number;
  phase: "trump_choice" | "bidding" | "playing" | "finished";
  round: number;
  total_rounds: number;
  dealer: number;
  trump: Suit | null;
  trump_card: string | null;
  turn: number | null; // wer am Zug ist
  seat: number; // eigener Platz
  hand: string[]; // nur die eigenen Karten
  playable: string[]; // davon gerade spielbar (prüft der Server)
  players: GamePlayer[];
  trick: PlayedCard[]; // laufender Stich
  last_trick: { round: number; cards: PlayedCard[]; winner: number } | null;
  history: RoundResult[];
  totals: number[];
  winners?: number[]; // nur bei Spielende
}

export interface GamePlayer {
  seat: number;
  name: string;
  connected?: boolean; // ergänzt die Raumverwaltung
  bid: number | null;
  tricks: number;
  cards: number; // Anzahl Handkarten (die Karten selbst bleiben am Server)
}

export interface PlayedCard {
  seat: number;
  card: string;
}

export interface RoundResult {
  round: number;
  bids: number[];
  tricks: number[];
  points: number[];
}

export type State = LobbyState | GameState;

/**
 * true, wenn ein Spiel läuft (also kein Warteraum).
 * "state is GameState" sagt TypeScript: Gibt die Funktion true zurück, darf
 * state danach als GameState verwendet werden.
 */
export function isGameState(state: State | null): state is GameState {
  return state !== null && state.phase !== "lobby";
}
