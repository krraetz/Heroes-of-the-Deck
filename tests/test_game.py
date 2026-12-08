"""
Unit-Tests der Spiellogik (pytest).

KI-generiert: Die Tests wurden mit Claude (Anthropic) nach den Vorgaben von
Leon Tschilikin erstellt und von der Gruppe geprüft (siehe Projektportfolio, 2.2).
"""

import os
import sys

import pytest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "server"))

from game import (  # noqa: E402
    DECK_SIZE,
    PHASE_BIDDING,
    PHASE_FINISHED,
    PHASE_PLAYING,
    PHASE_TRUMP_CHOICE,
    Game,
    GameError,
    build_deck,
    lead_suit,
    round_points,
    trick_winner,
)

NAMES = ["Leon", "Philipp", "Alexander"]


# --- Deck und Wertung --------------------------------------------------------

def test_deck_hat_60_karten_ohne_duplikate():
    deck = build_deck()
    assert len(deck) == DECK_SIZE == 60
    assert len(set(deck)) == 60


@pytest.mark.parametrize("bid,tricks,expected", [
    (0, 0, 20),     # 0 richtig angesagt
    (2, 2, 40),     # 20 + 10 * 2
    (1, 3, -20),    # 2 Stiche daneben
    (3, 0, -30),
    (0, 1, -10),
])
def test_punkte(bid, tricks, expected):
    assert round_points(bid, tricks) == expected


# --- Stichauswertung ---------------------------------------------------------

def test_hoechste_karte_der_angespielten_farbe_gewinnt():
    trick = [(0, "feuer-5"), (1, "feuer-9"), (2, "wald-13")]
    assert trick_winner(trick, trump=None) == 1


def test_trumpf_schlaegt_angespielte_farbe():
    trick = [(0, "feuer-13"), (1, "wald-2"), (2, "feuer-9")]
    assert trick_winner(trick, trump="wald") == 1


def test_hoechster_trumpf_gewinnt():
    trick = [(0, "wald-2"), (1, "wald-11"), (2, "feuer-13")]
    assert trick_winner(trick, trump="wald") == 1


def test_erster_held_gewinnt_auch_gegen_trumpf():
    trick = [(0, "wald-13"), (1, "held-2"), (2, "held-1")]
    assert trick_winner(trick, trump="wald") == 1


def test_narr_verliert_immer():
    trick = [(0, "narr-1"), (1, "feuer-1"), (2, "narr-2")]
    assert trick_winner(trick, trump=None) == 1


def test_nur_narren_erster_narr_gewinnt():
    trick = [(0, "narr-1"), (1, "narr-2"), (2, "narr-3")]
    assert trick_winner(trick, trump="feuer") == 0


def test_ausgespielter_narr_naechste_farbkarte_bestimmt_farbe():
    trick = [(0, "narr-1"), (1, "sturm-4"), (2, "feuer-13")]
    assert lead_suit(trick) == "sturm"
    assert trick_winner(trick, trump=None) == 1


def test_narr_dann_held_keine_farbpflicht():
    trick = [(0, "narr-1"), (1, "held-1")]
    assert lead_suit(trick) is None


def test_ausgespielter_held_keine_farbpflicht():
    assert lead_suit([(0, "held-1")]) is None


# --- Spielstart und Trumpf ---------------------------------------------------

def test_zu_wenig_oder_zu_viele_spieler():
    with pytest.raises(GameError):
        Game(["A", "B"])
    with pytest.raises(GameError):
        Game([f"P{i}" for i in range(7)])


@pytest.mark.parametrize("n,rounds", [(3, 20), (4, 15), (5, 12), (6, 10)])
def test_rundenanzahl(n, rounds):
    assert Game([f"P{i}" for i in range(n)], seed=1).total_rounds == rounds


def test_runde_1_jede_person_hat_eine_karte():
    g = Game(NAMES, seed=1)
    assert g.round == 1
    assert all(len(h) == 1 for h in g.hands)


