# Snake Game - Neon Edition

A classic Snake game with power-ups, built with Flask and JavaScript. Features a dark theme with neon colors and persistent high scores.

## Features

- **Classic Snake Gameplay**: Use arrow keys to move, eat food to grow
- **Power-ups** (spawn every 10 seconds):
  - ⚡ **Lightning**: Speed boost for 3 seconds
  - 🛡️ **Shield**: Survive one wall collision
  - 🔄 **Reverse**: Flipped controls for 5 seconds
  - ✂️ **Shrink**: Cut snake length in half
- **High Score System**: Persistent leaderboard with SQLite database
- **Neon Theme**: Dark background with glowing neon colors

## Quick Start

Run the game with a single command:

```bash
make run
```

Then open your browser to: **http://localhost:5000**

## Controls

- **Arrow Keys**: Move the snake (↑↓←→)
- **Space**: Start the game
- **Play Again**: Restart after game over

## Game Rules

1. Eat pink food to grow and gain points (+10 per food)
2. Avoid hitting walls or yourself (game over)
3. Collect power-ups for special abilities
4. Try to beat the high score!

## Makefile Commands

- `make run`: Install dependencies and start the server
- `make install`: Install Python dependencies only
- `make clean`: Remove database and cache files

## Project Structure

```
wall-of-quotes/
├── app.py              # Flask backend server
├── database.py         # SQLite database operations
├── requirements.txt    # Python dependencies
├── Makefile           # Build and run commands
├── static/
│   ├── css/
│   │   └── style.css  # Neon theme styling
│   └── js/
│       └── game.js    # Game logic and rendering
└── templates/
    └── index.html     # Main game page
```

## Technologies

- **Backend**: Python 3 + Flask
- **Frontend**: HTML5 Canvas, JavaScript, CSS
- **Database**: SQLite
- **Theme**: Dark mode with neon colors

## Development

The game uses a virtual environment for Python dependencies. The Makefile handles all setup automatically.

To manually activate the virtual environment:
```bash
source venv/bin/activate
```

Enjoy the game!
