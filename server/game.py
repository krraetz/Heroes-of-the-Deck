"""
Spiellogik für „Heroes of the Deck“ (Regeln 1:1 nach dem Kartenspiel Wizard).

KI-generiert: Dieses Modul wurde mit Claude (Anthropic) nach den Vorgaben von
Leon Tschilikin erstellt und anschließend von der Gruppe geprüft und getestet
(siehe Projektportfolio, Abschnitt 2.2 – Hinweis zur Verwendung von KI).

Die Spiellogik kennt kein Netzwerk. Der Server ruft nur zwei Methoden auf:

    game.apply(seat, action, payload)   # Aktion prüfen und anwenden
    game.view_for(seat)                 # gefilterte Sicht für eine Person

Ungültige Aktionen lösen einen GameError aus; der Zustand bleibt dann unverändert.

Karten-IDs:
    "<farbe>-<wert>"  z. B. "sturm-12"   Farben: feuer, sturm, wald, sterne; Werte 1–13
    "held-<n>"        n = 1..4           entspricht dem Zauberer bei Wizard
    "narr-<n>"        n = 1..4           entspricht dem Narren bei Wizard
"""

from __future__ import annotations

import random

SUITS = ("feuer", "sturm", "wald", "sterne")
RANKS = range(1, 14)
DECK_SIZE = len(SUITS) * len(RANKS) + 8  # 52 Farbkarten + 4 Helden + 4 Narren = 60
MIN_PLAYERS = 3
MAX_PLAYERS = 6

# Spielphasen (Zustandsautomat)
PHASE_TRUMP_CHOICE = "trump_choice"  # Held als Trumpfkarte aufgedeckt: Geber wählt
PHASE_BIDDING = "bidding"
PHASE_PLAYING = "playing"
PHASE_FINISHED = "finished"


