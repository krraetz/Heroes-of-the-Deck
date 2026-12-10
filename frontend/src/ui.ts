import { cls, el } from "./dom";

/** Farbe je Platz für den Ring um den Avatar. Platz 0 ist gold wie im Entwurf. */
const SEAT_COLORS = ["#c9a14a", "#3b7fcf", "#c9543f", "#4f9e5c", "#9b6bd6", "#3fb4b0"];

/** Runder Avatar mit dem ersten Buchstaben des Namens. filled = ausgefüllt (eigene Person). */
export function avatar(name: string, seat: number, filled = false): HTMLElement {
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  const color = SEAT_COLORS[seat % SEAT_COLORS.length];
  return el("div", { class: cls("avatar", filled && "filled"), style: { "--seat-color": color } }, initial);
}

/** Kurze Meldung unten am Bildschirm, verschwindet nach gut 3 Sekunden. */
export function toast(message: string, kind: "info" | "error" = "info"): void {
  const container = document.getElementById("toasts");
  if (container === null) return;
  const box = el("div", { class: `toast toast-${kind}`, role: kind === "error" ? "alert" : "status" }, message);
  container.append(box);
  setTimeout(() => box.classList.add("hide"), 3200); // ausblenden
  setTimeout(() => box.remove(), 3700); // entfernen
}

/**
 * Text in die Zwischenablage kopieren. Gibt true zurück, wenn es geklappt hat.
 *
 * Die moderne Clipboard-API gibt es nur über https oder localhost. Vom Handy
 * (http://IP:Port) greift deshalb die ältere Variante über ein unsichtbares
 * Textfeld und document.execCommand("copy").
 */
export async function copyText(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // weiter mit der älteren Variante
    }
  }

  const field = el("textarea", { readonly: true, style: { position: "fixed", opacity: "0" } });
  field.value = text;
  document.body.append(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}
