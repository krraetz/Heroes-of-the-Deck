import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect

app = FastAPI()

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