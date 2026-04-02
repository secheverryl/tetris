(() => {
  "use strict";

  const COLS = 10;
  const VISIBLE_ROWS = 20;
  const HIDDEN_ROWS = 2;
  const TOTAL_ROWS = VISIBLE_ROWS + HIDDEN_ROWS;

  const TYPES = ["I", "O", "T", "S", "Z", "J", "L"];
  const SCORE_PER_LINES = {
    1: 100,
    2: 300,
    3: 500,
    4: 800,
  };

  // Shapes are defined in a 4x4 box. Each rotation is a list of [x, y] cells.
  const SHAPES = {
    I: [
      [
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ],
      [
        [2, 0],
        [2, 1],
        [2, 2],
        [2, 3],
      ],
      [
        [0, 2],
        [1, 2],
        [2, 2],
        [3, 2],
      ],
      [
        [1, 0],
        [1, 1],
        [1, 2],
        [1, 3],
      ],
    ],
    O: [
      [
        [1, 0],
        [2, 0],
        [1, 1],
        [2, 1],
      ],
      [
        [1, 0],
        [2, 0],
        [1, 1],
        [2, 1],
      ],
      [
        [1, 0],
        [2, 0],
        [1, 1],
        [2, 1],
      ],
      [
        [1, 0],
        [2, 0],
        [1, 1],
        [2, 1],
      ],
    ],
    T: [
      [
        [1, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      [
        [1, 0],
        [1, 1],
        [2, 1],
        [1, 2],
      ],
      [
        [0, 1],
        [1, 1],
        [2, 1],
        [1, 2],
      ],
      [
        [1, 0],
        [0, 1],
        [1, 1],
        [1, 2],
      ],
    ],
    S: [
      [
        [1, 0],
        [2, 0],
        [0, 1],
        [1, 1],
      ],
      [
        [0, 1],
        [0, 2],
        [1, 2],
        [1, 3],
      ],
      [
        [1, 2],
        [2, 2],
        [0, 3],
        [1, 3],
      ],
      [
        [2, 0],
        [2, 1],
        [3, 1],
        [3, 2],
      ],
    ],
    Z: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [2, 1],
      ],
      [
        [1, 1],
        [0, 2],
        [1, 2],
        [0, 3],
      ],
      [
        [1, 2],
        [2, 2],
        [0, 3],
        [1, 3],
      ],
      [
        [2, 0],
        [3, 0],
        [2, 1],
        [3, 1],
      ],
    ],
    J: [
      [
        [0, 0],
        [0, 1],
        [1, 1],
        [2, 1],
      ],
      [
        [0, 3],
        [1, 1],
        [1, 2],
        [1, 3],
      ],
      [
        [1, 2],
        [2, 2],
        [3, 2],
        [3, 3],
      ],
      [
        [2, 0],
        [2, 1],
        [2, 2],
        [3, 0],
      ],
    ],
    L: [
      [
        [1, 1],
        [2, 1],
        [3, 0],
        [3, 1],
      ],
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [1, 2],
      ],
      [
        [0, 2],
        [1, 2],
        [2, 2],
        [0, 3],
      ],
      [
        [2, 1],
        [2, 2],
        [2, 3],
        [3, 3],
      ],
    ],
  };

  const dom = {
    board: document.getElementById("board"),
    score: document.getElementById("score"),
    level: document.getElementById("level"),
    lines: document.getElementById("lines"),
    overlay: document.getElementById("overlay"),
    overlayTitle: document.getElementById("overlayTitle"),
    overlaySubtitle: document.getElementById("overlaySubtitle"),
    btnStart: document.getElementById("btnStart"),
    btnPause: document.getElementById("btnPause"),
    btnRestart: document.getElementById("btnRestart"),
  };

  let cellEls = [];

  // Game state
  let board; // TOTAL_ROWS x COLS, holds type or null
  let active; // { type, rotation, x, y }
  let bag; // 7-bag for fair random order

  let status; // 'idle' | 'playing' | 'paused' | 'gameOver'
  let score;
  let level;
  let linesClearedTotal;

  let dropAccumulatorMs;
  let softDropping;

  function shuffle(arr) {
    // Fisher-Yates shuffle
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function resetBoard() {
    board = Array.from({ length: TOTAL_ROWS }, () => Array(COLS).fill(null));
  }

  function nextType() {
    if (!bag || bag.length === 0) bag = shuffle([...TYPES]);
    return bag.pop();
  }

  function spawnPiece() {
    const type = nextType();
    // x is relative to the 4x4 box. y includes hidden rows so the spawn can start "above" the visible area.
    active = { type, rotation: 0, x: 3, y: 0 };

    if (!canPlaceActive()) {
      setStatus("gameOver");
    }
  }

  function getActiveCells(piece = active) {
    const shape = SHAPES[piece.type][piece.rotation];
    return shape.map(([cx, cy]) => ({
      x: piece.x + cx,
      y: piece.y + cy,
    }));
  }

  function canPlace(piece) {
    const cells = getActiveCells(piece);
    for (const cell of cells) {
      if (cell.x < 0 || cell.x >= COLS) return false;
      if (cell.y < 0 || cell.y >= TOTAL_ROWS) return false;
      if (board[cell.y][cell.x] !== null) return false;
    }
    return true;
  }

  function canPlaceActive() {
    return canPlace(active);
  }

  function tryMove(dx, dy) {
    const candidate = { ...active, x: active.x + dx, y: active.y + dy };
    if (!canPlace(candidate)) return false;
    active = candidate;
    return true;
  }

  function tryRotate(dir) {
    const newRotation = (active.rotation + dir + 4) % 4;

    // Simple wall-kick attempts. This keeps rotation feeling standard without implementing full SRS tables.
    const kicks = [
      { dx: 0, dy: 0 },
      { dx: -1, dy: 0 },
      { dx: 1, dy: 0 },
      { dx: -2, dy: 0 },
      { dx: 2, dy: 0 },
      { dx: 0, dy: -1 },
      { dx: -1, dy: -1 },
      { dx: 1, dy: -1 },
      { dx: 0, dy: 1 },
    ];

    for (const k of kicks) {
      const candidate = { ...active, rotation: newRotation, x: active.x + k.dx, y: active.y + k.dy };
      if (canPlace(candidate)) {
        active = candidate;
        return true;
      }
    }
    return false;
  }

  function lockActive() {
    const cells = getActiveCells(active);
    for (const cell of cells) {
      // Only lock inside the board. (Should already be validated by canPlace.)
      if (cell.y >= 0 && cell.y < TOTAL_ROWS && cell.x >= 0 && cell.x < COLS) {
        board[cell.y][cell.x] = active.type;
      }
    }

    clearFullLines();
    spawnPiece();
  }

  function clearFullLines() {
    let cleared = 0;
    for (let r = TOTAL_ROWS - 1; r >= 0; r--) {
      if (board[r].every((cell) => cell !== null)) {
        board.splice(r, 1);
        board.unshift(Array(COLS).fill(null));
        cleared++;
        r++; // re-check same index after splice/unshift
      }
    }

    if (cleared > 0) {
      linesClearedTotal += cleared;
      score += (SCORE_PER_LINES[cleared] || 0) * level;

      const newLevel = Math.floor(linesClearedTotal / 10) + 1;
      if (newLevel !== level) level = newLevel;
    }
  }

  function hardDrop() {
    if (status !== "playing") return;
    let dist = 0;
    while (tryMove(0, 1)) dist++;
    score += dist * 2;
    lockActive();
  }

  function softStepDown() {
    // Returns true if we successfully moved, false if we locked.
    const moved = tryMove(0, 1);
    if (!moved) {
      lockActive();
      return false;
    }
    score += 1; // soft drop points
    return true;
  }

  function getDropIntervalMs() {
    // Start fairly slow, then accelerate with level.
    const base = 800;
    const speed = Math.pow(0.85, Math.max(0, level - 1));
    return Math.max(80, Math.floor(base * speed));
  }

  function setStatus(next) {
    status = next;
    if (status === "idle") {
      dom.overlay.classList.add("hidden");
    } else if (status === "playing") {
      dom.overlay.classList.add("hidden");
    } else if (status === "paused") {
      dom.overlayTitle.textContent = "Paused";
      dom.overlaySubtitle.textContent = "Press P to resume";
      dom.overlay.classList.remove("hidden");
    } else if (status === "gameOver") {
      dom.overlayTitle.textContent = "Game Over";
      dom.overlaySubtitle.textContent = "Press Enter to restart";
      dom.overlay.classList.remove("hidden");
    }
    dom.btnPause.textContent = status === "playing" ? "Pause" : "Resume";
  }

  function syncHud() {
    dom.score.textContent = String(score);
    dom.level.textContent = String(level);
    dom.lines.textContent = String(linesClearedTotal);
  }

  function buildGrid() {
    dom.board.innerHTML = "";
    dom.board.style.gridTemplateColumns = `repeat(${COLS}, var(--cell-size))`;
    dom.board.style.gridTemplateRows = `repeat(${VISIBLE_ROWS}, var(--cell-size))`;

    cellEls = Array.from({ length: VISIBLE_ROWS }, () => Array(COLS));
    for (let r = 0; r < VISIBLE_ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const el = document.createElement("div");
        el.className = "cell";
        dom.board.appendChild(el);
        cellEls[r][c] = el;
      }
    }
  }

  function render() {
    // Map active cells for quick lookup.
    const activeCells = new Map();
    if (status === "playing" && active) {
      for (const cell of getActiveCells(active)) {
        if (cell.y >= HIDDEN_ROWS && cell.y < TOTAL_ROWS) {
          activeCells.set(`${cell.y},${cell.x}`, active.type);
        }
      }
    }

    for (let vr = 0; vr < VISIBLE_ROWS; vr++) {
      const br = vr + HIDDEN_ROWS;
      for (let c = 0; c < COLS; c++) {
        const el = cellEls[vr][c];
        const lockedType = board[br][c];
        const activeType = activeCells.get(`${br},${c}`);
        const type = lockedType || activeType;

        el.className = "cell";
        if (type) {
          el.classList.add("occupied", `type-${type}`);
        }
      }
    }
  }

  function stepGravity() {
    if (status !== "playing") return;
    const moved = tryMove(0, 1);
    if (!moved) lockActive();
  }

  function tickFrame(nowMs) {
    if (!tickFrame.lastMs) tickFrame.lastMs = nowMs;
    const dt = nowMs - tickFrame.lastMs;
    tickFrame.lastMs = nowMs;

    if (status === "playing") {
      const baseInterval = getDropIntervalMs();
      const effectiveInterval = softDropping ? Math.floor(baseInterval / 15) : baseInterval;

      dropAccumulatorMs += dt;
      while (dropAccumulatorMs >= effectiveInterval) {
        dropAccumulatorMs -= effectiveInterval;
        if (softDropping) {
          // Soft-dropping via repeated steps for tighter control (and scoring).
          const stillPlayingBefore = status;
          softStepDown();
          if (stillPlayingBefore !== status) break;
        } else {
          stepGravity();
        }
        if (status !== "playing") break;
      }
    }

    render();
    requestAnimationFrame(tickFrame);
  }

  function startNewGame() {
    resetBoard();
    bag = [];
    score = 0;
    level = 1;
    linesClearedTotal = 0;
    dropAccumulatorMs = 0;
    softDropping = false;
    buildGrid();
    setStatus("playing");
    syncHud();
    spawnPiece();
    dom.board.focus();
    render();
  }

  function togglePause() {
    if (status === "playing") {
      setStatus("paused");
    } else if (status === "paused") {
      setStatus("playing");
      dom.board.focus();
    }
  }

  function onKeyDown(e) {
    const key = e.key;
    const code = e.code;

    const handled = [
      "ArrowLeft",
      "ArrowRight",
      "ArrowDown",
      "ArrowUp",
      "Space",
      "KeyX",
      "KeyZ",
      "KeyP",
      "Enter",
    ].includes(key) || ["KeyX", "KeyZ", "KeyP"].includes(code);

    if (!handled) return;

    // Prevent page scrolling for arrow/space keys.
    e.preventDefault();

    if (status === "idle") {
      if (key === "Enter") startNewGame();
      return;
    }

    if (key === "Enter" && status === "gameOver") {
      startNewGame();
      return;
    }

    if (key === "KeyP" || code === "KeyP") {
      togglePause();
      return;
    }

    if (status !== "playing") return;

    switch (key) {
      case "ArrowLeft":
        tryMove(-1, 0);
        break;
      case "ArrowRight":
        tryMove(1, 0);
        break;
      case "ArrowDown":
        softDropping = true;
        // Immediate responsiveness: step once right away.
        softStepDown();
        break;
      case "ArrowUp":
        tryRotate(1);
        break;
      case "Space":
        hardDrop();
        break;
      default:
        break;
    }

    if (code === "KeyX") tryRotate(1);
    if (code === "KeyZ") tryRotate(-1);
  }

  function onKeyUp(e) {
    if (e.key === "ArrowDown") softDropping = false;
  }

  function init() {
    buildGrid();

    status = "idle";
    score = 0;
    level = 1;
    linesClearedTotal = 0;
    dropAccumulatorMs = 0;
    softDropping = false;
    resetBoard();

    dom.overlay.classList.add("hidden");
    dom.btnPause.textContent = "Pause";
    syncHud();
    render();

    dom.btnStart.addEventListener("click", () => startNewGame());
    dom.btnPause.addEventListener("click", () => {
      if (status === "idle") return startNewGame();
      togglePause();
    });
    dom.btnRestart.addEventListener("click", () => startNewGame());

    // Keyboard input: keep it on the board so the game doesn't steal keys from the rest of the page unexpectedly.
    dom.board.addEventListener("keydown", onKeyDown);
    dom.board.addEventListener("keyup", onKeyUp);

    // Also capture when the user clicks/taps the board.
    dom.board.addEventListener("pointerdown", () => dom.board.focus());

    requestAnimationFrame(tickFrame);
  }

  document.addEventListener("DOMContentLoaded", init);
})();

