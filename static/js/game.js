// Game constants
const GRID_SIZE = 20;
const CELL_SIZE = 30;
const INITIAL_SPEED = 150;
const POWERUP_SPAWN_INTERVAL = 10000; // 10 seconds

// Power-up types
const POWERUPS = {
    LIGHTNING: { emoji: '⚡', duration: 3000, name: 'Lightning' },
    SHIELD: { emoji: '🛡️', duration: null, name: 'Shield' },
    REVERSE: { emoji: '🔄', duration: 5000, name: 'Reverse' },
    SHRINK: { emoji: '✂️', duration: null, name: 'Shrink' }
};

// Game state
let canvas, ctx;
let snake = [];
let direction = { x: 1, y: 0 };
let food = null;
let powerup = null;
let score = 0;
let highScore = 0;
let gameRunning = false;
let gameStarted = false;
let gameSpeed = INITIAL_SPEED;
let lastMoveTime = 0;
let powerupSpawnTimer = null;
let activePowerups = new Map();

// Initialize game
document.addEventListener('DOMContentLoaded', () => {
    canvas = document.getElementById('game-canvas');
    ctx = canvas.getContext('2d');

    loadHighScore();
    setupEventListeners();
    initGame();
    gameLoop();
});

function setupEventListeners() {
    document.addEventListener('keydown', handleKeyPress);
    document.getElementById('restart-btn').addEventListener('click', restartGame);
    document.getElementById('submit-score-btn').addEventListener('click', submitScore);
}

function handleKeyPress(e) {
    if (e.code === 'Space' && !gameStarted) {
        startGame();
        e.preventDefault();
        return;
    }

    if (!gameRunning) return;

    const isReversed = activePowerups.has('REVERSE');
    let newDirection = { ...direction };

    switch(e.key) {
        case 'ArrowUp':
            if (direction.y === 0) newDirection = { x: 0, y: isReversed ? 1 : -1 };
            break;
        case 'ArrowDown':
            if (direction.y === 0) newDirection = { x: 0, y: isReversed ? -1 : 1 };
            break;
        case 'ArrowLeft':
            if (direction.x === 0) newDirection = { x: isReversed ? 1 : -1, y: 0 };
            break;
        case 'ArrowRight':
            if (direction.x === 0) newDirection = { x: isReversed ? -1 : 1, y: 0 };
            break;
        default:
            return;
    }

    direction = newDirection;
    e.preventDefault();
}

function initGame() {
    // Initialize snake in the middle
    snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 }
    ];
    direction = { x: 1, y: 0 };
    score = 0;
    gameSpeed = INITIAL_SPEED;
    activePowerups.clear();

    spawnFood();
    updateScore();
    updateActivePowerups();

    document.getElementById('start-screen').classList.remove('hidden');
    document.getElementById('game-over-screen').classList.add('hidden');
}

function startGame() {
    gameStarted = true;
    gameRunning = true;
    document.getElementById('start-screen').classList.add('hidden');

    // Start power-up spawning
    powerupSpawnTimer = setInterval(spawnPowerup, POWERUP_SPAWN_INTERVAL);
}

function restartGame() {
    initGame();
    gameStarted = false;
    gameRunning = false;
    if (powerupSpawnTimer) clearInterval(powerupSpawnTimer);
}

function gameLoop(currentTime = 0) {
    if (gameRunning && currentTime - lastMoveTime >= gameSpeed) {
        update();
        lastMoveTime = currentTime;
    }

    render();
    requestAnimationFrame(gameLoop);
}

