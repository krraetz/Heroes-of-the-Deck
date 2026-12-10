/**
 * Raumcode, Token und Name im Browser speichern, damit man nach einem
 * Verbindungsabbruch, Neuladen oder geschlossenen Tab auf den eigenen Platz
 * zurückkommt (UC-06).
 *
 * Gespeichert wird an zwei Stellen:
 * - sessionStorage gehört nur zu diesem Tab und überlebt das Neuladen.
 *   Daraus kehrt ein Tab nach dem Neuladen automatisch auf seinen Platz zurück.
 *   (Mit localStorage allein würde beim Testen mit mehreren Fenstern im selben
 *   Browser ein neu geladenes Fenster den Platz eines anderen übernehmen.)
 * - localStorage bleibt auch nach dem Schließen des Tabs erhalten.
 *   Daraus bietet die Startseite den Knopf „Zurückkehren“ an.
 *
 * Beide Speicher können gesperrt sein (z. B. privates Fenster) und werfen
 * dann einen Fehler. Deshalb steht jeder Zugriff in try/catch; ohne Speicher
 * gibt es eben kein Wiederverbinden.
 */

export interface Session {
  code: string;
  token: string;
  name: string;
}

type StorageName = "sessionStorage" | "localStorage";

const SESSION_KEY = "hotd-session";
const NAME_KEY = "hotd-name";

function readSession(storageName: StorageName): Session | null {
  try {
    const text = window[storageName].getItem(SESSION_KEY);
    if (text === null) return null;
    const session = JSON.parse(text);
    if (typeof session.code === "string" && typeof session.token === "string" && typeof session.name === "string") {
      return session;
    }
  } catch {
    // Speicher gesperrt oder Inhalt kaputt
  }
  return null;
}

/** Platz dieses Tabs (für automatisches Zurückkehren nach dem Neuladen). */
export function loadTabSession(): Session | null {
  return readSession("sessionStorage");
}

/** Zuletzt genutzter Platz in diesem Browser (für den Knopf „Zurückkehren“). */
export function loadStoredSession(): Session | null {
  return readSession("localStorage");
}

export function saveSession(session: Session): void {
  const text = JSON.stringify(session);
  for (const storageName of ["sessionStorage", "localStorage"] as const) {
    try {
      window[storageName].setItem(SESSION_KEY, text);
    } catch {
      // Speicher gesperrt
    }
  }
}

export function clearSession(): void {
  for (const storageName of ["sessionStorage", "localStorage"] as const) {
    try {
      window[storageName].removeItem(SESSION_KEY);
    } catch {
      // Speicher gesperrt
    }
  }
}

/** Zuletzt verwendeter Name, nur zum Vorausfüllen der Startseite. */
export function loadName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // Speicher gesperrt
  }
}
