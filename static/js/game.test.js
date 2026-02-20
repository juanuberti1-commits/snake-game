import { describe, it } from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import vm from "node:vm";

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Deep-equal that works across vm context boundaries.
 * Objects from a vm sandbox have a foreign Object.prototype, which
 * makes Node's deepStrictEqual / deepEqual fail on reference checks.
 * JSON-roundtrip normalises them into the host realm.
 */
function deepEq(actual, expected) {
  assert.deepStrictEqual(JSON.parse(JSON.stringify(actual)), expected);
}

// ── DOM / Canvas mocks ──────────────────────────────────────────────────────

function createMockDOM() {
  const elements = {};
  return {
    getElementById(id) {
      if (!elements[id]) {
        elements[id] = {
          textContent: "",
          innerHTML: "",
          value: "",
          disabled: false,
          classList: {
            _classes: new Set(),
            add(c) { this._classes.add(c); },
            remove(c) { this._classes.delete(c); },
          },
          appendChild() {},
          addEventListener() {},
        };
      }
      return elements[id];
    },
    createElement() {
      return { className: "", textContent: "", innerHTML: "", appendChild() {} };
    },
    addEventListener() {},
  };
}

function createMockCanvas() {
  return {
    width: 600,
    height: 600,
    getContext() {
      return {
        fillStyle: "", strokeStyle: "", lineWidth: 0,
        shadowBlur: 0, shadowColor: "", font: "",
        textAlign: "", textBaseline: "",
        fillRect() {}, strokeRect() {}, beginPath() {},
        moveTo() {}, lineTo() {}, stroke() {}, fill() {},
        arc() {}, fillText() {},
        createRadialGradient() { return { addColorStop() {} }; },
      };
    },
  };
}

// ── Sandbox loader ──────────────────────────────────────────────────────────

function loadGame() {
  const mockDoc = createMockDOM();
  const canvasEl = createMockCanvas();
  canvasEl.addEventListener = () => {};
  const origGetById = mockDoc.getElementById.bind(mockDoc);
  mockDoc.getElementById = (id) =>
    id === "game-canvas" ? canvasEl : origGetById(id);

  const sandbox = {
    document: mockDoc, window: {}, console,
    Map, Math, Date, Object, Array, parseInt,
    setInterval: () => 42, clearInterval: () => {},
    requestAnimationFrame: () => {}, alert: () => {},
    fetch: async () => ({ json: async () => ({ success: true, scores: [], top_score: 0 }) }),
  };

  let code = readFileSync(join(__dirname, "game.js"), "utf-8");
  code = code.replace(/^(const|let) /gm, "var ");
  code = code.replace(
    /document\.addEventListener\('DOMContentLoaded',[\s\S]*?\n\}\);/,
    "/* DOMContentLoaded removed */"
  );
  code = code.replace(
    /^setInterval\(\(\)\s*=>\s*\{[\s\S]*?\},\s*\d+\);/m,
    "/* display interval removed */"
  );

  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  sandbox.canvas = canvasEl;
  sandbox.ctx = canvasEl.getContext("2d");
  return sandbox;
}

function freshGame() {
  const g = loadGame();
  g.initGame();
  g.gameRunning = true;
  g.gameStarted = true;
  return g;
}


// ═════════════════════════════════════════════════════════════════════════════
// Tests
// ═════════════════════════════════════════════════════════════════════════════

describe("initGame", () => {
  it("creates a 3-segment snake at the center", () => {
    const g = freshGame();
    assert.equal(g.snake.length, 3);
    deepEq(g.snake[0], { x: 10, y: 10 });
    deepEq(g.snake[1], { x: 9, y: 10 });
    deepEq(g.snake[2], { x: 8, y: 10 });
  });

  it("sets direction to right", () => {
    const g = freshGame();
    deepEq(g.direction, { x: 1, y: 0 });
  });

  it("starts with score 0", () => {
    assert.equal(freshGame().score, 0);
  });

  it("starts with base speed", () => {
    assert.equal(freshGame().gameSpeed, 150);
  });

  it("has no active powerups", () => {
    assert.equal(freshGame().activePowerups.size, 0);
  });

  it("spawns food on the grid", () => {
    const g = freshGame();
    assert.notEqual(g.food, null);
    assert.ok(g.food.x >= 0 && g.food.x < 20);
    assert.ok(g.food.y >= 0 && g.food.y < 20);
  });
});


