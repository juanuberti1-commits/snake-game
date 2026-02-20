import os
import sqlite3
import pytest

import database


@pytest.fixture(autouse=True)
def use_temp_db(tmp_path, monkeypatch):
    """Redirect all database operations to a temporary file."""
    db_path = str(tmp_path / "test_scores.db")
    monkeypatch.setattr(database, "DATABASE_NAME", db_path)
    database.init_db()
    return db_path


# ── init_db ──────────────────────────────────────────────────────────────────


class TestInitDb:
    def test_creates_table(self, use_temp_db):
        conn = sqlite3.connect(use_temp_db)
        cursor = conn.cursor()
        cursor.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='high_scores'"
        )
        assert cursor.fetchone() is not None
        conn.close()

    def test_idempotent(self, use_temp_db):
        """Calling init_db twice does not raise or lose data."""
        database.save_score("Alice", 100)
        database.init_db()  # second call
        scores = database.get_high_scores()
        assert len(scores) == 1
        assert scores[0]["player_name"] == "Alice"

    def test_table_schema(self, use_temp_db):
        conn = sqlite3.connect(use_temp_db)
        cursor = conn.cursor()
        cursor.execute("PRAGMA table_info(high_scores)")
        columns = {row[1]: row[2] for row in cursor.fetchall()}
        conn.close()
        assert "id" in columns
        assert "player_name" in columns
        assert "score" in columns
        assert "timestamp" in columns


# ── save_score ───────────────────────────────────────────────────────────────


class TestSaveScore:
    def test_save_valid_score(self):
        assert database.save_score("Alice", 100) is True

    def test_save_zero_score(self):
        assert database.save_score("Bob", 0) is True

    def test_reject_negative_score(self):
        assert database.save_score("Eve", -1) is False

    def test_reject_empty_name(self):
        assert database.save_score("", 50) is False

    def test_reject_none_name(self):
        assert database.save_score(None, 50) is False

    def test_strips_whitespace_from_name(self):
        database.save_score("  Alice  ", 100)
        scores = database.get_high_scores()
        assert scores[0]["player_name"] == "Alice"

    def test_saves_multiple_scores(self):
        database.save_score("A", 10)
        database.save_score("B", 20)
        database.save_score("C", 30)
        scores = database.get_high_scores()
        assert len(scores) == 3

    def test_score_persists_with_timestamp(self):
        database.save_score("Alice", 100)
        scores = database.get_high_scores()
        assert scores[0]["timestamp"] is not None


# ── get_high_scores ──────────────────────────────────────────────────────────


class TestGetHighScores:
    def test_empty_database_returns_empty_list(self):
        assert database.get_high_scores() == []

    def test_returns_scores_ordered_descending(self):
        database.save_score("Low", 10)
        database.save_score("High", 100)
        database.save_score("Mid", 50)
        scores = database.get_high_scores()
        values = [s["score"] for s in scores]
        assert values == [100, 50, 10]

    def test_default_limit_is_10(self):
        for i in range(15):
            database.save_score(f"Player{i}", i * 10)
        scores = database.get_high_scores()
        assert len(scores) == 10

    def test_custom_limit(self):
        for i in range(10):
            database.save_score(f"Player{i}", i * 10)
        scores = database.get_high_scores(limit=3)
        assert len(scores) == 3
        assert scores[0]["score"] == 90  # highest

    def test_limit_larger_than_rows(self):
        database.save_score("Only", 42)
        scores = database.get_high_scores(limit=100)
        assert len(scores) == 1

    def test_returns_correct_fields(self):
        database.save_score("Alice", 100)
        entry = database.get_high_scores()[0]
        assert set(entry.keys()) == {"player_name", "score", "timestamp"}


# ── get_top_score ────────────────────────────────────────────────────────────


class TestGetTopScore:
    def test_empty_database_returns_zero(self):
        assert database.get_top_score() == 0

    def test_returns_highest(self):
        database.save_score("A", 10)
        database.save_score("B", 200)
        database.save_score("C", 50)
        assert database.get_top_score() == 200

    def test_single_score(self):
        database.save_score("Solo", 42)
        assert database.get_top_score() == 42

    def test_duplicate_top_scores(self):
        database.save_score("A", 100)
        database.save_score("B", 100)
        assert database.get_top_score() == 100
