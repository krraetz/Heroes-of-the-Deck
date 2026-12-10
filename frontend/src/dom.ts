/**
 * Zwei kleine Helfer zum Erzeugen von HTML-Elementen.
 *
 * el() erzeugt ein Element mit Attributen und Inhalt:
 *
 *   el("button", { class: "btn", onclick: senden }, "Senden")
 *
 * entspricht <button class="btn">Senden</button>, das beim Klick senden() aufruft.
 *
 * Texte werden als reiner Text eingefügt, nicht als HTML. Ein Name wie
 * "<b>Leon</b>" erscheint deshalb wörtlich und kann die Seite nicht verändern.
 */

/** Was als Inhalt erlaubt ist. null, undefined und false werden übersprungen. */
type Content = Node | string | number | null | undefined | false;

/**
 * "Tag" ist ein Typparameter wie bei Java-Generics. Dadurch weiß TypeScript,
 * dass z. B. el("input", …) ein HTMLInputElement zurückgibt.
 */
export function el<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  attributes: Record<string, unknown> | null = null,
  ...content: Content[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);

  for (const [name, value] of Object.entries(attributes ?? {})) {
    if (value === undefined || value === null || value === false) {
      continue; // Attribut weglassen, z. B. disabled: false
    } else if (name === "class") {
      element.className = String(value);
    } else if (name === "style") {
      // CSS-Variablen setzen, z. B. { "--tilt": "4deg" }
      for (const [property, cssValue] of Object.entries(value as Record<string, string>)) {
        element.style.setProperty(property, cssValue);
      }
    } else if (name.startsWith("on")) {
      // onclick → Ereignis "click", oninput → "input" usw.
      element.addEventListener(name.slice(2), value as EventListener);
    } else if (value === true) {
      element.setAttribute(name, ""); // z. B. disabled: true → <button disabled>
    } else {
      element.setAttribute(name, String(value));
    }
  }

  for (const item of content) {
    if (item === null || item === undefined || item === false) continue;
    element.append(typeof item === "number" ? String(item) : item);
  }
  return element;
}

/**
 * Klassennamen zusammensetzen und leere Einträge weglassen:
 *   cls("seat", isMe && "seat-me")  →  "seat seat-me" oder nur "seat"
 */
export function cls(...names: (string | false | null | undefined)[]): string {
  return names.filter((name) => name).join(" ");
}
