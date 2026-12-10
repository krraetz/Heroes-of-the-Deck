import { el } from "../dom";
import type { Suit } from "../protocol";

/**
 * Startseite (Abbildung 2): Name eingeben, Raum erstellen oder per Code beitreten.
 */

interface StartOptions {
  initialName: string;
  initialCode: string; // aus dem Einladungslink
  lastRoom: { code: string; name: string } | null; // zuletzt genutzter Platz
  onCreate: (name: string) => void;
  onJoin: (code: string, name: string) => void;
  onRejoin: () => void;
}

/** Dekorative Heldenfigur aus Kopf und Körper (Platzhalter wie im Entwurf). */
function hero(suit: Suit, label: string, tall: boolean): HTMLElement {
  return el(
    "figure",
    { class: tall ? `hero hero-${suit} tall` : `hero hero-${suit}`, "aria-hidden": "true" },
    el("div", { class: "hero-head" }),
    el("div", { class: "hero-body" }),
    el("figcaption", { class: "hero-label" }, label),
  );
}

export function renderStart(options: StartOptions): HTMLElement {
  const nameInput = el("input", {
    id: "player-name",
    class: "input input-gold",
    maxlength: 16,
    autocomplete: "nickname",
    placeholder: "Dein Name",
    value: options.initialName,
  });
  const codeInput = el("input", {
    id: "room-code",
    class: "input input-code",
    maxlength: 8,
    autocomplete: "off",
    autocapitalize: "characters",
    spellcheck: "false",
    placeholder: "z. B. K7Q2",
    value: options.initialCode,
  });
  const errorText = el("p", { class: "form-error", role: "alert" });

  /** Name prüfen (3–16 Zeichen wie am Server). Gibt null zurück, wenn er ungültig ist. */
  function readName(): string | null {
    const name = nameInput.value.trim();
    if (name.length < 3 || name.length > 16) {
      errorText.textContent = "Der Name muss 3 bis 16 Zeichen lang sein.";
      nameInput.focus();
      return null;
    }
    errorText.textContent = "";
    return name;
  }

  function create(event: Event): void {
    event.preventDefault(); // Formular nicht abschicken (die Seite würde neu laden)
    const name = readName();
    if (name !== null) options.onCreate(name);
  }

  function join(): void {
    const name = readName();
    if (name === null) return;
    const code = codeInput.value.trim().toUpperCase();
    if (code === "") {
      errorText.textContent = "Bitte einen Raumcode eingeben.";
      codeInput.focus();
      return;
    }
    options.onJoin(code, name);
  }

  codeInput.addEventListener("input", () => {
    codeInput.value = codeInput.value.toUpperCase();
  });
  codeInput.addEventListener("keydown", (event) => {
    // Enter im Raumcode-Feld soll beitreten, nicht „Spielraum erstellen“ auslösen
    if (event.key === "Enter") {
      event.preventDefault();
      join();
    }
  });

  let lastRoomBox: HTMLElement | null = null;
  if (options.lastRoom !== null) {
    lastRoomBox = el(
      "div",
      { class: "resume" },
      el("span", null, `Du warst zuletzt in Raum ${options.lastRoom.code} als ${options.lastRoom.name}.`),
      el("button", { class: "btn btn-outline btn-small", type: "button", onclick: options.onRejoin }, "Zurückkehren"),
    );
  }

  const form = el(
    "form",
    { class: "panel panel-gold start-panel", novalidate: true, onsubmit: create },
    el("h2", { class: "panel-title center" }, "Spielraum"),
    el("p", { class: "panel-sub center" }, "3 bis 6 Spielende · Raumcode oder Link teilen"),
    lastRoomBox,
    el("label", { class: "field-label", for: "player-name" }, "Dein Name am Tisch"),
    nameInput,
    el("button", { class: "btn btn-primary btn-block", type: "submit" }, "Spielraum erstellen"),
    el("div", { class: "divider" }, el("span", null, "oder")),
    el("label", { class: "field-label", for: "room-code" }, "Raumcode"),
    el("div", { class: "row" }, codeInput, el("button", { class: "btn btn-outline", type: "button", onclick: join }, "Beitreten")),
    errorText,
  );

  // Cursor gleich ins Namensfeld setzen, sobald die Seite angezeigt wird
  setTimeout(() => nameInput.focus(), 0);

  return el(
    "div",
    { class: "page page-start" },
    el("h1", { class: "game-title" }, "Heroes of the Deck"),
    el(
      "div",
      { class: "start-layout" },
      el("div", { class: "heroes" }, hero("feuer", "Feuerheldin", true), hero("sturm", "Sturmwächter", false)),
      form,
      el("div", { class: "heroes" }, hero("wald", "Waldläuferin", false), hero("sterne", "Sternenmagier", true)),
    ),
  );
}
