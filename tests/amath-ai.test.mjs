import test from "node:test";
import assert from "node:assert/strict";
import { createEmptyBoard, CENTER, validatePlacement } from "../assets/js/amath-engine.mjs";
import { findAIMove } from "../assets/js/amath-ai.mjs";

test("AI finds a legal opening move through the center", () => {
  const board = createEmptyBoard();
  const rack = ["1", "+", "1", "=", "2", "0", "3", "4"];
  const move = findAIMove(board, rack, "expert", () => 0);
  assert.ok(move);
  assert.ok(move.placements.some(tile => tile.row === CENTER.row && tile.col === CENTER.col));
  assert.equal(validatePlacement(board, rack, move.placements).valid, true);
});

test("AI can connect a new equation to an existing equation", () => {
  const board = createEmptyBoard();
  for (const [index, value] of [..."1+1=2"].entries()) board[7][5 + index] = value;
  const rack = ["+", "2", "=", "3", "4", "5", "6", "7"];
  const move = findAIMove(board, rack, "expert", () => 0);
  assert.ok(move);
  assert.equal(validatePlacement(board, rack, move.placements).valid, true);
  assert.ok(move.placements.some(tile => tile.row === 7 || tile.col === 5));
});

test("AI does not invent a move when the rack cannot form an equation", () => {
  assert.equal(findAIMove(createEmptyBoard(), ["1","2","3","4","5","6","7","8"], "expert"), null);
});

for (const difficulty of ["beginner", "intermediate", "advanced", "expert"]) {
  test("AI " + difficulty + " returns a legal move", () => {
    const board = createEmptyBoard();
    const rack = ["1", "+", "1", "=", "2", "0", "3", "4"];
    const move = findAIMove(board, rack, difficulty, () => 0.37);
    assert.ok(move);
    assert.equal(validatePlacement(board, rack, move.placements).valid, true);
  });
}
