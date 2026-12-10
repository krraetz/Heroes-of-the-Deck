import { defineConfig } from "vite";

// Der Spielserver (FastAPI) läuft lokal auf Port 8000. Vite leitet /ws dorthin
// weiter, damit das Frontend im Entwicklungsmodus dieselbe Adresse nutzt wie
// später, wenn der Server die fertigen Dateien selbst ausliefert.
const proxy = {
  "/ws": { target: "ws://localhost:8000", ws: true },
};

export default defineConfig({
  server: { host: true, proxy }, // host: true = auch vom Handy im WLAN erreichbar
  preview: { host: true, proxy },
});
