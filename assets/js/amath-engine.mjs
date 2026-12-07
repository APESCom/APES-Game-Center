/**
 * APES A-MATH BATTLE — deterministic rules engine.
 * Pure browser/server-compatible ES module. No wallet or network access.
 */

export const BOARD_SIZE = 15;
export const RACK_SIZE = 8;
export const CENTER = Object.freeze({ row: 7, col: 7 });

export const TILE_VALUES = Object.freeze({
  "0": 1, "1": 1, "2": 1, "3": 1, "4": 1,
  "5": 1, "6": 1, "7": 1, "8": 1, "9": 1,
  "+": 2, "-": 2, "×": 3, "÷": 3, "=": 2,
});

export const DEFAULT_TILE_DISTRIBUTION = Object.freeze([
  ...Array(5).fill("0"),
  ...Array(8).fill("1"),
  ...Array(7).fill("2"),
  ...Array(6).fill("3"),
  ...Array(6).fill("4"),
  ...Array(6).fill("5"),
  ...Array(5).fill("6"),
  ...Array(5).fill("7"),
  ...Array(5).fill("8"),
  ...Array(5).fill("9"),
  ...Array(7).fill("+"),
  ...Array(7).fill("-"),
  ...Array(6).fill("×"),
  ...Array(6).fill("÷"),
  ...Array(10).fill("="),
]);

const isDigit = (v) => /^[0-9]$/.test(v);
const isOperator = (v) => ["+", "-", "×", "÷"].includes(v);

export function tokenizeExpression(source) {
  if (typeof source !== "string" || !source.length || source.length > 80) {
    throw new Error("invalid_expression");
  }
  const compact = source.replace(/\s+/g, "");
  if (!compact || !/^[0-9+\-×÷=]+$/.test(compact)) {
    throw new Error("invalid_characters");
  }
  const equals = (compact.match(/=/g) || []).length;
  if (equals !== 1) throw new Error("exactly_one_equals_required");

  const parts = compact.split("=");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("incomplete_equation");
  }

  function parseSide(side) {
    const tokens = [];
    let i = 0;
    while (i < side.length) {
      if (!isDigit(side[i])) throw new Error("number_expected");
      const start = i;
      while (i < side.length && isDigit(side[i])) i++;
      const raw = side.slice(start, i);
      if (raw.length > 1 && raw[0] === "0") throw new Error("leading_zero");
      const value = Number(raw);
      if (!Number.isSafeInteger(value) || value > 1_000_000_000) {
        throw new Error("number_out_of_range");
      }
      tokens.push({ type: "number", value });
      if (i < side.length) {
        const op = side[i];
        if (!isOperator(op)) throw new Error("operator_expected");
        tokens.push({ type: "operator", value: op });
        i++;
        if (i >= side.length) throw new Error("incomplete_expression");
      }
    }
    if (!tokens.length || tokens[tokens.length - 1].type !== "number") {
      throw new Error("incomplete_expression");
    }
    return tokens;
  }

  return { left: parseSide(parts[0]), right: parseSide(parts[1]), normalized: compact };
}

export function evaluateTokens(tokens) {
  if (!Array.isArray(tokens) || !tokens.length || tokens.length % 2 === 0) {
    throw new Error("invalid_expression");
  }
  const values = [tokens[0].value];
  const lowOps = [];
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]?.value;
    const next = tokens[i + 1]?.value;
    if (!isOperator(op) || !Number.isSafeInteger(next)) throw new Error("invalid_expression");
    if (op === "×" || op === "÷") {
      const previous = values.pop();
      if (op === "÷" && next === 0) throw new Error("division_by_zero");
      const result = op === "×" ? previous * next : previous / next;
      if (!Number.isSafeInteger(result)) throw new Error("non_integer_result");
      if (!Number.isSafeInteger(result) || Math.abs(result) > 1_000_000_000) {
        throw new Error("result_out_of_range");
      }
      values.push(result);
    } else {
      lowOps.push(op);
      values.push(next);
    }
  }
  let result = values[0];
  for (let i = 0; i < lowOps.length; i++) {
    result = lowOps[i] === "+" ? result + values[i + 1] : result - values[i + 1];
    if (!Number.isSafeInteger(result) || Math.abs(result) > 1_000_000_000) {
      throw new Error("result_out_of_range");
    }
  }
  return result;
}

