import { el } from "../dom";
import type { GameState } from "../protocol";

/**
 * Punktetabelle (UC-05, FA-04): Punkte je Runde und Person, darunter klein
 * Ansage / Stiche. Wird als Fenster (<dialog>) über dem Spieltisch geöffnet
 * und beim Spielende direkt angezeigt.
 */

function withSign(points: number): string {
  return points > 0 ? `+${points}` : String(points);
}

export function scoreTable(game: GameState): HTMLElement {
  const players = [...game.players].sort((a, b) => a.seat - b.seat);
  const myColumn = (seat: number) => (seat === game.seat ? "me" : ""); // eigene Spalte hervorheben

  const header = el(
    "tr",
    null,
    el("th", { scope: "col" }, "Runde"),
    ...players.map((p) => el("th", { scope: "col", class: myColumn(p.seat) }, p.name)),
  );

  const rows = game.history.map((result) =>
    el(
      "tr",
      null,
      el("th", { scope: "row" }, String(result.round)),
      ...players.map((p) => {
        const points = result.points[p.seat];
        return el(
          "td",
          { class: myColumn(p.seat) },
          el("span", { class: points >= 0 ? "pts plus" : "pts minus" }, withSign(points)),
          el("span", { class: "pts-detail" }, `${result.bids[p.seat]} / ${result.tricks[p.seat]}`),
        );
      }),
    ),
  );

  if (rows.length === 0) {
    rows.push(el("tr", null, el("td", { colspan: players.length + 1, class: "muted" }, "Noch keine Runde abgeschlossen.")));
  }

  const totals = el(
    "tr",
    { class: "totals" },
    el("th", { scope: "row" }, "Gesamt"),
    ...players.map((p) => el("td", { class: myColumn(p.seat) }, String(game.totals[p.seat] ?? 0))),
  );

  return el(
    "div",
    { class: "score-wrap" },
    el("table", { class: "score-table" }, el("thead", null, header), el("tbody", null, ...rows), el("tfoot", null, totals)),
    el("p", { class: "hint" }, "Klein darunter: Ansage / Stiche. Richtig angesagt: 20 + 10 je Stich, sonst −10 je Stich Abweichung."),
  );
}

// --- Fenster über dem Spieltisch ---------------------------------------------

function getDialog(): HTMLDialogElement {
  return document.getElementById("scoreboard") as HTMLDialogElement; // steht in index.html
}

function fillDialog(game: GameState): void {
  const dialog = getDialog();
  dialog.replaceChildren(
    el(
      "div",
      { class: "dialog-inner" },
      el(
        "div",
        { class: "panel-head" },
        el("h2", { class: "panel-title" }, "Punktetabelle"),
        el("button", { class: "btn btn-ghost btn-small", type: "button", onclick: () => dialog.close() }, "Schließen"),
      ),
      scoreTable(game),
    ),
  );
}

export function openScoreboard(game: GameState): void {
  fillDialog(game);
  getDialog().showModal();
}

/** Bei jedem neuen Zustand aufrufen, damit eine offene Tabelle aktuell bleibt. */
export function updateScoreboard(game: GameState | null): void {
  const dialog = getDialog();
  if (!dialog.open) return;
  if (game === null) {
    dialog.close();
  } else {
    fillDialog(game);
  }
}
