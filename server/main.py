import secrets

import uvicorn
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from game import MAX_PLAYERS, MIN_PLAYERS, Game, GameError

app = FastAPI()
rooms = {}

def check_name(name):
    """Gibt den bereinigten Namen zurück, oder None, wenn er ungültig ist."""
    if not isinstance(name, str):    # z. B. Zahl oder fehlt ganz
        return None
    name = name.strip()
    if len(name) < 3 or len(name) > 16:
        return None
    return name

async def create_room(websocket, payload):
    name = check_name(payload.get("name"))
    if name is None:
        await websocket.send_json({"type": "error", "payload": {
            "code": "invalid_name",
            "message": "Name muss zwischen 3 und 16 Zeichen lang sein"
        }})
        return
    
    code = "".join(secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") for _ in range(4))
    token = secrets.token_urlsafe(16)
    room = {"code": code,
            "host": 0,
            "version": 1,
            "players": [
                {"seat" : 0,
                 "name" : name,
                 "token" : token,
                 "websocket" : websocket}
            ]}
    rooms[code] = room
    print(f"Raum  {code} erstellt von {name}")

    await websocket.send_json({"type": "joined", "payload": {
        "room_code": code,
        "seat": 0,
        "token": token
    }})

    await websocket.send_json({"type": "state", "payload": {
        "phase": "lobby",
        "version": room["version"],
        "host": room["host"],
        "players": [{"seat": 0, "name": name, "connected": True}]
    }})
    return room, 0

async def join_room(websocket, payload):
    code = str(payload.get("code", "")).strip().upper()
    room = rooms.get(code)
    if room is None:
        await websocket.send_json({"type": "error", "payload": {
            "code": "room_not_found",
            "message": "der Raum konnte nicht gefunden werden!"
        }})
        return
    name = check_name(payload.get("name"))
    if name is None:
        await websocket.send_json({"type": "error", "payload": {
            "code": "invalid_name",
            "message": "Name muss zwischen 3 und 16 Zeichen lang sein!"
        }})
        return
    if len(room["players"]) >= MAX_PLAYERS:
        await websocket.send_json({"type": "error", "payload": {
            "code": "room_full",
            "message": "Der Raum ist bereits voll!"
        }})
        return
    seat = len(room["players"])
    token = secrets.token_urlsafe(16)
    room["players"].append({
        "seat" : seat,
        "name" : name,
        "token" : token,
        "websocket" : websocket
    })
    await websocket.send_json({"type": "joined", "payload": {
        "room_code": code,
        "seat": seat,
        "token": token
    }})

    room["version"] += 1

    lobby_players =[] #Liste aller Spieler erstellen
    for p in room["players"]:
        lobby_players.append({
            "seat" : p["seat"],
            "name" : p["name"],
            "connected" : True
        })

    lobby_state = { #Status der Lobby erfassen
        "phase" : "lobby",
        "version" : room["version"],
        "host" : room["host"],
        "players" : lobby_players
    }

    for p in room["players"]: #Status der Lobby an alle Spieler senden
        await p["websocket"].send_json({
            "type": "state",
            "payload" : lobby_state
        })
    return room, seat

async def start_game(websocket, room, seat):
    if room is None:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "not_in_room",
                "message" : "Der Spieler befindet sich in keinem Raum"
            }
        })
        return
    if seat != room["host"]:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "not_host",
                "message" : "Der Spieler ist nicht der Host"
            }
        })
        return
    if len(room["players"]) < MIN_PLAYERS:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "not_enough_players",
                "message" : "Es befinden sich nicht genug Spieler im Raum"
            }
        })
        return
    if "game" in room:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "game_running",
                "message" : "Das Spiel läuft bereits."
            }
        })
        return
    players_list = []
    for p in room["players"]:
        players_list.append(p["name"])
    game = Game(players_list)
    room["game"] = game
    for p in room["players"]:
        await p["websocket"].send_json({
            "type" : "state",
            "payload" : game.view_for(p["seat"])
        })
    
async def game_action(websocket, room, seat, action, payload):
    if room is None:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "not_in_room",
                "message" : "Der Spieler befindet sich in keinem Raum"
            }
        })
        return
    if "game" not in room:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : "no_game",
                "message" : "Spiel wurde noch nicht gestartet"
            }
        })
        return
    try:
        room["game"].apply(seat, action, payload)
    except GameError as e:
        await websocket.send_json({
            "type" : "error",
            "payload" : {
                "code" : e.code,
                "message" : e.message
            }
        })
        return
    for p in room["players"]:
        await p["websocket"].send_json({
            "type" : "state",
            "payload" : room["game"].view_for(p["seat"])
        })

        

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    room = None
    seat = None
    print("Neue Verbindung")
    try:
        while True:
            data = await websocket.receive_json()
            if data["type"] == "create_room":
                result = await create_room(websocket, data["payload"])
                if result is not None:
                    room, seat = result
            elif data["type"] == "join_room":
                result = await join_room(websocket, data["payload"])
                if result is not None:
                    room, seat = result
            elif data["type"] == "start_game":
                await start_game(websocket, room, seat)
            elif data["type"] in ("choose_trump", "bid", "play_card"):
                await game_action(websocket, room, seat, data["type"], data["payload"])
                

    except WebSocketDisconnect:
        print("Verbindung getrennt")

if __name__ == "__main__":
    uvicorn.run(app, port=8000)