function update() {
    // Move snake
    const head = { ...snake[0] };
    head.x += direction.x;
    head.y += direction.y;

    // Check wall collision
    if (head.x < 0 || head.x >= GRID_SIZE || head.y < 0 || head.y >= GRID_SIZE) {
        if (activePowerups.has('SHIELD')) {
            // Shield protects from one wall hit
            activePowerups.delete('SHIELD');
            updateActivePowerups();
            // Bounce back: keep the head at the boundary and reverse direction
            head.x = Math.max(0, Math.min(GRID_SIZE - 1, head.x));
            head.y = Math.max(0, Math.min(GRID_SIZE - 1, head.y));
            direction = { x: -direction.x, y: -direction.y };
        } else {
            gameOver();
            return;
        }
    }

    // Check self collision (skip the previous head position after a shield bounce)
    const isShieldBounce = head.x === snake[0].x && head.y === snake[0].y;
    if (!isShieldBounce && snake.some(segment => segment.x === head.x && segment.y === head.y)) {
        gameOver();
        return;
    }

    snake.unshift(head);

    // Check food collision
    if (food && head.x === food.x && head.y === food.y) {
        score += 10;
        updateScore();
        spawnFood();
    } else {
        snake.pop();
    }

    // Check power-up collision
    if (powerup && head.x === powerup.x && head.y === powerup.y) {
        applyPowerup(powerup.type);
        powerup = null;
    }

    // Update power-up timers
    updatePowerupTimers();
}

