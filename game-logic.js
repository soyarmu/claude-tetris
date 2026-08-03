'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1',
  '#ffd54f',
  '#ba68c8',
  '#81c784',
  '#e57373',
  '#7986cb',
  '#ffb74d',
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]],
  [[2,2],[2,2]],
  [[0,3,0],[3,3,3],[0,0,0]],
  [[0,4,4],[4,4,0],[0,0,0]],
  [[5,5,0],[0,5,5],[0,0,0]],
  [[6,0,0],[6,6,6],[0,0,0]],
  [[0,0,7],[7,7,7],[0,0,0]],
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const PIECE_TYPES = 7;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * PIECE_TYPES) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(board, shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate(board, piece) {
  const rotated = rotateCW(piece.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(board, rotated, piece.x + kick, piece.y)) {
      return { shape: rotated, x: piece.x + kick, y: piece.y };
    }
  }
  return null;
}

function merge(board, piece) {
  for (let r = 0; r < piece.shape.length; r++)
    for (let c = 0; c < piece.shape[r].length; c++)
      if (piece.shape[r][c])
        board[piece.y + r][piece.x + c] = piece.shape[r][c];
}

function clearLines(board, score, lines) {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    const newLines = lines + cleared;
    const level = Math.floor(newLines / 10) + 1;
    const points = (LINE_SCORES[cleared] || 0) * level;
    const newDropInterval = Math.max(100, 1000 - (level - 1) * 90);
    return { lines: newLines, score: score + points, level, dropInterval: newDropInterval, cleared };
  }
  const level = Math.floor(lines / 10) + 1;
  return { lines, score, level, dropInterval: Math.max(100, 1000 - (level - 1) * 90), cleared: 0 };
}

function ghostY(board, piece) {
  let gy = piece.y;
  while (!collide(board, piece.shape, piece.x, gy + 1)) gy++;
  return gy;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    COLS, ROWS, BLOCK, COLORS, PIECES, LINE_SCORES, PIECE_TYPES,
    createBoard, randomPiece, collide, rotateCW, tryRotate,
    merge, clearLines, ghostY,
  };
}