def _game_with_trump_card(card_pred, max_seed=500):
    """Sucht einen Seed, bei dem die Trumpfkarte die Bedingung erfüllt."""
    for seed in range(max_seed):
        g = Game(NAMES, seed=seed)
        if g.trump_card is not None and card_pred(g.trump_card):
            return g
    raise AssertionError("kein passender Seed gefunden")


def test_held_als_trumpfkarte_geber_waehlt():
    g = _game_with_trump_card(lambda c: c.startswith("held-"))
    assert g.phase == PHASE_TRUMP_CHOICE
    assert g.turn == g.dealer
    assert g.trump is None


def test_nur_geber_darf_trumpf_waehlen():
    g = _game_with_trump_card(lambda c: c.startswith("held-"))
    other = (g.dealer + 1) % 3
    with pytest.raises(GameError) as e:
        g.apply(other, "choose_trump", {"suit": "feuer"})
    assert e.value.code == "not_your_turn"


def test_trumpfwahl_ungueltige_farbe():
    g = _game_with_trump_card(lambda c: c.startswith("held-"))
    with pytest.raises(GameError) as e:
        g.apply(g.dealer, "choose_trump", {"suit": "gift"})
    assert e.value.code == "invalid_suit"


def test_trumpfwahl_startet_ansagen_links_vom_geber():
    g = _game_with_trump_card(lambda c: c.startswith("held-"))
    g.apply(g.dealer, "choose_trump", {"suit": "sterne"})
    assert g.phase == PHASE_BIDDING
    assert g.trump == "sterne"
    assert g.turn == (g.dealer + 1) % 3


def test_narr_als_trumpfkarte_kein_trumpf():
    g = _game_with_trump_card(lambda c: c.startswith("narr-"))
    assert g.phase == PHASE_BIDDING
    assert g.trump is None


def test_farbkarte_als_trumpfkarte_bestimmt_trumpf():
    g = _game_with_trump_card(lambda c: not c.startswith(("held-", "narr-")))
    assert g.trump == g.trump_card.split("-")[0]


# --- Ansagen -----------------------------------------------------------------

def _bidding_game():
    g = _game_with_trump_card(lambda c: not c.startswith(("held-", "narr-")))
    return g


def test_ansagen_reihum_beginnend_links_vom_geber():
    g = _bidding_game()
    first = (g.dealer + 1) % 3
    assert g.turn == first
    with pytest.raises(GameError) as e:
        g.apply((first + 1) % 3, "bid", {"tricks": 0})
    assert e.value.code == "not_your_turn"


@pytest.mark.parametrize("value", [-1, 2, "1", None, True, 1.5])
def test_ungueltige_ansage_in_runde_1(value):
    g = _bidding_game()
    with pytest.raises(GameError) as e:
        g.apply(g.turn, "bid", {"tricks": value})
    assert e.value.code == "invalid_bid"


def test_keine_einschraenkung_fuer_summe_der_ansagen():
    """Laut Entscheidung der Gruppe: egal, wie viele Stiche angesagt werden."""
    g = _bidding_game()
    for _ in range(3):
        g.apply(g.turn, "bid", {"tricks": 1})
    assert g.phase == PHASE_PLAYING
    assert sum(g.bids) == 3


def test_ungueltige_aktion_aendert_zustand_nicht():
    g = _bidding_game()
    version, bids, turn = g.version, list(g.bids), g.turn
    with pytest.raises(GameError):
        g.apply(g.turn, "bid", {"tricks": 99})
    assert (g.version, g.bids, g.turn) == (version, bids, turn)


def test_unbekannte_aktion_und_platz():
    g = _bidding_game()
    with pytest.raises(GameError) as e:
        g.apply(g.turn, "betrügen", {})
    assert e.value.code == "unknown_action"
    with pytest.raises(GameError) as e:
        g.apply(9, "bid", {"tricks": 0})
    assert e.value.code == "invalid_seat"