class GameError(Exception):
    """Ungültige Aktion. code ist maschinenlesbar, message für die Anzeige."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


# ---------------------------------------------------------------------------
# Hilfsfunktionen zu Karten
# ---------------------------------------------------------------------------

def build_deck() -> list[str]:
    deck = [f"{suit}-{rank}" for suit in SUITS for rank in RANKS]
    deck += [f"held-{i}" for i in range(1, 5)]
    deck += [f"narr-{i}" for i in range(1, 5)]
    return deck


def is_hero(card: str) -> bool:
    return card.startswith("held-")


def is_fool(card: str) -> bool:
    return card.startswith("narr-")


def card_suit(card: str) -> str | None:
    """Farbe einer Farbkarte, None für Held und Narr."""
    if is_hero(card) or is_fool(card):
        return None
    return card.split("-")[0]


def card_rank(card: str) -> int:
    return int(card.split("-")[1])


def sort_key(card: str) -> tuple[int, int]:
    """Sortierung für die Anzeige der Hand: Farben, dann Helden, dann Narren."""
    if is_hero(card):
        return (len(SUITS), card_rank(card))
    if is_fool(card):
        return (len(SUITS) + 1, card_rank(card))
    return (SUITS.index(card_suit(card)), card_rank(card))


def lead_suit(trick: list[tuple[int, str]]) -> str | None:
    """
    Zu bedienende Farbe eines Stichs.
    - Wird ein Held ausgespielt, gibt es keine Farbe (alles darf gespielt werden).
    - Wird ein Narr ausgespielt, bestimmt die erste Nicht-Narr-Karte die Farbe;
      ist diese ein Held, gibt es wieder keine Farbe.
    """
    for _, card in trick:
        if is_fool(card):
            continue
        if is_hero(card):
            return None
        return card_suit(card)
    return None


def trick_winner(trick: list[tuple[int, str]], trump: str | None) -> int:
    """
    Gewinner eines vollständigen Stichs (Platznummer):
    1. der erste Held,
    2. sonst die höchste Trumpfkarte,
    3. sonst die höchste Karte der angespielten Farbe,
    4. bestehen alle Karten aus Narren, gewinnt der erste Narr.
    """
    for seat, card in trick:
        if is_hero(card):
            return seat

    if all(is_fool(card) for _, card in trick):
        return trick[0][0]

    if trump is not None:
        trumps = [(card_rank(card), seat) for seat, card in trick if card_suit(card) == trump]
        if trumps:
            return max(trumps)[1]

    led = lead_suit(trick)
    followers = [(card_rank(card), seat) for seat, card in trick if card_suit(card) == led]
    return max(followers)[1]


def round_points(bid: int, tricks: int) -> int:
    """Wizard-Wertung: richtig 20 + 10 je Stich, falsch −10 je Stich Abweichung."""
    if bid == tricks:
        return 20 + 10 * tricks
    return -10 * abs(bid - tricks)


# ---------------------------------------------------------------------------
# Spiel
# ---------------------------------------------------------------------------

class Game:
    """
    Ein laufendes Spiel. Wird erst beim Spielstart (start_game) erzeugt;
    Lobby, Beitreten und Verbindungen verwaltet die Raumverwaltung.
    """

    def __init__(self, player_names: list[str], seed: int | None = None,
                 max_rounds: int | None = None):
        n = len(player_names)
        if not MIN_PLAYERS <= n <= MAX_PLAYERS:
            raise GameError("invalid_player_count",
                            f"Es werden {MIN_PLAYERS} bis {MAX_PLAYERS} Personen benötigt.")

        self.players = list(player_names)
        self.n = n
        self._rng = random.Random(seed)

        # 60 Karten / Personenzahl Runden; max_rounds nur als Demo-Option
        self.total_rounds = DECK_SIZE // n
        if max_rounds is not None:
            self.total_rounds = max(1, min(max_rounds, self.total_rounds))

        self.version = 0
        self.round = 0
        # Erster Geber zufällig (beim Original: höchste gezogene Karte), danach reihum
        self.dealer = self._rng.randrange(n)
        self.history: list[dict] = []
        self.last_trick: dict | None = None

        self._start_round(first=True)

    # --- Rundenablauf ------------------------------------------------------

    def _start_round(self, first: bool = False) -> None:
        self.round += 1
        if not first:
            self.dealer = (self.dealer + 1) % self.n

        deck = build_deck()
        self._rng.shuffle(deck)

        r = self.round
        self.hands = [deck[i * r:(i + 1) * r] for i in range(self.n)]
        rest = deck[self.n * r:]

        self.bids: list[int | None] = [None] * self.n
        self.tricks = [0] * self.n
        self.trick: list[tuple[int, str]] = []
        self.leader = (self.dealer + 1) % self.n

        # Trumpf: oberste Karte des Reststapels
        self.trump_card = rest[0] if rest else None
        if self.trump_card is None or is_fool(self.trump_card):
            # letzte Runde (alle Karten verteilt) oder Narr: kein Trumpf
            self.trump = None
        elif is_hero(self.trump_card):
            self.trump = None
            self.phase = PHASE_TRUMP_CHOICE
            self.turn = self.dealer
            return
        else:
            self.trump = card_suit(self.trump_card)

        self.phase = PHASE_BIDDING
        self.turn = self.leader

    def _finish_round(self) -> None:
        points = [round_points(self.bids[s], self.tricks[s]) for s in range(self.n)]
        self.history.append({
            "round": self.round,
            "bids": list(self.bids),
            "tricks": list(self.tricks),
            "points": points,
        })
        if self.round >= self.total_rounds:
            self.phase = PHASE_FINISHED
            self.turn = None
        else:
            self._start_round()

    # --- Öffentliche Schnittstelle ----------------------------------------

    def apply(self, seat: int, action: str, payload: dict | None = None) -> None:
        """Prüft eine Aktion und wendet sie an. Wirft GameError bei Regelverstoß."""
        payload = payload or {}
        if not isinstance(seat, int) or not 0 <= seat < self.n:
            raise GameError("invalid_seat", "Unbekannter Platz.")

        handlers = {
            "choose_trump": self._choose_trump,
            "bid": self._bid,
            "play_card": self._play_card,
        }
        handler = handlers.get(action)
        if handler is None:
            raise GameError("unknown_action", f"Unbekannte Aktion: {action}")

        handler(seat, payload)
        self.version += 1

    def _require(self, phase: str, seat: int) -> None:
        if self.phase != phase:
            raise GameError("wrong_phase", "Diese Aktion ist gerade nicht erlaubt.")
        if seat != self.turn:
            raise GameError("not_your_turn", "Du bist nicht am Zug.")

    def _choose_trump(self, seat: int, payload: dict) -> None:
        self._require(PHASE_TRUMP_CHOICE, seat)
        suit = payload.get("suit")
        if suit not in SUITS:
            raise GameError("invalid_suit", "Bitte eine der vier Farben wählen.")
        self.trump = suit
        self.phase = PHASE_BIDDING
        self.turn = self.leader

    def _bid(self, seat: int, payload: dict) -> None:
        self._require(PHASE_BIDDING, seat)
        tricks = payload.get("tricks")
        if isinstance(tricks, bool) or not isinstance(tricks, int) or not 0 <= tricks <= self.round:
            raise GameError("invalid_bid", f"Ansage muss zwischen 0 und {self.round} liegen.")
        self.bids[seat] = tricks
        if all(b is not None for b in self.bids):
            self.phase = PHASE_PLAYING
            self.turn = self.leader
        else:
            self.turn = (seat + 1) % self.n

    def _play_card(self, seat: int, payload: dict) -> None:
        self._require(PHASE_PLAYING, seat)
        card = payload.get("card")
        if card not in self.hands[seat]:
            raise GameError("card_not_in_hand", "Diese Karte hast du nicht auf der Hand.")
        if card not in self.playable_cards(seat):
            raise GameError("must_follow_suit", "Du musst die angespielte Farbe bedienen.")

        self.hands[seat].remove(card)
        self.trick.append((seat, card))

        if len(self.trick) < self.n:
            self.turn = (seat + 1) % self.n
            return

        # Stich vollständig
        winner = trick_winner(self.trick, self.trump)
        self.tricks[winner] += 1
        self.last_trick = {
            "round": self.round,
            "cards": [{"seat": s, "card": c} for s, c in self.trick],
            "winner": winner,
        }
        self.trick = []

        if not self.hands[winner]:
            self._finish_round()
        else:
            self.turn = winner

    def playable_cards(self, seat: int) -> list[str]:
        """Karten, die diese Person jetzt spielen darf (leer, wenn nicht am Zug)."""
        if self.phase != PHASE_PLAYING or seat != self.turn:
            return []
        hand = self.hands[seat]
        led = lead_suit(self.trick)
        if led is None:
            return list(hand)
        same_suit = [c for c in hand if card_suit(c) == led]
        if not same_suit:
            return list(hand)
        # Farbzwang, Held und Narr dürfen aber immer gespielt werden
        return [c for c in hand if card_suit(c) == led or is_hero(c) or is_fool(c)]

    def totals(self) -> list[int]:
        return [sum(h["points"][s] for h in self.history) for s in range(self.n)]

    def view_for(self, seat: int) -> dict:
        """
        Gefilterte Sicht für eine Person (Payload der state-Nachricht).
        Fremde Handkarten und der Reststapel werden nie übertragen.
        Das Feld "connected" ergänzt die Raumverwaltung.
        """
        totals = self.totals()
        view = {
            "version": self.version,
            "phase": self.phase,
            "round": self.round,
            "total_rounds": self.total_rounds,
            "dealer": self.dealer,
            "trump": self.trump,
            "trump_card": self.trump_card,
            "turn": self.turn,
            "seat": seat,
            "hand": sorted(self.hands[seat], key=sort_key),
            "playable": sorted(self.playable_cards(seat), key=sort_key),
            "players": [
                {
                    "seat": s,
                    "name": self.players[s],
                    "bid": self.bids[s],
                    "tricks": self.tricks[s],
                    "cards": len(self.hands[s]),
                }
                for s in range(self.n)
            ],
            "trick": [{"seat": s, "card": c} for s, c in self.trick],
            "last_trick": self.last_trick,
            "scores": [h["points"] for h in self.history],
            "history": self.history,
            "totals": totals,
        }
        if self.phase == PHASE_FINISHED:
            best = max(totals)
            view["winners"] = [s for s in range(self.n) if totals[s] == best]
        return view