function render() {
    // Clear canvas
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw grid
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1;
    for (let i = 0; i <= GRID_SIZE; i++) {
        ctx.beginPath();
        ctx.moveTo(i * CELL_SIZE, 0);
        ctx.lineTo(i * CELL_SIZE, canvas.height);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, i * CELL_SIZE);
        ctx.lineTo(canvas.width, i * CELL_SIZE);
        ctx.stroke();
    }

    // Draw snake
    snake.forEach((segment, index) => {
        const gradient = ctx.createRadialGradient(
            segment.x * CELL_SIZE + CELL_SIZE / 2,
            segment.y * CELL_SIZE + CELL_SIZE / 2,
            0,
            segment.x * CELL_SIZE + CELL_SIZE / 2,
            segment.y * CELL_SIZE + CELL_SIZE / 2,
            CELL_SIZE / 2
        );

        if (activePowerups.has('SHIELD')) {
            gradient.addColorStop(0, '#00ffff');
            gradient.addColorStop(1, '#0088ff');
        } else {
            gradient.addColorStop(0, '#00ff41');
            gradient.addColorStop(1, '#00aa00');
        }

        ctx.fillStyle = gradient;
        ctx.fillRect(
            segment.x * CELL_SIZE + 2,
            segment.y * CELL_SIZE + 2,
            CELL_SIZE - 4,
            CELL_SIZE - 4
        );

        // Glow effect
        ctx.shadowBlur = 10;
        ctx.shadowColor = activePowerups.has('SHIELD') ? '#00ffff' : '#00ff41';
    });

    ctx.shadowBlur = 0;

    // Draw food
    if (food) {
        ctx.fillStyle = '#ff00ff';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ff00ff';
        ctx.beginPath();
        ctx.arc(
            food.x * CELL_SIZE + CELL_SIZE / 2,
            food.y * CELL_SIZE + CELL_SIZE / 2,
            CELL_SIZE / 3,
            0,
            Math.PI * 2
        );
        ctx.fill();
        ctx.shadowBlur = 0;
    }

    // Draw power-up
    if (powerup) {
        ctx.font = `${CELL_SIZE - 6}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowBlur = 15;
        ctx.shadowColor = '#ffff00';
        ctx.fillText(
            powerup.emoji,
            powerup.x * CELL_SIZE + CELL_SIZE / 2,
            powerup.y * CELL_SIZE + CELL_SIZE / 2
        );
        ctx.shadowBlur = 0;
    }
}

function spawnFood() {
    let newFood;
    do {
        newFood = {
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE)
        };
    } while (
        snake.some(segment => segment.x === newFood.x && segment.y === newFood.y) ||
        (powerup && powerup.x === newFood.x && powerup.y === newFood.y)
    );
    food = newFood;
}

function spawnPowerup() {
    if (powerup || !gameRunning) return;

    const types = Object.keys(POWERUPS);
    const randomType = types[Math.floor(Math.random() * types.length)];

    let newPowerup;
    do {
        newPowerup = {
            x: Math.floor(Math.random() * GRID_SIZE),
            y: Math.floor(Math.random() * GRID_SIZE),
            type: randomType,
            emoji: POWERUPS[randomType].emoji
        };
    } while (
        snake.some(segment => segment.x === newPowerup.x && segment.y === newPowerup.y) ||
        (food && food.x === newPowerup.x && food.y === newPowerup.y)
    );

    powerup = newPowerup;
}

function applyPowerup(type) {
    switch(type) {
        case 'LIGHTNING':
            gameSpeed = INITIAL_SPEED / 2;
            activePowerups.set('LIGHTNING', Date.now() + POWERUPS.LIGHTNING.duration);
            break;
        case 'SHIELD':
            activePowerups.set('SHIELD', null);
            break;
        case 'REVERSE':
            activePowerups.set('REVERSE', Date.now() + POWERUPS.REVERSE.duration);
            break;
        case 'SHRINK':
            const halfLength = Math.ceil(snake.length / 2);
            snake = snake.slice(0, Math.max(3, halfLength));
            break;
    }
    updateActivePowerups();
}

function updatePowerupTimers() {
    let updated = false;
    for (const [type, expiry] of activePowerups.entries()) {
        if (expiry !== null && Date.now() >= expiry) {
            activePowerups.delete(type);
            if (type === 'LIGHTNING') {
                gameSpeed = INITIAL_SPEED;
            }
            updated = true;
        }
    }
    if (updated) updateActivePowerups();
}

function updateActivePowerups() {
    const container = document.getElementById('active-powerups');

    if (activePowerups.size === 0) {
        container.innerHTML = '<span class="no-powerups">None</span>';
        return;
    }

    container.innerHTML = '';
    for (const [type, expiry] of activePowerups.entries()) {
        const powerupEl = document.createElement('div');
        powerupEl.className = 'powerup-active';

        let text = `${POWERUPS[type].emoji} ${POWERUPS[type].name}`;
        if (expiry !== null) {
            const remaining = Math.ceil((expiry - Date.now()) / 1000);
            text += ` (${remaining}s)`;
        }

        powerupEl.textContent = text;
        container.appendChild(powerupEl);
    }
}

function updateScore() {
    document.getElementById('current-score').textContent = score;
    if (score > highScore) {
        highScore = score;
        document.getElementById('high-score').textContent = highScore;
    }
}

function gameOver() {
    gameRunning = false;
    gameStarted = false;
    if (powerupSpawnTimer) {
        clearInterval(powerupSpawnTimer);
        powerupSpawnTimer = null;
    }

    document.getElementById('final-score').textContent = score;
    document.getElementById('game-over-screen').classList.remove('hidden');

    loadLeaderboard();
}

async function loadHighScore() {
    try {
        const response = await fetch('/api/scores');
        const data = await response.json();
        if (data.success) {
            highScore = data.top_score;
            document.getElementById('high-score').textContent = highScore;
        }
    } catch (error) {
        console.error('Failed to load high score:', error);
    }
}

async function loadLeaderboard() {
    try {
        const response = await fetch('/api/scores');
        const data = await response.json();

        if (data.success) {
            const leaderboardEl = document.getElementById('leaderboard-list');
            leaderboardEl.innerHTML = '';

            if (data.scores.length === 0) {
                leaderboardEl.innerHTML = '<div class="no-scores">No scores yet!</div>';
                return;
            }

            data.scores.forEach((entry, index) => {
                const scoreEl = document.createElement('div');
                scoreEl.className = 'leaderboard-entry';
                scoreEl.innerHTML = `
                    <span class="rank">#${index + 1}</span>
                    <span class="name">${entry.player_name}</span>
                    <span class="score">${entry.score}</span>
                `;
                leaderboardEl.appendChild(scoreEl);
            });
        }
    } catch (error) {
        console.error('Failed to load leaderboard:', error);
    }
}

async function submitScore() {
    const playerName = document.getElementById('player-name').value.trim() || 'Anonymous';

    try {
        const response = await fetch('/api/scores', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                player_name: playerName,
                score: score
            })
        });

        const data = await response.json();
        if (data.success) {
            loadLeaderboard();
            document.getElementById('player-name').value = '';
            document.getElementById('submit-score-btn').disabled = true;
            document.getElementById('submit-score-btn').textContent = 'Submitted!';
        }
    } catch (error) {
        console.error('Failed to submit score:', error);
        alert('Failed to submit score. Please try again.');
    }
}

// Update power-up timers display
setInterval(() => {
    if (gameRunning && activePowerups.size > 0) {
        updateActivePowerups();
    }
}, 100);