describe("movement", () => {
  it("moves head right", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    deepEq(g.snake[0], { x: 11, y: 10 });
  });

  it("moves head up", () => {
    const g = freshGame();
    g.direction = { x: 0, y: -1 };
    g.food = { x: 0, y: 0 };
    g.update();
    deepEq(g.snake[0], { x: 10, y: 9 });
  });

  it("moves head down", () => {
    const g = freshGame();
    g.direction = { x: 0, y: 1 };
    g.food = { x: 0, y: 0 };
    g.update();
    deepEq(g.snake[0], { x: 10, y: 11 });
  });

  it("moves head left", () => {
    const g = freshGame();
    // Default snake body occupies (9,10), so use a snake facing down first
    g.snake = [{ x: 10, y: 10 }, { x: 10, y: 9 }, { x: 10, y: 8 }];
    g.direction = { x: -1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    deepEq(g.snake[0], { x: 9, y: 10 });
  });

  it("body follows head", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    const prevHead = { x: g.snake[0].x, y: g.snake[0].y };
    g.update();
    deepEq(g.snake[1], prevHead);
  });

  it("tail is removed when no food eaten (constant length)", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    const len = g.snake.length;
    g.update();
    assert.equal(g.snake.length, len);
  });
});


describe("eating food", () => {
  it("grows snake by 1", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 11, y: 10 };
    const len = g.snake.length;
    g.update();
    assert.equal(g.snake.length, len + 1);
  });

  it("adds 10 points", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 11, y: 10 };
    g.update();
    assert.equal(g.score, 10);
  });

  it("respawns food after eating", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 11, y: 10 };
    g.update();
    assert.notEqual(g.food, null);
  });

  it("food never spawns on snake body", () => {
    const g = freshGame();
    for (let i = 0; i < 50; i++) {
      g.snake.push({ x: i % 20, y: Math.floor(i / 20) });
    }
    g.spawnFood();
    const onSnake = g.snake.some(
      (s) => s.x === g.food.x && s.y === g.food.y
    );
    assert.equal(onSnake, false);
  });

  it("food never spawns on powerup", () => {
    const g = freshGame();
    g.powerup = { x: 5, y: 5 };
    for (let i = 0; i < 50; i++) {
      g.spawnFood();
      assert.ok(!(g.food.x === 5 && g.food.y === 5));
    }
  });
});


