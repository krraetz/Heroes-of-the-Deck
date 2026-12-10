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
    room = {"code": code,
            "host": 0,
            "version": 1,
            "player": [
                {"seat" : 0,
                 "name" : name,
                 "token" : token,
                 "websocket" : websocket}
            ]}



@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Neue Verbindung")
    try:
        while True:
            data = await websocket.receive_json()
            if data["type"] == "create_room":
                await create_room(websocket, data["payload"])
    except WebSocketDisconnect:
        print("Verbindung getrennt")

if __name__ == "__main__":
    uvicorn.run(app, port=8000)