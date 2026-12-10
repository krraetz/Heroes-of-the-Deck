import type { ClientMessage, ServerMessage } from "./protocol";

export type ConnectionStatus = "connecting" | "open" | "closed";

/**
 * Die WebSocket-Verbindung zum Server unter /ws. Der Host kommt aus der
 * Adresszeile, damit es auch vom Handy (http://IP-des-Rechners) funktioniert.
 *
 * Bricht die Verbindung ab, wird sie nach kurzer Wartezeit neu aufgebaut.
 * Was danach passieren soll (zurück auf den eigenen Platz), entscheidet
 * main.ts in onOpen.
 *
 * onMessage, onStatus und onOpen sind Funktionen, die main.ts einsetzt –
 * ähnlich wie ein Listener-Interface in Java.
 */
export class Connection {
  onMessage: (message: ServerMessage) => void = () => {};
  onStatus: (status: ConnectionStatus) => void = () => {};
  onOpen: () => void = () => {};

  private socket: WebSocket | null = null;
  private retryDelay = 1000; // Millisekunden bis zum nächsten Versuch

  connect(): void {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(`${protocol}//${location.host}/ws`);
    this.socket = socket;
    this.onStatus("connecting");

    socket.onopen = () => {
      this.retryDelay = 1000;
      this.onStatus("open");
      this.onOpen();
    };

    socket.onmessage = (event) => {
      try {
        this.onMessage(JSON.parse(event.data));
      } catch (error) {
        console.warn("Nachricht vom Server konnte nicht verarbeitet werden:", event.data, error);
      }
    };

    socket.onclose = () => {
      this.socket = null;
      this.onStatus("closed");
      setTimeout(() => this.connect(), this.retryDelay);
      // Jedes Mal etwas länger warten, höchstens 8 Sekunden
      this.retryDelay = Math.min(this.retryDelay * 2, 8000);
    };
  }

  isOpen(): boolean {
    return this.socket !== null && this.socket.readyState === WebSocket.OPEN;
  }

  /** Schickt eine Nachricht. Gibt false zurück, wenn keine Verbindung besteht. */
  send(message: ClientMessage): boolean {
    if (this.socket === null || !this.isOpen()) return false;
    this.socket.send(JSON.stringify(message));
    return true;
  }
}
