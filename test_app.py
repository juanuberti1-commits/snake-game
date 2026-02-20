import json
import pytest

import database
from app import app


@pytest.fixture(autouse=True)
def use_temp_db(tmp_path, monkeypatch):
    """Redirect database to a temp file so tests are isolated."""
    db_path = str(tmp_path / "test_scores.db")
    monkeypatch.setattr(database, "DATABASE_NAME", db_path)
    database.init_db()


@pytest.fixture
def client():
    app.config["TESTING"] = True
    with app.test_client() as c:
        yield c


# ── GET /api/scores ──────────────────────────────────────────────────────────


class TestGetScores:
    def test_returns_success(self, client):
        resp = client.get("/api/scores")
        data = resp.get_json()
        assert resp.status_code == 200
        assert data["success"] is True

    def test_empty_scores(self, client):
        data = client.get("/api/scores").get_json()
        assert data["scores"] == []
        assert data["top_score"] == 0

    def test_returns_saved_scores(self, client):
        database.save_score("Alice", 100)
        database.save_score("Bob", 200)
        data = client.get("/api/scores").get_json()
        assert len(data["scores"]) == 2
        assert data["top_score"] == 200

    def test_scores_ordered_descending(self, client):
        database.save_score("Low", 10)
        database.save_score("High", 300)
        database.save_score("Mid", 150)
        scores = client.get("/api/scores").get_json()["scores"]
        values = [s["score"] for s in scores]
        assert values == [300, 150, 10]

    def test_limits_to_10(self, client):
        for i in range(15):
            database.save_score(f"P{i}", i)
        scores = client.get("/api/scores").get_json()["scores"]
        assert len(scores) == 10


# ── POST /api/scores ─────────────────────────────────────────────────────────


class TestSubmitScore:
    def test_submit_valid_score(self, client):
        resp = client.post(
            "/api/scores",
            data=json.dumps({"player_name": "Alice", "score": 100}),
            content_type="application/json",
        )
        data = resp.get_json()
        assert resp.status_code == 200
        assert data["success"] is True

    def test_score_persists(self, client):
        client.post(
            "/api/scores",
            data=json.dumps({"player_name": "Alice", "score": 100}),
            content_type="application/json",
        )
        scores = client.get("/api/scores").get_json()["scores"]
        assert len(scores) == 1
        assert scores[0]["player_name"] == "Alice"
        assert scores[0]["score"] == 100

    def test_defaults_to_anonymous(self, client):
        resp = client.post(
            "/api/scores",
            data=json.dumps({"score": 50}),
            content_type="application/json",
        )
        assert resp.status_code == 200
        scores = client.get("/api/scores").get_json()["scores"]
        assert scores[0]["player_name"] == "Anonymous"

    def test_defaults_to_zero_score(self, client):
        resp = client.post(
            "/api/scores",
            data=json.dumps({"player_name": "Alice"}),
            content_type="application/json",
        )
        assert resp.status_code == 200
        scores = client.get("/api/scores").get_json()["scores"]
        assert scores[0]["score"] == 0

    def test_reject_negative_score(self, client):
        resp = client.post(
            "/api/scores",
            data=json.dumps({"player_name": "Eve", "score": -1}),
            content_type="application/json",
        )
        assert resp.status_code == 400
        assert resp.get_json()["success"] is False

    def test_reject_empty_name(self, client):
        resp = client.post(
            "/api/scores",
            data=json.dumps({"player_name": "", "score": 50}),
            content_type="application/json",
        )
        assert resp.status_code == 400
        assert resp.get_json()["success"] is False

    def test_invalid_json_returns_500(self, client):
        resp = client.post(
            "/api/scores",
            data="not json",
            content_type="application/json",
        )
        assert resp.status_code == 500
        assert resp.get_json()["success"] is False


# ── GET / ────────────────────────────────────────────────────────────────────


class TestIndex:
    def test_serves_game_page(self, client):
        resp = client.get("/")
        assert resp.status_code == 200
        assert b"canvas" in resp.data or b"game" in resp.data.lower()