describe("wall collision", () => {
  it("game over hitting right wall", () => {
    const g = freshGame();
    g.snake = [{ x: 19, y: 10 }, { x: 18, y: 10 }, { x: 17, y: 10 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("game over hitting left wall", () => {
    const g = freshGame();
    g.snake = [{ x: 0, y: 10 }, { x: 1, y: 10 }, { x: 2, y: 10 }];
    g.direction = { x: -1, y: 0 };
    g.food = { x: 15, y: 15 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("game over hitting top wall", () => {
    const g = freshGame();
    g.snake = [{ x: 10, y: 0 }, { x: 10, y: 1 }, { x: 10, y: 2 }];
    g.direction = { x: 0, y: -1 };
    g.food = { x: 15, y: 15 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("game over hitting bottom wall", () => {
    const g = freshGame();
    g.snake = [{ x: 10, y: 19 }, { x: 10, y: 18 }, { x: 10, y: 17 }];
    g.direction = { x: 0, y: 1 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });
});


describe("self collision", () => {
  it("game over when head hits body", () => {
    const g = freshGame();
    g.snake = [
      { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 },
      { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 },
    ];
    g.direction = { x: -1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("survives when moving away from body", () => {
    const g = freshGame();
    g.snake = [{ x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, true);
  });
});


describe("Shield power-up", () => {
  it("survives wall hit with shield and stays alive", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [{ x: 19, y: 10 }, { x: 19, y: 11 }, { x: 19, y: 12 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, true);
  });

  it("shield is consumed after one wall hit", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [{ x: 19, y: 10 }, { x: 19, y: 11 }, { x: 19, y: 12 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.activePowerups.has("SHIELD"), false);
  });

  it("reverses direction after shield bounce", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [{ x: 19, y: 10 }, { x: 19, y: 11 }, { x: 19, y: 12 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    deepEq(g.direction, { x: -1, y: 0 });
  });

  it("dies on wall hit without shield", () => {
    const g = freshGame();
    g.snake = [{ x: 19, y: 10 }, { x: 18, y: 10 }, { x: 17, y: 10 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("shield does not protect from self collision", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [
      { x: 5, y: 5 }, { x: 6, y: 5 }, { x: 6, y: 6 },
      { x: 5, y: 6 }, { x: 4, y: 6 }, { x: 4, y: 5 },
    ];
    g.direction = { x: -1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("survives head-on wall approach with shield", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [{ x: 19, y: 10 }, { x: 18, y: 10 }, { x: 17, y: 10 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update();
    assert.equal(g.gameRunning, true);
    assert.equal(g.snake[0].x, 19);
    deepEq(g.direction, { x: -1, y: 0 });
  });

  it("dies on second wall hit after shield was consumed", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.snake = [{ x: 19, y: 10 }, { x: 19, y: 11 }, { x: 19, y: 12 }];
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.update(); // shield consumed
    assert.equal(g.gameRunning, true);
    // Push back to the wall without shield
    g.snake = [{ x: 19, y: 10 }, { x: 18, y: 10 }, { x: 17, y: 10 }];
    g.direction = { x: 1, y: 0 };
    g.update();
    assert.equal(g.gameRunning, false);
  });
});


describe("Lightning power-up", () => {
  it("halves game speed", () => {
    const g = freshGame();
    g.applyPowerup("LIGHTNING");
    assert.equal(g.gameSpeed, 75);
  });

  it("sets expiry ~3 seconds from now", () => {
    const g = freshGame();
    const before = Date.now();
    g.applyPowerup("LIGHTNING");
    const expiry = g.activePowerups.get("LIGHTNING");
    assert.ok(expiry >= before + 2950);
    assert.ok(expiry <= before + 3050);
  });

  it("restores speed when timer expires", () => {
    const g = freshGame();
    g.activePowerups.set("LIGHTNING", Date.now() - 1);
    g.gameSpeed = 75;
    g.updatePowerupTimers();
    assert.equal(g.gameSpeed, 150);
    assert.equal(g.activePowerups.has("LIGHTNING"), false);
  });
});


describe("Reverse power-up", () => {
  it("sets expiry ~5 seconds from now", () => {
    const g = freshGame();
    const before = Date.now();
    g.applyPowerup("REVERSE");
    const expiry = g.activePowerups.get("REVERSE");
    assert.ok(expiry >= before + 4950);
    assert.ok(expiry <= before + 5050);
  });

  it("inverts ArrowUp to move down", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() + 10000);
    g.direction = { x: 1, y: 0 };
    g.handleKeyPress({ key: "ArrowUp", code: "ArrowUp", preventDefault() {} });
    deepEq(g.direction, { x: 0, y: 1 });
  });

  it("inverts ArrowDown to move up", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() + 10000);
    g.direction = { x: 1, y: 0 };
    g.handleKeyPress({ key: "ArrowDown", code: "ArrowDown", preventDefault() {} });
    deepEq(g.direction, { x: 0, y: -1 });
  });

  it("inverts ArrowLeft to move right", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() + 10000);
    g.direction = { x: 0, y: 1 };
    g.handleKeyPress({ key: "ArrowLeft", code: "ArrowLeft", preventDefault() {} });
    deepEq(g.direction, { x: 1, y: 0 });
  });

  it("inverts ArrowRight to move left", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() + 10000);
    g.direction = { x: 0, y: 1 };
    g.handleKeyPress({ key: "ArrowRight", code: "ArrowRight", preventDefault() {} });
    deepEq(g.direction, { x: -1, y: 0 });
  });

  it("removed when timer expires", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() - 1);
    g.updatePowerupTimers();
    assert.equal(g.activePowerups.has("REVERSE"), false);
  });
});


describe("Shrink power-up", () => {
  it("halves snake length", () => {
    const g = freshGame();
    g.snake = Array.from({ length: 10 }, (_, i) => ({ x: 10 - i, y: 10 }));
    g.applyPowerup("SHRINK");
    assert.equal(g.snake.length, 5);
  });

  it("rounds up when halving odd length", () => {
    const g = freshGame();
    g.snake = Array.from({ length: 7 }, (_, i) => ({ x: 10 - i, y: 10 }));
    g.applyPowerup("SHRINK");
    assert.equal(g.snake.length, 4); // ceil(7/2) = 4
  });

  it("never shrinks below 3 segments", () => {
    const g = freshGame();
    g.snake = Array.from({ length: 4 }, (_, i) => ({ x: 10 - i, y: 10 }));
    g.applyPowerup("SHRINK");
    assert.equal(g.snake.length, 3); // ceil(4/2) = 2, but min is 3
  });

  it("minimum 3 segments when already at 3", () => {
    const g = freshGame();
    g.snake = Array.from({ length: 3 }, (_, i) => ({ x: 10 - i, y: 10 }));
    g.applyPowerup("SHRINK");
    assert.equal(g.snake.length, 3);
  });

  it("preserves the head segment", () => {
    const g = freshGame();
    g.snake = [
      { x: 10, y: 10 }, { x: 9, y: 10 }, { x: 8, y: 10 },
      { x: 7, y: 10 }, { x: 6, y: 10 }, { x: 5, y: 10 },
    ];
    g.applyPowerup("SHRINK");
    deepEq(g.snake[0], { x: 10, y: 10 });
  });

  it("is instant (no entry in activePowerups)", () => {
    const g = freshGame();
    g.applyPowerup("SHRINK");
    assert.equal(g.activePowerups.has("SHRINK"), false);
  });
});


describe("handleKeyPress", () => {
  it("changes direction to up", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.handleKeyPress({ key: "ArrowUp", code: "ArrowUp", preventDefault() {} });
    deepEq(g.direction, { x: 0, y: -1 });
  });

  it("prevents reversing into self (right → left blocked)", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.handleKeyPress({ key: "ArrowLeft", code: "ArrowLeft", preventDefault() {} });
    deepEq(g.direction, { x: 1, y: 0 });
  });

  it("prevents reversing into self (up → down blocked)", () => {
    const g = freshGame();
    g.direction = { x: 0, y: -1 };
    g.handleKeyPress({ key: "ArrowDown", code: "ArrowDown", preventDefault() {} });
    deepEq(g.direction, { x: 0, y: -1 });
  });

  it("prevents reversing into self (down → up blocked)", () => {
    const g = freshGame();
    g.direction = { x: 0, y: 1 };
    g.handleKeyPress({ key: "ArrowUp", code: "ArrowUp", preventDefault() {} });
    deepEq(g.direction, { x: 0, y: 1 });
  });

  it("prevents reversing into self (left → right blocked)", () => {
    const g = freshGame();
    g.direction = { x: -1, y: 0 };
    g.handleKeyPress({ key: "ArrowRight", code: "ArrowRight", preventDefault() {} });
    deepEq(g.direction, { x: -1, y: 0 });
  });

  it("ignores non-arrow keys", () => {
    const g = freshGame();
    const dx = g.direction.x, dy = g.direction.y;
    g.handleKeyPress({ key: "w", code: "KeyW" });
    assert.equal(g.direction.x, dx);
    assert.equal(g.direction.y, dy);
  });

  it("ignores input when game is not running", () => {
    const g = freshGame();
    g.gameRunning = false;
    const dx = g.direction.x, dy = g.direction.y;
    g.handleKeyPress({ key: "ArrowUp", code: "ArrowUp", preventDefault() {} });
    assert.equal(g.direction.x, dx);
    assert.equal(g.direction.y, dy);
  });
});


describe("spawnPowerup", () => {
  it("creates a powerup on the grid", () => {
    const g = freshGame();
    g.powerup = null;
    g.spawnPowerup();
    assert.notEqual(g.powerup, null);
    assert.ok(g.powerup.x >= 0 && g.powerup.x < 20);
    assert.ok(g.powerup.y >= 0 && g.powerup.y < 20);
  });

  it("does not overwrite an existing powerup", () => {
    const g = freshGame();
    g.powerup = { x: 5, y: 5, type: "SHIELD", emoji: "S" };
    g.spawnPowerup();
    assert.equal(g.powerup.x, 5);
    assert.equal(g.powerup.y, 5);
  });

  it("does not spawn when game is not running", () => {
    const g = freshGame();
    g.gameRunning = false;
    g.powerup = null;
    g.spawnPowerup();
    assert.equal(g.powerup, null);
  });

  it("never spawns on food", () => {
    const g = freshGame();
    g.food = { x: 5, y: 5 };
    for (let i = 0; i < 50; i++) {
      g.powerup = null;
      g.spawnPowerup();
      assert.ok(!(g.powerup.x === 5 && g.powerup.y === 5));
    }
  });

  it("never spawns on snake body", () => {
    const g = freshGame();
    g.powerup = null;
    g.spawnPowerup();
    const onSnake = g.snake.some(
      (s) => s.x === g.powerup.x && s.y === g.powerup.y
    );
    assert.equal(onSnake, false);
  });

  it("selects a valid powerup type", () => {
    const g = freshGame();
    g.powerup = null;
    g.spawnPowerup();
    assert.ok(["LIGHTNING", "SHIELD", "REVERSE", "SHRINK"].includes(g.powerup.type));
  });
});


describe("powerup collection in update()", () => {
  it("applies powerup when head moves onto it", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.powerup = { x: 11, y: 10, type: "SHIELD", emoji: "S" };
    g.update();
    assert.equal(g.activePowerups.has("SHIELD"), true);
    assert.equal(g.powerup, null);
  });

  it("does not apply powerup when not on it", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 0, y: 0 };
    g.powerup = { x: 15, y: 15, type: "SHIELD", emoji: "S" };
    g.update();
    assert.equal(g.activePowerups.has("SHIELD"), false);
    assert.notEqual(g.powerup, null);
  });
});


describe("updatePowerupTimers", () => {
  it("removes expired timed powerups", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() - 1000);
    g.updatePowerupTimers();
    assert.equal(g.activePowerups.has("REVERSE"), false);
  });

  it("keeps non-expired powerups", () => {
    const g = freshGame();
    g.activePowerups.set("REVERSE", Date.now() + 10000);
    g.updatePowerupTimers();
    assert.equal(g.activePowerups.has("REVERSE"), true);
  });

  it("does not remove null-expiry powerups (shield)", () => {
    const g = freshGame();
    g.activePowerups.set("SHIELD", null);
    g.updatePowerupTimers();
    assert.equal(g.activePowerups.has("SHIELD"), true);
  });

  it("restores speed when lightning expires", () => {
    const g = freshGame();
    g.gameSpeed = 75;
    g.activePowerups.set("LIGHTNING", Date.now() - 1);
    g.updatePowerupTimers();
    assert.equal(g.gameSpeed, 150);
  });
});


describe("gameOver", () => {
  it("stops the game and clears state flags", () => {
    const g = freshGame();
    g.gameOver();
    assert.equal(g.gameRunning, false);
    assert.equal(g.gameStarted, false);
  });
});


describe("edge cases", () => {
  it("food and powerup at same cell — both collected", () => {
    const g = freshGame();
    g.direction = { x: 1, y: 0 };
    g.food = { x: 11, y: 10 };
    g.powerup = { x: 11, y: 10, type: "LIGHTNING", emoji: "L" };
    const len = g.snake.length;
    g.update();
    assert.equal(g.score, 10);
    assert.equal(g.snake.length, len + 1);
    assert.equal(g.powerup, null);
  });

  it("multiple timed powerups active simultaneously", () => {
    const g = freshGame();
    g.applyPowerup("LIGHTNING");
    g.applyPowerup("REVERSE");
    assert.equal(g.activePowerups.has("LIGHTNING"), true);
    assert.equal(g.activePowerups.has("REVERSE"), true);
    assert.equal(g.activePowerups.size, 2);
  });

  it("shield and timed powerups coexist", () => {
    const g = freshGame();
    g.applyPowerup("SHIELD");
    g.applyPowerup("LIGHTNING");
    assert.equal(g.activePowerups.has("SHIELD"), true);
    assert.equal(g.activePowerups.has("LIGHTNING"), true);
  });

  it("snake at boundary can move along the wall", () => {
    const g = freshGame();
    g.snake = [{ x: 0, y: 10 }, { x: 0, y: 11 }, { x: 0, y: 12 }];
    g.direction = { x: 0, y: -1 };
    g.food = { x: 15, y: 15 };
    g.update();
    assert.equal(g.gameRunning, true);
    deepEq(g.snake[0], { x: 0, y: 9 });
  });

  it("snake at corner (0,0) dies moving into wall", () => {
    const g = freshGame();
    g.snake = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 2, y: 0 }];
    g.direction = { x: 0, y: -1 };
    g.food = { x: 15, y: 15 };
    g.update();
    assert.equal(g.gameRunning, false);
  });

  it("restartGame resets all state", () => {
    const g = freshGame();
    g.score = 500;
    g.activePowerups.set("LIGHTNING", Date.now() + 5000);
    g.gameSpeed = 75;
    g.restartGame();
    assert.equal(g.score, 0);
    assert.equal(g.gameSpeed, 150);
    assert.equal(g.activePowerups.size, 0);
    assert.equal(g.snake.length, 3);
    assert.equal(g.gameRunning, false);
    assert.equal(g.gameStarted, false);
  });
});
