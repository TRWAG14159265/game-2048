/* Neon 2048 — Silky Slide Animations, Merge Particles, Undo Stack & Auto-Save for iPhone Touch */

(() => {
  const N = 4;
  const ANIM_MS = 115;
  const MAX_UNDOS = 5;
  const STORAGE_STATE = 'neon_2048_state_v1';
  const STORAGE_BEST = 'neon_2048_best_v1';

  // Vivid Neon Gradient Palette per Tile Value
  const TILE_PALETTE = {
    2:    { bg1: '#3b3275', bg2: '#231c4f', fg: '#e2e8f0', glow: 'rgba(129,140,248,0.28)' },
    4:    { bg1: '#2563eb', bg2: '#1d4ed8', fg: '#ffffff', glow: 'rgba(59,130,246,0.42)' },
    8:    { bg1: '#06b6d4', bg2: '#0e7490', fg: '#ffffff', glow: 'rgba(6,182,212,0.5)' },
    16:   { bg1: '#10b981', bg2: '#047857', fg: '#ffffff', glow: 'rgba(16,185,129,0.52)' },
    32:   { bg1: '#84cc16', bg2: '#4d7c0f', fg: '#0f172a', glow: 'rgba(132,204,22,0.52)' },
    64:   { bg1: '#f59e0b', bg2: '#b45309', fg: '#ffffff', glow: 'rgba(245,158,11,0.56)' },
    128:  { bg1: '#f97316', bg2: '#c2410c', fg: '#ffffff', glow: 'rgba(249,115,22,0.62)' },
    256:  { bg1: '#f43f5e', bg2: '#be123c', fg: '#ffffff', glow: 'rgba(244,63,94,0.66)' },
    512:  { bg1: '#ec4899', bg2: '#9d174d', fg: '#ffffff', glow: 'rgba(236,72,153,0.7)' },
    1024: { bg1: '#a855f7', bg2: '#6b21a8', fg: '#ffffff', glow: 'rgba(168,85,247,0.75)' },
    2048: { bg1: '#fde047', bg2: '#ea580c', fg: '#ffffff', glow: 'rgba(253,224,71,0.9)' },
    4096: { bg1: '#67e8f9', bg2: '#ec4899', fg: '#ffffff', glow: 'rgba(103,232,249,0.95)' }
  };

  function getPalette(val) {
    return TILE_PALETTE[val] || TILE_PALETTE[4096];
  }

  // DOM
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const boardFrame = document.getElementById('boardFrame');
  const calloutLayer = document.getElementById('calloutLayer');

  const scoreVal = document.getElementById('scoreVal');
  const maxTileVal = document.getElementById('maxTileVal');
  const bestVal = document.getElementById('bestVal');
  const undoLeftEl = document.getElementById('undoLeft');

  const overlay = document.getElementById('overlay');
  const overlayEmoji = document.getElementById('overlayEmoji');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const resScore = document.getElementById('resScore');
  const resMax = document.getElementById('resMax');
  const resBest = document.getElementById('resBest');

  const btnContinue = document.getElementById('btnContinue');
  const btnNewGame = document.getElementById('btnNewGame');
  const btnMusic = document.getElementById('btnMusic');
  const btnSound = document.getElementById('btnSound');
  const btnRestart = document.getElementById('btnRestart');
  const btnUndo = document.getElementById('btnUndo');

  const audio = new window.Audio2048();

  let boardPx = 380;
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const css = Math.max(240, Math.floor(Math.min(rect.width, rect.height)));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(css * dpr);
    canvas.height = Math.round(css * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    boardPx = css;
  }

  // Game State
  let grid = []; // 4x4 numbers (0 = empty)
  let score = 0;
  let bestScore = Number(localStorage.getItem(STORAGE_BEST) || 0);
  let won2048 = false;
  let gameOver = false;
  let overlayOpen = false;
  let undosRemaining = MAX_UNDOS;
  let history = []; // [{ grid, score }]

  // Animation Objects
  let animProgress = 1; // 0..1
  let movingTiles = []; // { val, fromR, fromC, toR, toC }
  let mergedCells = []; // { r, c, val }
  let spawnedCell = null; // { r, c, val }
  let particles = [];
  let popups = [];

  // Touch Swipe Tracking
  let swipeStart = null;

  function syncAudioButtons() {
    btnMusic.classList.toggle('active', audio.musicEnabled);
    btnMusic.classList.toggle('muted', !audio.musicEnabled);
    btnSound.textContent = audio.sfxEnabled ? '🔊' : '🔇';
    btnSound.classList.toggle('active', audio.sfxEnabled);
    btnSound.classList.toggle('muted', !audio.sfxEnabled);
  }

  function cloneGrid(g) {
    return g.map((row) => row.slice());
  }

  function getMaxTile() {
    let m = 2;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c] > m) m = grid[r][c];
      }
    }
    return m;
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_STATE, JSON.stringify({
        grid,
        score,
        won2048,
        undosRemaining
      }));
      localStorage.setItem(STORAGE_BEST, String(bestScore));
    } catch (_) {}
  }

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_STATE);
      if (!raw) return false;
      const data = JSON.parse(raw);
      if (Array.isArray(data.grid) && data.grid.length === N) {
        grid = data.grid;
        score = Number(data.score || 0);
        won2048 = Boolean(data.won2048);
        undosRemaining = typeof data.undosRemaining === 'number' ? data.undosRemaining : MAX_UNDOS;
        gameOver = !hasAnyMove();
        return true;
      }
    } catch (_) {}
    return false;
  }

  function updateHUD() {
    scoreVal.textContent = score.toLocaleString();
    const maxT = getMaxTile();
    maxTileVal.textContent = maxT;
    if (score > bestScore) bestScore = score;
    bestVal.textContent = bestScore.toLocaleString();
    undoLeftEl.textContent = undosRemaining;
    btnUndo.disabled = history.length === 0 || undosRemaining <= 0;
  }

  function showCallout(text, color = '#fde047') {
    const el = document.createElement('div');
    el.className = 'callout';
    el.textContent = text;
    el.style.color = color;
    calloutLayer.appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  function spawnRandomTile() {
    const empty = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        if (grid[r][c] === 0) empty.push({ r, c });
      }
    }
    if (empty.length === 0) return null;
    const pick = empty[Math.floor(Math.random() * empty.length)];
    const val = Math.random() < 0.9 ? 2 : 4;
    grid[pick.r][pick.c] = val;
    return { r: pick.r, c: pick.c, val };
  }

  function hasAnyMove() {
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const v = grid[r][c];
        if (v === 0) return true;
        if (c < N - 1 && grid[r][c + 1] === v) return true;
        if (r < N - 1 && grid[r + 1][c] === v) return true;
      }
    }
    return false;
  }

  function newGame() {
    grid = Array.from({ length: N }, () => Array(N).fill(0));
    score = 0;
    won2048 = false;
    gameOver = false;
    overlayOpen = false;
    undosRemaining = MAX_UNDOS;
    history = [];
    movingTiles = [];
    mergedCells = [];
    particles = [];
    popups = [];
    animProgress = 1;

    spawnRandomTile();
    spawnedCell = spawnRandomTile();
    overlay.classList.remove('visible');
    updateHUD();
    saveProgress();
  }

  function openOverlay(isWin) {
    overlayOpen = true;
    overlayEmoji.textContent = isWin ? '🏆✨' : '💫';
    overlayTitle.textContent = isWin ? '達成 2048！' : '無法再移動了';
    overlayDesc.textContent = isWin
      ? '恭喜合成 2048！你可以繼續挑戰 4096，或開新局。'
      : '棋盤已滿且沒有可合併的相鄰方塊，再挑戰更高分吧！';
    resScore.textContent = score.toLocaleString();
    resMax.textContent = getMaxTile();
    resBest.textContent = bestScore.toLocaleString();
    btnContinue.classList.toggle('hidden', !isWin);
    overlay.classList.add('visible');
  }

  function cellCenterPx(r, c) {
    const pad = Math.round(boardPx * 0.032);
    const gap = Math.round(boardPx * 0.028);
    const tileSz = (boardPx - pad * 2 - gap * (N - 1)) / N;
    return {
      x: pad + c * (tileSz + gap) + tileSz / 2,
      y: pad + r * (tileSz + gap) + tileSz / 2,
      size: tileSz,
      pad,
      gap
    };
  }

  function spawnMergeParticles(r, c, val) {
    const { x, y } = cellCenterPx(r, c);
    const pal = getPalette(val);
    const count = val >= 256 ? 16 : 9;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 65 + Math.random() * 140;
      particles.push({
        x, y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 3 + Math.random() * 4,
        color: i % 2 === 0 ? '#ffffff' : pal.bg1,
        life: 1
      });
    }
  }

  // Move in direction: 'left' | 'right' | 'up' | 'down'
  function move(dir) {
    if (overlayOpen || gameOver) return;
    audio.unlock();

    const prevGrid = cloneGrid(grid);
    const prevScore = score;
    const nextGrid = Array.from({ length: N }, () => Array(N).fill(0));
    const moves = [];
    const merges = [];
    let gained = 0;
    let maxMergedVal = 0;
    let moved = false;

    const getLineCoords = (i) => {
      const coords = [];
      for (let j = 0; j < N; j++) {
        if (dir === 'left') coords.push([i, j]);
        else if (dir === 'right') coords.push([i, N - 1 - j]);
        else if (dir === 'up') coords.push([j, i]);
        else coords.push([N - 1 - j, i]);
      }
      return coords;
    };

    for (let line = 0; line < N; line++) {
      const coords = getLineCoords(line);
      const nonEmpty = [];
      for (let j = 0; j < N; j++) {
        const [r, c] = coords[j];
        if (grid[r][c] !== 0) nonEmpty.push({ r, c, val: grid[r][c] });
      }

      let targetIdx = 0;
      let k = 0;
      while (k < nonEmpty.length) {
        const [tr, tc] = coords[targetIdx];
        if (k + 1 < nonEmpty.length && nonEmpty[k].val === nonEmpty[k + 1].val) {
          const newVal = nonEmpty[k].val * 2;
          nextGrid[tr][tc] = newVal;
          moves.push({ val: nonEmpty[k].val, fromR: nonEmpty[k].r, fromC: nonEmpty[k].c, toR: tr, toC: tc });
          moves.push({ val: nonEmpty[k + 1].val, fromR: nonEmpty[k + 1].r, fromC: nonEmpty[k + 1].c, toR: tr, toC: tc });
          merges.push({ r: tr, c: tc, val: newVal });
          gained += newVal;
          if (newVal > maxMergedVal) maxMergedVal = newVal;
          moved = true;
          k += 2;
          targetIdx++;
        } else {
          const item = nonEmpty[k];
          nextGrid[tr][tc] = item.val;
          moves.push({ val: item.val, fromR: item.r, fromC: item.c, toR: tr, toC: tc });
          if (item.r !== tr || item.c !== tc) moved = true;
          k += 1;
          targetIdx++;
        }
      }
    }

    if (!moved) return;

    // Push undo snapshot (keep last 5)
    history.push({ grid: prevGrid, score: prevScore });
    if (history.length > MAX_UNDOS) history.shift();

    grid = nextGrid;
    score += gained;
    movingTiles = moves;
    mergedCells = merges;
    spawnedCell = spawnRandomTile();
    animProgress = 0;

    if (merges.length > 0) {
      audio.merge(maxMergedVal);
      for (const m of merges) {
        spawnMergeParticles(m.r, m.c, m.val);
        const pos = cellCenterPx(m.r, m.c);
        popups.push({ x: pos.x, y: pos.y, text: `+${m.val}`, color: '#fde047', life: 1 });
      }
      if (maxMergedVal >= 512 && maxMergedVal < 2048) {
        showCallout(`✨ ${maxMergedVal}!`, '#67e8f9');
      }
    } else {
      audio.slide();
    }

    updateHUD();
    saveProgress();

    // Check 2048 win milestone
    if (!won2048 && getMaxTile() >= 2048) {
      won2048 = true;
      saveProgress();
      audio.win();
      showCallout('🏆 達成 2048！！', '#fde047');
      setTimeout(() => openOverlay(true), 420);
      return;
    }

    // Check Game Over
    if (!hasAnyMove()) {
      gameOver = true;
      audio.gameOver();
      setTimeout(() => openOverlay(false), 360);
    }
  }

  function undoMove() {
    if (history.length === 0 || undosRemaining <= 0) return;
    const prev = history.pop();
    grid = prev.grid;
    score = prev.score;
    undosRemaining--;
    gameOver = false;
    overlayOpen = false;
    overlay.classList.remove('visible');
    movingTiles = [];
    mergedCells = [];
    spawnedCell = null;
    animProgress = 1;
    audio.undo();
    updateHUD();
    saveProgress();
  }

  function drawRoundedRect(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function drawTile(cx, cy, size, val, scale = 1) {
    const s = size * scale;
    if (s <= 2) return;
    const pal = getPalette(val);
    const x = cx - s / 2;
    const y = cy - s / 2;

    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = val >= 128 ? 18 : 10;

    const grad = ctx.createLinearGradient(x, y, x + s, y + s);
    grad.addColorStop(0, pal.bg1);
    grad.addColorStop(1, pal.bg2);

    drawRoundedRect(x, y, s, s, Math.max(8, s * 0.14));
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.strokeStyle = val >= 128 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.28)';
    ctx.lineWidth = val >= 128 ? 2 : 1.2;
    ctx.stroke();

    // Subtle glossy top highlight
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    drawRoundedRect(x + 3, y + 3, s - 6, s * 0.36, Math.max(5, s * 0.1));
    ctx.fill();

    // Crisp Number Typography
    const digits = String(val).length;
    const fontSize = Math.round(
      s * (digits <= 2 ? 0.44 : digits === 3 ? 0.36 : digits === 4 ? 0.29 : 0.23)
    );
    ctx.fillStyle = pal.fg;
    ctx.font = `900 ${fontSize}px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (val >= 128) {
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 6;
    }
    ctx.fillText(String(val), cx, cy + 1);
    ctx.restore();
  }

  function update(dt) {
    if (animProgress < 1) {
      animProgress = Math.min(1, animProgress + dt / (ANIM_MS / 1000));
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.2;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= 36 * dt;
      popups[i].life -= dt * 1.4;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
  }

  function render() {
    ctx.clearRect(0, 0, boardPx, boardPx);

    // Tray background
    ctx.fillStyle = '#120e2b';
    ctx.fillRect(0, 0, boardPx, boardPx);

    const { size, pad, gap } = cellCenterPx(0, 0);

    // Empty recessed slots
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const x = pad + c * (size + gap);
        const y = pad + r * (size + gap);
        drawRoundedRect(x, y, size, size, Math.max(8, size * 0.14));
        ctx.fillStyle = 'rgba(255, 255, 255, 0.055)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.12)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if (animProgress < 1 && movingTiles.length > 0) {
      // Phase 1: Glide moving tiles smoothly
      const slideT = Math.min(1, animProgress / 0.72);
      const ease = 1 - Math.pow(1 - slideT, 3);

      for (const mt of movingTiles) {
        const from = cellCenterPx(mt.fromR, mt.fromC);
        const to = cellCenterPx(mt.toR, mt.toC);
        const cx = from.x + (to.x - from.x) * ease;
        const cy = from.y + (to.y - from.y) * ease;
        drawTile(cx, cy, size, mt.val, 1);
      }

      // Phase 2: Merge pop & newly spawned tile fade-pop
      if (animProgress > 0.65) {
        const popT = (animProgress - 0.65) / 0.35;
        const bounce = 1 + Math.sin(popT * Math.PI) * 0.18;
        for (const m of mergedCells) {
          const pos = cellCenterPx(m.r, m.c);
          drawTile(pos.x, pos.y, size, m.val, bounce);
        }
        if (spawnedCell) {
          const pos = cellCenterPx(spawnedCell.r, spawnedCell.c);
          drawTile(pos.x, pos.y, size, spawnedCell.val, 0.25 + popT * 0.75);
        }
      }
    } else {
      // Static settled grid
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const val = grid[r][c];
          if (val === 0) continue;
          const pos = cellCenterPx(r, c);
          drawTile(pos.x, pos.y, size, val, 1);
        }
      }
    }

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Popups
    for (const pop of popups) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life);
      ctx.font = '900 16px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = pop.color;
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 6;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  /* ==================== Responsive Single-Thumb Swipe & Keyboard ==================== */

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    audio.unlock();
    swipeStart = { id: e.pointerId, x: e.clientX, y: e.clientY, triggered: false };
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!swipeStart || swipeStart.id !== e.pointerId || swipeStart.triggered) return;
    e.preventDefault();
    const dx = e.clientX - swipeStart.x;
    const dy = e.clientY - swipeStart.y;
    if (Math.hypot(dx, dy) >= 24) {
      swipeStart.triggered = true;
      if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 'right' : 'left');
      else move(dy > 0 ? 'down' : 'up');
    }
  });

  canvas.addEventListener('pointerup', () => { swipeStart = null; });
  canvas.addEventListener('pointercancel', () => { swipeStart = null; });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  window.addEventListener('keydown', (e) => {
    const map = {
      ArrowLeft: 'left', KeyA: 'left',
      ArrowRight: 'right', KeyD: 'right',
      ArrowUp: 'up', KeyW: 'up',
      ArrowDown: 'down', KeyS: 'down'
    };
    if (map[e.code]) {
      e.preventDefault();
      move(map[e.code]);
    } else if ((e.code === 'KeyZ' && (e.ctrlKey || e.metaKey)) || e.code === 'Backspace') {
      e.preventDefault();
      undoMove();
    }
  });

  // Buttons
  btnRestart.addEventListener('click', newGame);
  btnNewGame.addEventListener('click', newGame);
  btnUndo.addEventListener('click', undoMove);

  btnContinue.addEventListener('click', () => {
    overlayOpen = false;
    overlay.classList.remove('visible');
  });

  btnMusic.addEventListener('click', () => {
    audio.toggleMusic();
    syncAudioButtons();
  });

  btnSound.addEventListener('click', () => {
    audio.toggleSfx();
    syncAudioButtons();
  });

  // Init
  if (!loadProgress()) {
    newGame();
  } else {
    updateHUD();
    if (gameOver) openOverlay(false);
  }

  resizeCanvas();
  syncAudioButtons();

  window.addEventListener('resize', resizeCanvas);
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeCanvas).observe(boardFrame);
  }

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