export function validateEquation(source) {
  try {
    const parsed = tokenizeExpression(source);
    const left = evaluateTokens(parsed.left);
    const right = evaluateTokens(parsed.right);
    return {
      valid: left === right,
      normalized: parsed.normalized,
      leftValue: left,
      rightValue: right,
      error: left === right ? null : "equation_not_equal",
    };
  } catch (error) {
    return {
      valid: false,
      normalized: typeof source === "string" ? source.replace(/\s+/g, "") : "",
      leftValue: null,
      rightValue: null,
      error: error instanceof Error ? error.message : "invalid_equation",
    };
  }
}

export function createEmptyBoard() {
  return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
}

export function getTileScore(value) {
  if (!Object.hasOwn(TILE_VALUES, value)) throw new Error("unknown_tile");
  return TILE_VALUES[value];
}

function boardCell(board, row, col) {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE
    ? board[row][col]
    : null;
}

function lineFrom(board, row, col, dr, dc) {
  let r = row;
  let c = col;
  while (boardCell(board, r - dr, c - dc) !== null) {
    r -= dr;
    c -= dc;
  }
  let text = "";
  const cells = [];
  while (boardCell(board, r, c) !== null) {
    text += board[r][c];
    cells.push({ row: r, col: c });
    r += dr;
    c += dc;
  }
  return { text, cells };
}

function hasAdjacentExisting(board, placements) {
  for (const p of placements) {
    for (const [dr, dc] of [[-1,0],[1,0],[0,-1],[0,1]]) {
      if (boardCell(board, p.row + dr, p.col + dc) !== null) return true;
    }
  }
  return false;
}

/**
 * Validates one straight-line placement and every completed equation crossing it.
 * Board cells store one-character tile strings. Existing cells may not be overwritten.
 */