def test_karte_spielen_in_ansagephase_abgelehnt():
    g = _bidding_game()
    with pytest.raises(GameError) as e:
        g.apply(g.turn, "play_card", {"card": g.hands[g.turn][0]})
    assert e.value.code == "wrong_phase"


# --- Farbzwang ---------------------------------------------------------------

def _playing_game_with_hands(hands, trump=None, leader=0, rnd=3):
    """Baut ein Spiel in der Spielphase mit vorgegebenen Händen (für Regeltests)."""
    g = Game(NAMES, seed=1)
    g.round = rnd
    g.hands = [list(h) for h in hands]
    g.bids = [0, 0, 0]
    g.tricks = [0, 0, 0]
    g.trick = []
    g.trump = trump
    g.phase = PHASE_PLAYING
    g.leader = leader
    g.turn = leader
    return g


def test_farbzwang_muss_bedient_werden():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "feuer-5"})
    assert set(g.playable_cards(1)) == {"feuer-9"}
    with pytest.raises(GameError) as e:
        g.apply(1, "play_card", {"card": "wald-2"})
    assert e.value.code == "must_follow_suit"


def test_ohne_angespielte_farbe_darf_alles_gespielt_werden():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "feuer-5"})
    g.apply(1, "play_card", {"card": "feuer-9"})
    assert set(g.playable_cards(2)) == {"wald-9", "sturm-9", "sterne-9"}


def test_held_und_narr_duerfen_trotz_farbzwang_gespielt_werden():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "held-1", "narr-1"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "feuer-5"})
    assert set(g.playable_cards(1)) == {"feuer-9", "held-1", "narr-1"}


def test_nach_gespieltem_held_keine_farbpflicht():
    g = _playing_game_with_hands([
        ["held-1", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "held-1"})
    assert set(g.playable_cards(1)) == {"feuer-9", "wald-2", "sturm-4"}


def test_karte_nicht_auf_der_hand_und_nicht_am_zug():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    with pytest.raises(GameError) as e:
        g.apply(0, "play_card", {"card": "sterne-9"})
    assert e.value.code == "card_not_in_hand"
    with pytest.raises(GameError) as e:
        g.apply(1, "play_card", {"card": "feuer-9"})
    assert e.value.code == "not_your_turn"


def test_doppelt_geschickte_aktion_wird_abgelehnt():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "feuer-5"})
    with pytest.raises(GameError):
        g.apply(0, "play_card", {"card": "feuer-5"})


def test_stichgewinner_eroeffnet_naechsten_stich():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["feuer-2", "sturm-9", "sterne-9"],
    ])
    g.apply(0, "play_card", {"card": "feuer-5"})
    g.apply(1, "play_card", {"card": "feuer-9"})
    g.apply(2, "play_card", {"card": "feuer-2"})
    assert g.tricks == [0, 1, 0]
    assert g.turn == 1
    assert g.trick == []


# --- Informationsfilterung (FA-03) -------------------------------------------

def test_view_enthaelt_nur_eigene_handkarten():
    g = Game(NAMES, seed=3)
    for seat in range(3):
        view = g.view_for(seat)
        assert set(view["hand"]) == set(g.hands[seat])
        for other in view["players"]:
            assert "hand" not in other
            assert isinstance(other["cards"], int)


def test_view_verraet_keine_fremden_karten_oder_reststapel():
    g = Game(NAMES, seed=3)
    others = {c for s in range(1, 3) for c in g.hands[s]}
    text = repr(g.view_for(0))
    for card in others:
        # fremde Karten dürfen nirgends im Zustand auftauchen,
        # außer sie sind (zufällig) die aufgedeckte Trumpfkarte – die ist öffentlich
        if card != g.trump_card:
            assert f"'{card}'" not in text


