import {
  BOARD_SIZE, RACK_SIZE, CENTER, validatePlacement
} from "./amath-engine.mjs";

const DIRECTIONS = [[0,1],[1,0]];

export const AI_EQUATIONS = (() => {
  const set = new Set();
  for (let a = 0; a <= 9; a++) for (let b = 0; b <= 9; b++) {
    set.add(a + "+" + b + "=" + (a + b));
    if (a >= b) set.add(a + "-" + b + "=" + (a - b));
    set.add(a + "×" + b + "=" + (a * b));
    if (b !== 0 && a % b === 0) set.add(a + "÷" + b + "=" + (a / b));
  }
  return Object.freeze([...set].filter(item => item.length <= RACK_SIZE));
})();

function hasTiles(rack, needed) {
  const available = new Map();
  for (const tile of rack) available.set(tile, (available.get(tile) || 0) + 1);
  for (const tile of needed) {
    const count = available.get(tile) || 0;
    if (!count) return false;
    available.set(tile, count - 1);
  }
  return true;
}

function randomIndex(rng, length) {
  const value = Number(rng());
  if (!Number.isFinite(value) || value < 0 || value >= 1) return 0;
  return Math.floor(value * length);
}

/**
 * Finds a legal A-Math practice move.
 * The first move covers the center. Later moves cross at least one existing tile.
 * AI difficulty changes candidate selection, never the legality rules.
 */
export function findAIMove(board, rack, difficulty = "intermediate", rng = Math.random) {
  if (!Array.isArray(board) || board.length !== BOARD_SIZE ||
      !Array.isArray(rack) || rack.length > RACK_SIZE) return null;

  const occupied = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    if (!Array.isArray(board[row]) || board[row].length !== BOARD_SIZE) return null;
    for (let col = 0; col < BOARD_SIZE; col++) {
      if (board[row][col] !== null) occupied.push({ row, col, value: board[row][col] });
    }
  }

  const moves = new Map();
  const consider = placements => {
    const result = validatePlacement(board, rack, placements);
    if (!result.valid) return;
    const key = placements.map(p => p.row + ":" + p.col + ":" + p.value).sort().join("|");
    if (!moves.has(key)) moves.set(key, { placements, result });
  };

  for (const equation of AI_EQUATIONS) {
    const chars = [...equation];
    if (!occupied.length) {
      if (!hasTiles(rack, chars)) continue;
      for (const [dr, dc] of DIRECTIONS) for (let i = 0; i < chars.length; i++) {
        const startRow = CENTER.row - dr * i;
        const startCol = CENTER.col - dc * i;
        const placements = [];
        let fits = true;
        for (let k = 0; k < chars.length; k++) {
          const row = startRow + dr * k;
          const col = startCol + dc * k;
          if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) {
            fits = false;
            break;
          }
          placements.push({ row, col, value: chars[k] });
        }
        if (fits) consider(placements);
      }
      continue;
    }

    for (const anchor of occupied) {
      for (let i = 0; i < chars.length; i++) {
        if (chars[i] !== anchor.value) continue;
        for (const [dr, dc] of DIRECTIONS) {
          const startRow = anchor.row - dr * i;
          const startCol = anchor.col - dc * i;
          const endRow = startRow + dr * (chars.length - 1);
          const endCol = startCol + dc * (chars.length - 1);
          if (startRow < 0 || startCol < 0 || endRow >= BOARD_SIZE || endCol >= BOARD_SIZE) continue;

          const placements = [];
          const needed = [];
          let fits = true;
          for (let k = 0; k < chars.length; k++) {
            const row = startRow + dr * k;
            const col = startCol + dc * k;
            const existing = board[row][col];
            if (existing !== null) {
              if (existing !== chars[k]) { fits = false; break; }
            } else {
              placements.push({ row, col, value: chars[k] });
              needed.push(chars[k]);
            }
          }
          if (fits && placements.length > 0 && placements.length <= RACK_SIZE && hasTiles(rack, needed)) {
            consider(placements);
          }
        }
      }
    }
  }

  if (!moves.size) return null;
  const ranked = [...moves.values()].sort((a, b) => b.result.score - a.result.score);
  let pool;
  if (difficulty === "beginner") {
    pool = ranked.slice(Math.max(0, Math.floor(ranked.length * 0.55)));
  } else if (difficulty === "intermediate") {
    pool = ranked.slice(0, Math.max(1, Math.ceil(ranked.length * 0.6)));
  } else if (difficulty === "advanced") {
    pool = ranked.slice(0, Math.min(5, ranked.length));
  } else {
    return ranked[0];
  }
  return pool[randomIndex(rng, pool.length)];
}