export function validatePlacement(board, rack, placements) {
  if (!Array.isArray(board) || board.length !== BOARD_SIZE ||
      board.some((row) => !Array.isArray(row) || row.length !== BOARD_SIZE)) {
    return { valid: false, error: "invalid_board" };
  }
  if (!Array.isArray(rack) || !Array.isArray(placements) ||
      placements.length < 1 || placements.length > RACK_SIZE) {
    return { valid: false, error: "invalid_placement" };
  }

  const seen = new Set();
  const counts = new Map();
  for (const tile of rack) counts.set(tile, (counts.get(tile) || 0) + 1);
  const rows = new Set(placements.map((p) => p.row));
  const cols = new Set(placements.map((p) => p.col));
  if (rows.size !== 1 && cols.size !== 1) return { valid: false, error: "tiles_must_be_in_one_line" };

  for (const p of placements) {
    if (!Number.isInteger(p.row) || !Number.isInteger(p.col) ||
        p.row < 0 || p.row >= BOARD_SIZE || p.col < 0 || p.col >= BOARD_SIZE ||
        typeof p.value !== "string" || !Object.hasOwn(TILE_VALUES, p.value)) {
      return { valid: false, error: "invalid_tile" };
    }
    const key = p.row + ":" + p.col;
    if (seen.has(key)) return { valid: false, error: "duplicate_position" };
    seen.add(key);
    if (board[p.row][p.col] !== null) return { valid: false, error: "occupied_cell" };
    const count = counts.get(p.value) || 0;
    if (count < 1) return { valid: false, error: "tile_not_in_rack" };
    counts.set(p.value, count - 1);
  }

  const horizontal = rows.size === 1;
  const orderedPlacements = placements.slice().sort((a, b) => horizontal ? a.col - b.col : a.row - b.row);
  const primary = orderedPlacements.map((p) => horizontal ? p.col : p.row);
  for (let i = 1; i < primary.length; i++) {
    for (let n = primary[i - 1] + 1; n < primary[i]; n++) {
      const r = horizontal ? orderedPlacements[0].row : n;
      const c = horizontal ? n : orderedPlacements[0].col;
      if (boardCell(board, r, c) === null) {
        return {
          valid: false,
          error: "placement_has_gap",
          gap: { row: r, col: c },
          axis: horizontal ? "horizontal" : "vertical",
        };
      }
    }
  }

  const next = board.map((row) => row.slice());
  for (const p of placements) next[p.row][p.col] = p.value;

  const occupiedBefore = board.some((row) => row.some((cell) => cell !== null));
  if (!occupiedBefore) {
    if (!placements.some((p) => p.row === CENTER.row && p.col === CENTER.col)) {
      return { valid: false, error: "opening_move_must_cover_center" };
    }
  } else if (!hasAdjacentExisting(board, placements)) {
    let touchesThroughGap = false;
    for (const p of placements) {
      if (boardCell(board,p.row-1,p.col)!==null || boardCell(board,p.row+1,p.col)!==null ||
          boardCell(board,p.row,p.col-1)!==null || boardCell(board,p.row,p.col+1)!==null) {
        touchesThroughGap = true;
      }
    }
    if (!touchesThroughGap) return { valid: false, error: "move_must_connect_to_board" };
  }

  const equations = new Map();
  for (const p of placements) {
    for (const [dr, dc] of [[0,1],[1,0]]) {
      const line = lineFrom(next, p.row, p.col, dr, dc);
      if (line.cells.length > 1 && line.text.includes("=")) equations.set(dr + ":" + dc + ":" + line.cells[0].row + ":" + line.cells[0].col, line.text);
    }
  }
  if (equations.size === 0) return { valid: false, error: "move_must_form_equation" };
  const checked = [];
  for (const expression of equations.values()) {
    const result = validateEquation(expression);
    if (!result.valid) return { valid: false, error: result.error, equation: expression };
    checked.push(result);
  }

  const premiums = new Map();
  const mark = (type, positions) => positions.forEach(([r,c]) => premiums.set(r + ":" + c, type));
  mark("te",[[0,0],[0,7],[0,14],[7,0],[7,14],[14,0],[14,7],[14,14],[3,3],[3,11],[11,3],[11,11]]);
  mark("de",[[1,1],[1,13],[2,2],[2,12],[4,4],[4,10],[7,7],[10,4],[10,10],[12,2],[12,12],[13,1],[13,13]]);
  mark("tp",[[0,3],[0,11],[3,0],[3,14],[5,5],[5,9],[9,5],[9,9],[11,0],[11,14],[14,3],[14,11],[2,6],[2,8],[6,2],[6,12],[8,2],[8,12],[12,6],[12,8]]);
  mark("dp",[[0,5],[0,9],[1,6],[1,8],[2,4],[2,10],[3,6],[3,8],[4,2],[4,12],[5,0],[5,14],[6,1],[6,13],[8,1],[8,13],[9,0],[9,14],[10,2],[10,12],[11,6],[11,8],[12,4],[12,10],[13,6],[13,8],[14,5],[14,9]]);
  const newlyPlaced = new Set(placements.map(p => p.row + ":" + p.col));
  const equationScore = (cells) => {
    let subtotal = 0;
    let wordMultiplier = 1;
    for (const cell of cells) {
      let points = getTileScore(cell.value);
      const key = cell.row + ":" + cell.col;
      if (newlyPlaced.has(key)) {
        const premium = premiums.get(key);
        if (premium === "dp") points *= 2;
        if (premium === "tp") points *= 3;
        if (premium === "de") wordMultiplier *= 2;
        if (premium === "te") wordMultiplier *= 3;
      }
      subtotal += points;
    }
    return subtotal * wordMultiplier;
  };
  const scoreLines = new Map();
  for (const p of placements) {
    for (const [dr,dc] of [[0,1],[1,0]]) {
      const line = lineFrom(next,p.row,p.col,dr,dc);
      if (line.cells.length > 1 && line.text.includes("=")) {
        const key = dr + ":" + dc + ":" + line.cells[0].row + ":" + line.cells[0].col;
        scoreLines.set(key,line.cells.map(cell => ({...cell,value:next[cell.row][cell.col]})));
      }
    }
  }
  const score = [...scoreLines.values()].reduce((sum,cells) => sum + equationScore(cells),0);
  return { valid: true, board: next, equations: checked, score };
}

/** Returns a shuffled, independent tile bag. Pass rng for deterministic tests. */
export function createTileBag(rng = Math.random) {
  const bag = [...DEFAULT_TILE_DISTRIBUTION];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

/** Draws up to count tiles from the front of a bag; does not mutate inputs. */
export function drawTiles(bag, count) {
  if (!Array.isArray(bag) || !Number.isInteger(count) || count < 0) {
    throw new Error("invalid_draw_request");
  }
  return {
    drawn: bag.slice(0, count),
    remaining: bag.slice(count),
  };
}
