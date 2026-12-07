import test from "node:test";
import assert from "node:assert/strict";
import {
  validateEquation, tokenizeExpression, evaluateTokens,
  createEmptyBoard, validatePlacement, DEFAULT_TILE_DISTRIBUTION, createTileBag, drawTiles,
} from "../assets/js/amath-engine.mjs";

test("validates basic arithmetic equations", () => {
  assert.equal(validateEquation("2+3=5").valid, true);
  assert.equal(validateEquation("8÷2=4").valid, true);
  assert.equal(validateEquation("2+3×4=14").valid, true);
  assert.equal(validateEquation("9-2×3=3").valid, true);
});

test("rejects invalid equations and malformed expressions", () => {
  assert.equal(validateEquation("2+3=6").error, "equation_not_equal");
  assert.equal(validateEquation("1=1=1").error, "exactly_one_equals_required");
  assert.equal(validateEquation("01+2=3").error, "leading_zero");
  assert.equal(validateEquation("4÷0=1").error, "division_by_zero");
  assert.equal(validateEquation("5÷2=2").error, "non_integer_result");
  assert.equal(validateEquation("2+=2").valid, false);
  assert.equal(validateEquation("2^3=8").valid, false);
});

test("uses standard multiplication precedence", () => {
  const parsed = tokenizeExpression("3+4×2=11");
  assert.equal(evaluateTokens(parsed.left), 11);
});

test("creates a 15 by 15 empty board", () => {
  const board = createEmptyBoard();
  assert.equal(board.length, 15);
  assert.equal(board.every((row) => row.length === 15 && row.every((v) => v === null)), true);
});

test("accepts an opening equation through the center", () => {
  const board = createEmptyBoard();
  const placements = [
    { row: 7, col: 5, value: "2" },
    { row: 7, col: 6, value: "+" },
    { row: 7, col: 7, value: "3" },
    { row: 7, col: 8, value: "=" },
    { row: 7, col: 9, value: "5" },
  ];
  const result = validatePlacement(board, ["2","+","3","=","5"], placements);
  assert.equal(result.valid, true);
  assert.equal(result.equations[0].normalized, "2+3=5");
});

test("rejects disconnected, invalid and unavailable tile placements", () => {
  const board = createEmptyBoard();
  assert.equal(validatePlacement(board, ["2","+","3","=","5"], [
    { row: 6, col: 5, value: "2" },
    { row: 6, col: 6, value: "+" },
    { row: 6, col: 7, value: "3" },
    { row: 6, col: 8, value: "=" },
    { row: 6, col: 9, value: "5" },
  ]).error, "opening_move_must_cover_center");
  assert.equal(validatePlacement(board, ["2","+","3","=","5"], [
    { row: 7, col: 5, value: "2" },
    { row: 7, col: 6, value: "+" },
    { row: 7, col: 7, value: "3" },
    { row: 7, col: 8, value: "=" },
    { row: 7, col: 9, value: "9" },
  ]).error, "tile_not_in_rack");
});

test("tile distribution contains only supported tiles", () => {
  assert.equal(DEFAULT_TILE_DISTRIBUTION.length > 0, true);
  assert.equal(DEFAULT_TILE_DISTRIBUTION.every((tile) => /^[0-9+\-×÷=]$/.test(tile)), true);
});

test("creates and draws a shuffled tile bag without mutating the source", () => {
  const bag = createTileBag(() => 0.5);
  assert.equal(bag.length, DEFAULT_TILE_DISTRIBUTION.length);
  const result = drawTiles(bag, 8);
  assert.equal(result.drawn.length, 8);
  assert.equal(result.remaining.length, bag.length - 8);
  assert.equal(bag.length, DEFAULT_TILE_DISTRIBUTION.length);
});