def test_playable_nur_fuer_person_am_zug():
    g = _playing_game_with_hands([
        ["feuer-5", "wald-1", "sturm-3"],
        ["feuer-9", "wald-2", "sturm-4"],
        ["wald-9", "sturm-9", "sterne-9"],
    ])
    assert g.view_for(0)["playable"]
    assert g.view_for(1)["playable"] == []


# --- Ganzes Spiel ------------------------------------------------------------

def _play_full_game(n, seed, max_rounds=None):
    g = Game([f"P{i}" for i in range(n)], seed=seed, max_rounds=max_rounds)
    guard = 0
    while g.phase != PHASE_FINISHED:
        guard += 1
        assert guard < 5000, "Spiel endet nicht"
        if g.phase == PHASE_TRUMP_CHOICE:
            g.apply(g.turn, "choose_trump", {"suit": "feuer"})
        elif g.phase == PHASE_BIDDING:
            g.apply(g.turn, "bid", {"tricks": 0})
        else:
            seat = g.turn
            g.apply(seat, "play_card", {"card": g.playable_cards(seat)[0]})
    return g


@pytest.mark.parametrize("n", [3, 4, 5, 6])
def test_komplettes_spiel_laeuft_bis_zum_ende(n):
    g = _play_full_game(n, seed=n)
    assert g.phase == PHASE_FINISHED
    assert len(g.history) == 60 // n
    for entry in g.history:
        # in jeder Runde werden genau so viele Stiche gewonnen, wie Karten ausgeteilt wurden
        assert sum(entry["tricks"]) == entry["round"]
    view = g.view_for(0)
    assert view["winners"]
    assert view["turn"] is None


def test_dealer_wechselt_reihum():
    g = Game(NAMES, seed=2, max_rounds=3)
    first_dealer = g.dealer
    while g.phase != PHASE_FINISHED and g.round == 1:
        if g.phase == PHASE_TRUMP_CHOICE:
            g.apply(g.turn, "choose_trump", {"suit": "feuer"})
        elif g.phase == PHASE_BIDDING:
            g.apply(g.turn, "bid", {"tricks": 0})
        else:
            g.apply(g.turn, "play_card", {"card": g.playable_cards(g.turn)[0]})
    assert g.dealer == (first_dealer + 1) % 3


def test_letzte_runde_hat_keinen_trumpf():
    # in der letzten Runde sind alle 60 Karten verteilt -> kein Reststapel
    last = Game(NAMES, seed=5)
    last.round = 19
    last._start_round()
    assert last.round == 20
    assert last.trump_card is None
    assert last.trump is None
    assert last.phase == PHASE_BIDDING


def test_zufallsspiele_brechen_nie_ab():
    """Viele Spiele mit zufälligen (gültigen) Ansagen und Karten laufen fehlerfrei durch."""
    import random
    rng = random.Random(0)
    for seed in range(40):
        n = rng.randint(3, 6)
        g = Game([f"P{i}" for i in range(n)], seed=seed)
        while g.phase != PHASE_FINISHED:
            seat = g.turn
            if g.phase == PHASE_TRUMP_CHOICE:
                g.apply(seat, "choose_trump", {"suit": rng.choice(["feuer", "sturm", "wald", "sterne"])})
            elif g.phase == PHASE_BIDDING:
                g.apply(seat, "bid", {"tricks": rng.randint(0, g.round)})
            else:
                g.apply(seat, "play_card", {"card": rng.choice(g.playable_cards(seat))})
        assert len(g.history) == 60 // n
        assert all(sum(h["tricks"]) == h["round"] for h in g.history)


def test_gleicher_seed_gleiches_spiel():
    a = Game(NAMES, seed=42)
    b = Game(NAMES, seed=42)
    assert a.hands == b.hands and a.trump_card == b.trump_card and a.dealer == b.dealer


def test_demo_modus_begrenzt_runden():
    g = _play_full_game(3, seed=1, max_rounds=3)
    assert len(g.history) == 3
