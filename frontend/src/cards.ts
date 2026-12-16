import { cls, el } from "./dom";
import type { PlayedCard, Suit } from "./protocol";

/**
 * Karten-IDs wie in server/game.py:
 *   "<farbe>-<wert>"  z. B. "sturm-12"   (Farben feuer, sturm, wald, sterne; Werte 1–13)
 *   "held-<n>"        Held (entspricht dem Zauberer bei Wizard)
 *   "narr-<n>"        Narr
 */

export const SUIT_NAMES: Record<Suit, string> = {
  feuer: "Feuer",
  sturm: "Sturm",
  wald: "Wald",
  sterne: "Sterne",
};

export function isHero(card: string): boolean {
  return card.startsWith("held-");
}

export function isFool(card: string): boolean {
  return card.startsWith("narr-");
}

/** Farbe einer Farbkarte, null bei Held und Narr. */
export function cardSuit(card: string): Suit | null {
  if (isHero(card) || isFool(card)) return null;
  return card.split("-")[0] as Suit; // "as Suit": wir wissen, dass hier eine Farbe steht
}

/** Was auf der Karte steht: Wert oben links, Name unten, Art für die CSS-Farbe. */
function describeCard(card: string): { rank: string; label: string; kind: string } {
  if (isHero(card)) return { rank: "H", label: "Held", kind: "held" };
  if (isFool(card)) return { rank: "N", label: "Narr", kind: "narr" };
  const [suit, rank] = card.split("-") as [Suit, string];
  return { rank, label: SUIT_NAMES[suit], kind: suit };
}

/**
 * Angespielte Farbe des laufenden Stichs, nur für den Hinweistext
 * („Sturm muss bedient werden“). Welche Karten erlaubt sind, entscheidet
 * der Server über das Feld "playable".
 * Regel wie in game.py: Narren zählen nicht, ein Held hebt den Farbzwang auf.
 */
export function leadSuit(trick: PlayedCard[]): Suit | null {
  for (const played of trick) {
    if (isFool(played.card)) continue;
    if (isHero(played.card)) return null;
    return cardSuit(played.card);
  }
  return null;
}

interface CardOptions {
  size?: "sm" | "md" | "lg";
  disabled?: boolean; // abgedunkelt (nicht spielbar)
  tilt?: number; // leichte Drehung in Grad
  onClick?: () => void; // nur gesetzt, wenn die Karte gespielt werden kann
}

/** Eine aufgedeckte Karte. Mit onClick wird sie ein Button. */
export function cardEl(card: string, options: CardOptions = {}): HTMLElement {
  const { size = "md", disabled = false, tilt = 0, onClick } = options;
  const { rank, label, kind } = describeCard(card);

  const attributes = {
    class: cls("card", `card-${size}`, `card-${kind}`, disabled && "disabled", onClick && "clickable"),
    style: { "--tilt": `${tilt}deg` },
    "aria-label": `${label} ${rank}`,
  };
  const content = [
    el("span", { class: "card-art", "aria-hidden": "true" }), // Porträt der Kreatur, siehe style.css
    el("span", { class: "card-rank" }, rank),
    el("span", { class: "card-name" }, label),
  ];

  if (onClick) {
    return el("button", { ...attributes, type: "button", onclick: onClick }, ...content);
  }
  return el("div", attributes, ...content);
}

/** Verdeckte Karte (Rückseite) für die Handkarten der anderen. */
export function cardBack(): HTMLElement {
  return el("div", { class: "card-back", "aria-hidden": "true" });
}
