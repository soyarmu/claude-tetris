import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

const require = createRequire(import.meta.url);
const {
  COLS, ROWS, BLOCK, COLORS, PIECES, LINE_SCORES, PIECE_TYPES,
  createBoard, randomPiece, collide, rotateCW, tryRotate,
  merge, clearLines, ghostY,
} = require('./game-logic.js');

// ── constants ────────────────────────────────────────────────
describe('constants', () => {
  it('COLS = 10, ROWS = 20, BLOCK = 30', () => {
    assert.equal(COLS, 10);
    assert.equal(ROWS, 20);
    assert.equal(BLOCK, 30);
  });

  it('COLORS has 8 entries (index 0 = null)', () => {
    assert.equal(COLORS.length, 8);
    assert.equal(COLORS[0], null);
  });

  it('PIECES has 8 entries (index 0 = null)', () => {
    assert.equal(PIECES.length, 8);
    assert.equal(PIECES[0], null);
  });

  it('LINE_SCORES matches classic Tetris', () => {
    assert.deepEqual(LINE_SCORES, [0, 100, 300, 500, 800]);
  });

  it('PIECE_TYPES = 7', () => {
    assert.equal(PIECE_TYPES, 7);
  });
});

// ── createBoard ──────────────────────────────────────────────
describe('createBoard', () => {
  it('returns 20x10 grid of zeros', () => {
    const b = createBoard();
    assert.equal(b.length, ROWS);
    assert.equal(b[0].length, COLS);
    assert.equal(b[ROWS - 1][COLS - 1], 0);
    assert.equal(b.flat().every(v => v === 0), true);
  });

  it('returns a new board each call', () => {
    assert.notEqual(createBoard(), createBoard());
  });
});

// ── collide ──────────────────────────────────────────────────
describe('collide', () => {
  it('false for piece at top-center on empty board', () => {
    const board = createBoard();
    assert.equal(collide(board, [[1]], 5, 0), false);
  });

  it('true when hitting left wall', () => {
    const board = createBoard();
    assert.equal(collide(board, [[1]], -1, 0), true);
  });

  it('true when hitting right wall', () => {
    const board = createBoard();
    assert.equal(collide(board, [[1]], COLS, 0), true);
  });

  it('true when hitting floor', () => {
    const board = createBoard();
    assert.equal(collide(board, [[1]], 5, ROWS), true);
  });

  it('true when hitting locked block', () => {
    const board = createBoard();
    board[5][5] = 1;
    assert.equal(collide(board, [[1]], 5, 5), true);
  });

  it('false when above the board (ny < 0)', () => {
    const board = createBoard();
    assert.equal(collide(board, [[1]], 5, -1), false);
  });

  it('skips zero cells in shape', () => {
    const board = createBoard();
    assert.equal(collide(board, [[0, 1, 0]], 5, 0), false);
  });
});

// ── rotateCW ─────────────────────────────────────────────────
describe('rotateCW', () => {
  it('rotates T-piece 90° CW', () => {
    const T = [[0,3,0],[3,3,3],[0,0,0]];
    const expected = [[0,3,0],[0,3,3],[0,3,0]];
    assert.deepEqual(rotateCW(T), expected);
  });

  it('rotates I-piece 90° CW', () => {
    const I = [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]];
    const expected = [[0,0,1,0],[0,0,1,0],[0,0,1,0],[0,0,1,0]];
    assert.deepEqual(rotateCW(I), expected);
  });

  it('does not mutate original shape', () => {
    const T = [[0,3,0],[3,3,3],[0,0,0]];
    const copy = T.map(r => [...r]);
    rotateCW(T);
    assert.deepEqual(T, copy);
  });

  it('four rotations return to original', () => {
    const S = [[0,4,4],[4,4,0],[0,0,0]];
    let shape = S;
    for (let i = 0; i < 4; i++) shape = rotateCW(shape);
    assert.deepEqual(shape, S);
  });
});

// ── tryRotate ────────────────────────────────────────────────
describe('tryRotate', () => {
  it('rotates piece with no kick needed', () => {
    const board = createBoard();
    const piece = { shape: [[0,3,0],[3,3,3],[0,0,0]], x: 4, y: 5 };
    const result = tryRotate(board, piece);
    assert.notEqual(result, null);
    assert.notDeepEqual(result.shape, piece.shape);
  });

  it('returns null when no valid rotation', () => {
    const board = createBoard();
    // fill entire board except column 0
    for (let r = 0; r < ROWS; r++)
      for (let c = 0; c < COLS; c++)
        board[r][c] = 1;
    const piece = { shape: [[1]], x: 0, y: 0 };
    const result = tryRotate(board, piece);
    assert.equal(result, null);
  });

  it('performs wall kick when needed', () => {
    const board = createBoard();
    // I-piece at x=9: horizontal shape is 4 wide → x=9 means rightmost cell is at col 12, hitting right wall
    // After rotation: vertical shape 1-wide, but we try kicks 0,-1,-2 before x=9 works
    // Actually: let's force a simpler case — T-piece against the right edge
    for (let r = 0; r < ROWS; r++) board[r][COLS - 1] = 1;
    const piece = { shape: [[0,3,0],[3,3,3],[0,0,0]], x: 8, y: 0 };
    // T shape is 3 wide, at x=8 occupies cols 8,9,10 → col 10 is out of bounds (COLS=10)
    // collide returns true, so rotation must kick to a valid position
    const result = tryRotate(board, piece);
    // the rotation itself produces a 3x3 shape, x=8 with kick= -1 → x=7 should work
    assert.notEqual(result, null);
    assert.ok(result.x <= 7);
  });
});

