import secrets

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()
rooms = {}

async def create_room(websocket, payload):
    name = payload.get("name", "")
    name = name.strip()
    if len(name) < 3 or len(name) > 16:
        await websocket.send_json({"type": "error", "payload": {
            "code" : "invalid_name",
            "message" : "Name muss zwischen 3 und 16 Zeichen lang sein"
        }})
        return
    code = "".join(secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") for _ in range(4))
    token = secrets.token_urlsafe(16)

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Neue Verbindung")
    try:
        while True:
            data = await websocket.receive_json()
            print(f"Empfangene Daten: {data}")
            await websocket.send_json({"type": "echo", "payload": data })
    except WebSocketDisconnect:
        print("Verbindung getrennt")

if __name__ == "__main__":
    uvicorn.run(app, port=8000)