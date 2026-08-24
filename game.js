'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];
const MAX_HIGH_SCORES = 5;

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const highScoresListEl = document.getElementById('high-scores-list');

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;
let currentCombo = 0;
let maxCombo = 0;
let highScores = [];

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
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

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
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
    currentCombo++;
    if (currentCombo > maxCombo) maxCombo = currentCombo;
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  } else {
    currentCombo = 0;
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  clearLines();
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function loadHighScores() {
  const saved = localStorage.getItem('tetrisHighScores');
  if (saved) {
    try {
      highScores = JSON.parse(saved);
      // Ensure each entry has the required fields
      highScores = highScores.map(entry => ({
        name: entry.name || 'Anonymous',
        score: entry.score || 0,
        lines: entry.lines || 0,
        combo: entry.combo || 0
      }));
    } catch (e) {
      console.error('Failed to parse high scores', e);
      highScores = [];
    }
  } else {
    highScores = [];
  }
  updatePanelHighScores();
}

function saveHighScores() {
  localStorage.setItem('tetrisHighScores', JSON.stringify(highScores));
}

function addHighScore(name, score, lines, combo) {
  const newEntry = { name, score, lines, combo };
  // Add to the list
  highScores.push(newEntry);
  // Sort by score descending
  highScores.sort((a, b) => b.score - a.score);
  // Keep only top MAX_HIGH_SCORES
  if (highScores.length > MAX_HIGH_SCORES) {
    highScores.splice(MAX_HIGH_SCORES);
  }
  saveHighScores();
  updatePanelHighScores();
}

function isHighScore(score) {
  if (highScores.length < MAX_HIGH_SCORES) return true;
  return score > highScores[highScores.length - 1].score;
}

function updatePanelHighScores() {
  if (!highScoresListEl) return;
  highScoresListEl.innerHTML = '';
  if (highScores.length === 0) {
    highScoresListEl.textContent = 'No high scores yet';
    return;
  }
  const list = document.createElement('ol');
  list.style.fontSize = '0.9em';
  highScores.forEach((entry, index) => {
    const li = document.createElement('li');
    li.textContent = `${entry.name}: ${entry.score.toLocaleString()} (Lines: ${entry.lines}, Combo: ${entry.combo})`;
    list.appendChild(li);
  });
  highScoresListEl.appendChild(list);
}

function displayHighScoresInOverlay() {
  // Create overlay high scores container if it doesn't exist
  let overlayHighScores = document.getElementById('overlay-high-scores');
  if (!overlayHighScores) {
    overlayHighScores = document.createElement('div');
    overlayHighScores.id = 'overlay-high-scores';
    overlayHighScores.style.marginTop = '10px';
    overlay.appendChild(overlayHighScores);
  }
  overlayHighScores.innerHTML = '';
  if (highScores.length === 0) {
    overlayHighScores.textContent = 'No high scores yet';
    return;
  }
  const title = document.createElement('div');
  title.textContent = 'Top 5 Scores:';
  title.style.fontWeight = 'bold';
  title.style.marginBottom = '5px';
  overlayHighScores.appendChild(title);
  const list = document.createElement('ol');
  list.style.fontSize = '0.9em';
  highScores.forEach((entry, index) => {
    const li = document.createElement('li');
    li.textContent = `${entry.name}: ${entry.score.toLocaleString()} (Lines: ${entry.lines}, Combo: ${entry.combo})`;
    // Highlight if this is the current game's score (if applicable)
    if (!gameOver && score === entry.score && lines === entry.lines && maxCombo === entry.combo) {
      li.style.fontWeight = 'bold';
      li.style.color = '#ffd54f';
    }
    list.appendChild(li);
  });
  overlayHighScores.appendChild(list);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  // Ask for player name
  const name = prompt('¡Nuevo récord! Introduce tu nombre:', 'Anónimo');
  // Add to high scores if qualifies
  if (isHighScore(score)) {
    addHighScore(name || 'Anónimo', score, lines, maxCombo);
  }
  // Show high scores in overlay
  displayHighScoresInOverlay();
  overlay.classList.remove('hidden');
}

function togglePause() {
  if (gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    // Show high scores in pause overlay too
    displayHighScoresInOverlay();
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  currentCombo = 0;
  maxCombo = 0;
  next = randomPiece();
  loadHighScores();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);
resetRecordsBtn.addEventListener('click', () => {
  if (confirm('¿Estás seguro de que quieres reiniciar los récords?')) {
    highScores = [];
    saveHighScores();
    updatePanelHighScores();
    // Also update overlay if it's visible
    const overlayHighScores = document.getElementById('overlay-high-scores');
    if (overlayHighScores && !overlay.classList.contains('hidden')) {
      displayHighScoresInOverlay();
    }
  }
});

init();