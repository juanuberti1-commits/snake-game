import sqlite3
from datetime import datetime
from typing import List, Dict

DATABASE_NAME = 'snake_scores.db'

def init_db():
    """Initialize the database and create tables if they don't exist."""
    conn = sqlite3.connect(DATABASE_NAME)
    cursor = conn.cursor()

    cursor.execute('''
        CREATE TABLE IF NOT EXISTS high_scores (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            player_name TEXT NOT NULL,
            score INTEGER NOT NULL,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    ''')

    conn.commit()
    conn.close()

def get_high_scores(limit: int = 10) -> List[Dict]:
    """Get the top high scores."""
    conn = sqlite3.connect(DATABASE_NAME)
    cursor = conn.cursor()

    cursor.execute('''
        SELECT player_name, score, timestamp
        FROM high_scores
        ORDER BY score DESC
        LIMIT ?
    ''', (limit,))

    scores = []
    for row in cursor.fetchall():
        scores.append({
            'player_name': row[0],
            'score': row[1],
            'timestamp': row[2]
        })

    conn.close()
    return scores

def save_score(player_name: str, score: int) -> bool:
    """Save a new score to the database."""
    if not player_name or score < 0:
        return False

    conn = sqlite3.connect(DATABASE_NAME)
    cursor = conn.cursor()

    try:
        cursor.execute('''
            INSERT INTO high_scores (player_name, score)
            VALUES (?, ?)
        ''', (player_name.strip(), score))

        conn.commit()
        conn.close()
        return True
    except Exception as e:
        print(f"Error saving score: {e}")
        conn.close()
        return False

def get_top_score() -> int:
    """Get the highest score from the database."""
    conn = sqlite3.connect(DATABASE_NAME)
    cursor = conn.cursor()

    cursor.execute('SELECT MAX(score) FROM high_scores')
    result = cursor.fetchone()[0]

    conn.close()
    return result if result else 0