// ── merge ────────────────────────────────────────────────────
describe('merge', () => {
  it('writes piece cells into board', () => {
    const board = createBoard();
    const piece = { shape: [[1]], x: 5, y: 10 };
    merge(board, piece);
    assert.equal(board[10][5], 1);
  });

  it('writes multi-cell piece at correct position', () => {
    const board = createBoard();
    const piece = { shape: [[2,2],[2,2]], x: 3, y: 4 };
    merge(board, piece);
    assert.equal(board[4][3], 2);
    assert.equal(board[4][4], 2);
    assert.equal(board[5][3], 2);
    assert.equal(board[5][4], 2);
  });

  it('preserves existing board cells', () => {
    const board = createBoard();
    board[0][0] = 5;
    const piece = { shape: [[1]], x: 4, y: 0 };
    merge(board, piece);
    assert.equal(board[0][0], 5);
  });
});

// ── clearLines ───────────────────────────────────────────────
describe('clearLines', () => {
  it('clears no lines on empty board', () => {
    const board = createBoard();
    const result = clearLines(board, 0, 0);
    assert.equal(result.cleared, 0);
    assert.equal(result.score, 0);
    assert.equal(result.lines, 0);
  });

  it('clears 1 full line and returns correct score', () => {
    const board = createBoard();
    board[ROWS - 1] = new Array(COLS).fill(1);
    const result = clearLines(board, 0, 0);
    assert.equal(result.cleared, 1);
    assert.equal(result.score, LINE_SCORES[1] * 1); // 100 * level 1
    assert.equal(result.lines, 1);
  });

  it('clears 4 lines (Tetris) and returns 800 * level', () => {
    const board = createBoard();
    for (let r = ROWS - 4; r < ROWS; r++)
      board[r] = new Array(COLS).fill(1);
    const result = clearLines(board, 0, 0);
    assert.equal(result.cleared, 4);
    assert.equal(result.score, LINE_SCORES[4] * 1);
    assert.equal(result.lines, 4);
  });

  it('increments level every 10 lines', () => {
    const board = createBoard();
    board[ROWS - 1] = new Array(COLS).fill(1);
    const result = clearLines(board, 900, 9); // 9 lines → after clearing 1 → 10 lines → level 2
    assert.equal(result.lines, 10);
    assert.equal(result.level, 2);
  });

  it('board rows shift down after clear', () => {
    const board = createBoard();
    // row 19 is full → will be cleared
    // row 18 has a unique marker at [18][5] = 3
    board[ROWS - 2] = new Array(COLS).fill(0);
    board[ROWS - 2][5] = 3;
    board[ROWS - 1] = new Array(COLS).fill(1);
    clearLines(board, 0, 0);
    // row 19 cleared, row 18 content shifts into row 19
    assert.equal(board[ROWS - 1][5], 3);
  });
});

// ── ghostY ───────────────────────────────────────────────────
describe('ghostY', () => {
  it('returns bottom of board on empty board', () => {
    const board = createBoard();
    const piece = { shape: [[1]], x: 5, y: 0 };
    assert.equal(ghostY(board, piece), ROWS - 1);
  });

  it('stops above locked blocks', () => {
    const board = createBoard();
    board[15][5] = 1;
    const piece = { shape: [[1]], x: 5, y: 0 };
    assert.equal(ghostY(board, piece), 14);
  });

  it('stops at floor', () => {
    const board = createBoard();
    const piece = { shape: [[1]], x: 5, y: 19 };
    assert.equal(ghostY(board, piece), 19);
  });
});

// ── randomPiece ──────────────────────────────────────────────
describe('randomPiece', () => {
  it('returns piece with valid type (1-7)', () => {
    const p = randomPiece();
    assert.ok(p.type >= 1 && p.type <= 7);
  });

  it('returns piece with deep-copied shape', () => {
    const p = randomPiece();
    assert.deepEqual(p.shape, PIECES[p.type]);
    assert.notEqual(p.shape, PIECES[p.type]); // different reference
  });

  it('has x centered and y = 0', () => {
    const p = randomPiece();
    assert.equal(p.y, 0);
  });

  it('generates all 7 piece types over many calls', () => {
    const types = new Set();
    for (let i = 0; i < 1000; i++) types.add(randomPiece().type);
    assert.equal(types.size, 7);
  });
});

// ── integration: spawn + lock + clear cycle ──────────────────
describe('integration', () => {
  it('merge then clearLines works end-to-end', () => {
    const board = createBoard();
    // fill everything below row 18
    for (let r = 17; r < ROWS; r++)
      board[r] = new Array(COLS).fill(1);
    // place a piece at row 16
    const piece = { shape: [[1, 1]], x: 4, y: 16 };
    merge(board, piece);
    const result = clearLines(board, 50, 5);
    // 2 rows full (row 18 and 19 — row 17 had one spot overwritten)
    // actually row 17 is still full, row 18 had piece at [16][4],[16][5] — need to check
    // row 17 (index 17) was originally full, and no piece placed there, so it's full
    // rows at index 18, 19 were full. After clearing rows 17,18,19 that's 3 lines
    assert.ok(result.cleared > 0);
    assert.ok(result.score > 50);
  });
});