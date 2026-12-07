(() => {
  const {
    GRID_COLS,
    GRID_ROWS,
    TILE_SIZE,
    SPECTRUM,
    VALVE_MODES,
    PRISM_MODES,
    BLUEPRINTS,
    BLUEPRINT_MAP,
    MAPS,
    PSI_LOW,
    PSI_OVERDRIVE,
    PSI_CRITICAL,
  } = window.KM.Constants;
  const { Renderer } = window.KM;
  const { KaleidoGame } = window.KM;

  const welcomeScreen = document.getElementById('welcome-screen');
  const btnTouchPlay = document.getElementById('btn-touch-play');
  const btnOpenLevels = document.getElementById('btn-open-levels');
  const btnOpenManualHome = document.getElementById('btn-open-manual-home');

  const canvas = document.getElementById('game-canvas');
  const masterCanvas = document.getElementById('master-manometer');
  const activeToolBar = document.getElementById('active-tool-bar');
  const activeToolText = document.getElementById('active-tool-text');
  const btnCancelTool = document.getElementById('btn-cancel-tool');
  const tooltipEl = document.getElementById('tooltip');
  const bannerEl = document.getElementById('wave-banner');

  const hudLives = document.getElementById('hud-lives');
  const hudScrap = document.getElementById('hud-scrap');
  const hudWave = document.getElementById('hud-wave');
  const hudPsi = document.getElementById('hud-psi');
  const levelLabel = document.getElementById('level-name-label');

  const btnWave = document.getElementById('btn-wave');
  const btnUndo = document.getElementById('btn-undo');
  const btnSpeed = document.getElementById('btn-speed');
  const btnPause = document.getElementById('btn-pause');
  const btnOverlay = document.getElementById('btn-overlay');
  const btnSound = document.getElementById('btn-sound');
  const btnManual = document.getElementById('btn-manual');
  const btnLevels = document.getElementById('btn-levels');
  const btnHome = document.getElementById('btn-home');

  const earlyGuideEl = document.getElementById('early-guide');
  const coachStep1 = document.getElementById('coach-step-1');
  const coachStep2 = document.getElementById('coach-step-2');
  const coachStep3 = document.getElementById('coach-step-3');
  const btnDismissGuide = document.getElementById('btn-dismiss-guide');

  const paletteEl = document.getElementById('build-palette');
  const inspCoords = document.getElementById('inspector-coords');
  const inspBody = document.getElementById('inspector-body');

  const modalLevels = document.getElementById('modal-levels');
  const levelCardsEl = document.getElementById('level-cards');
  const btnCloseLevels = document.getElementById('btn-close-levels');

  const modalManual = document.getElementById('modal-manual');
  const btnCloseManual = document.getElementById('btn-close-manual');

  const modalEnd = document.getElementById('modal-end');
  const endTitle = document.getElementById('end-title');
  const endSummary = document.getElementById('end-summary');
  const btnNextLevel = document.getElementById('btn-next-level');
  const btnRetry = document.getElementById('btn-retry');
  const btnChooseMap = document.getElementById('btn-choose-map');

  let bannerTimeout = null;
  let lastInspectorKey = '';
  let guideDismissed = false;
  const completedLevels = loadCompletedLevels();

  function loadCompletedLevels() {
    try {
      const raw = window.localStorage ? localStorage.getItem('km_cleared_levels') : null;
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch (_) {
      return new Set();
    }
  }

  function saveCompletedLevel(levelNum) {
    completedLevels.add(levelNum);
    try {
      if (window.localStorage) {
        localStorage.setItem('km_cleared_levels', JSON.stringify(Array.from(completedLevels)));
      }
    } catch (_) {
      // ignore storage restrictions
    }
  }

  function buildPalette() {
    paletteEl.innerHTML = '';
    const starterBlueprint = BLUEPRINTS.find((bp) => bp.type === 'cannon');
    const blueprints = starterBlueprint
      ? [starterBlueprint, ...BLUEPRINTS.filter((bp) => bp !== starterBlueprint)]
      : BLUEPRINTS;
    for (const bp of blueprints) {
      const btn = document.createElement('button');
      btn.className = 'build-card';
      btn.dataset.type = bp.type;
      btn.innerHTML = `
        <div class="build-card-top">
          <span class="build-name">${bp.name}</span>
          <span class="build-cost">${bp.cost}</span>
        </div>
        <div class="build-desc">${bp.desc}</div>
        <span class="build-hotkey">[${bp.hotkey}]</span>
      `;
      btn.addEventListener('click', () => {
        window.KM.audio.ensureCtx();
        game.selectBlueprint(bp.type);
      });
      paletteEl.appendChild(btn);
    }
  }

  function buildLevelCards(currentIdx = 0) {
    levelCardsEl.innerHTML = '';
    MAPS.forEach((m, idx) => {
      const card = document.createElement('button');
      const isCurrent = idx === currentIdx;
      const isCleared = completedLevels.has(m.level);
      card.className = `level-card${isCurrent ? ' current-level' : ''}`;
      card.innerHTML = `
        <div class="level-card-head">
          <span class="level-num-badge">Level ${m.level} of ${MAPS.length}</span>
          ${isCleared ? '<span class="level-cleared-badge">Cleared</span>' : ''}
        </div>
        <h3>${m.name.replace(/^Level \d+ · /, '')}</h3>
        <span class="diff">${m.difficulty}</span>
        <p>${m.description}</p>
      `;
      card.addEventListener('click', () => {
        window.KM.audio.ensureCtx();
        modalLevels.classList.add('hidden');
        modalEnd.classList.add('hidden');
        welcomeScreen.classList.add('hidden');
        game.loadMap(idx);
        showWaveBanner(`${m.name} — Ready!`);
      });
      levelCardsEl.appendChild(card);
    });
  }

  function showWaveBanner(msg) {
    bannerEl.textContent = msg;
    bannerEl.classList.remove('hidden');
    clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(() => bannerEl.classList.add('hidden'), 2800);
  }

  function refreshPaletteStates(scrap, activeType) {
    const cards = paletteEl.querySelectorAll('.build-card');
    cards.forEach((c) => {
      const bp = BLUEPRINT_MAP[c.dataset.type];
      c.classList.toggle('selected', c.dataset.type === activeType);
      c.classList.toggle('cant-afford', scrap < bp.cost);
    });
    if (activeType && BLUEPRINT_MAP[activeType]) {
      const bp = BLUEPRINT_MAP[activeType];
      activeToolText.textContent = `Placing ${bp.name} (${bp.cost} Scrap) — Tap a glowing green tile`;
      activeToolBar.classList.remove('hidden');
    } else {
      activeToolBar.classList.add('hidden');
    }
  }

  function renderInspector(snap, force = false) {
    if (!snap) {
      lastInspectorKey = '';
      inspCoords.textContent = 'Tap a tile';
      inspBody.innerHTML = `
        <p class="empty-note">
          Tap any <strong>Boiler</strong>, <strong>Pipe</strong>, <strong>Valve</strong>,
          <strong>Prism</strong>, or <strong>Turret</strong> on the grid to inspect live PSI,
          color spectrum, stress, and controls.
        </p>
      `;
      return;
    }

    const { col, row, tile, upgradeCost } = snap;
    inspCoords.textContent = `Col ${col + 1}, Row ${row + 1}`;

    if (tile.kind === 'well') {
      const spec = SPECTRUM[tile.colorMask] || SPECTRUM[1];
      const key = `well:${col}:${row}`;
      if (key !== lastInspectorKey || force) {
        lastInspectorKey = key;
        inspBody.innerHTML = `
          <div class="insp-title-row">
            <span class="insp-title">Chromatic Crystal Well</span>
            <span class="insp-badge" style="border-color:${spec.hex};color:${spec.hex}">${spec.name}</span>
          </div>
          <p class="empty-note">
            Connect any adjacent <strong>Pipe</strong>, <strong>Valve</strong>, or <strong>Turret</strong>
            to infuse your pressure network with <strong>${spec.name}</strong> energy.
          </p>
        `;
      }
      return;
    }

    if (tile.kind === 'boiler') {
      const key = `boiler:${col}:${row}:${tile.level}:${game.scrap >= upgradeCost}`;
      if (key !== lastInspectorKey || force) {
        lastInspectorKey = key;
        const canUp = tile.level < tile.maxLevel;
        inspBody.innerHTML = `
          <div class="insp-title-row">
            <span class="insp-title">Steam Boiler</span>
            <span class="insp-badge">Lvl ${tile.level} / ${tile.maxLevel}</span>
          </div>
          <div class="insp-stats">
            <div class="insp-stat"><span class="k">Output PSI</span><span class="v" id="insp-psi">${Math.round(tile.psi)} PSI</span></div>
            <div class="insp-stat"><span class="k">Next Level</span><span class="v">${canUp ? '+24 PSI' : 'MAX'}</span></div>
          </div>
          <div class="insp-actions">
            <button id="insp-btn-upgrade" class="brass-btn primary-btn" ${!canUp || game.scrap < upgradeCost ? 'disabled' : ''}>
              ${canUp ? `Upgrade (${upgradeCost})` : 'Max Level'}
            </button>
          </div>
        `;
        const upBtn = document.getElementById('insp-btn-upgrade');
        if (upBtn) upBtn.addEventListener('click', () => game.upgradeSelected());
      } else {
        const el = document.getElementById('insp-psi');
        if (el) el.textContent = `${Math.round(tile.psi)} PSI`;
      }
      return;
    }

    if (tile.kind === 'structure' && tile.structure) {
      const st = tile.structure;
      const bp = BLUEPRINT_MAP[st.type];
      const spec = SPECTRUM[st.colorMask] || SPECTRUM[0];
      const canUp = st.level < bp.maxLevel;
      const refund = Math.round(st.totalSpent * 0.7);
      const isBroken = st.disabledTimer > 0;
      const statusText = isBroken
        ? 'BLOWN'
        : !st.connected
          ? 'NO FLOW'
          : st.psi > PSI_CRITICAL
            ? 'CRITICAL'
            : st.psi >= PSI_OVERDRIVE
              ? 'OVERDRIVE'
              : st.psi < PSI_LOW
                ? 'LOW PSI'
                : 'OPTIMAL';

      const key = `st:${col}:${row}:${st.type}:${st.level}:${st.valveModeIdx}:${st.prismModeIdx}:${isBroken}:${game.scrap >= upgradeCost}:${game.scrap >= 10}`;

      if (key !== lastInspectorKey || force) {
        lastInspectorKey = key;
        const modeInfo =
          st.type === 'valve'
            ? VALVE_MODES[st.valveModeIdx].label
            : st.type === 'prism'
              ? PRISM_MODES[st.prismModeIdx].label
              : st.regulated
                ? 'Regulated'
                : 'Standard';

        inspBody.innerHTML = `
          <div class="insp-title-row">
            <span class="insp-title">${bp.name} (L${st.level})</span>
            <span class="insp-badge" id="insp-status">${statusText}</span>
          </div>
          <div class="insp-stats">
            <div class="insp-stat"><span class="k">Pressure</span><span class="v" id="insp-psi">${Math.round(st.psi)} PSI</span></div>
            <div class="insp-stat"><span class="k">Spectrum</span><span class="v" id="insp-color" style="color:${spec.hex}">${spec.name}</span></div>
            <div class="insp-stat"><span class="k">Mode / State</span><span class="v">${modeInfo}</span></div>
            <div class="insp-stat"><span class="k">Stress</span><span class="v" id="insp-stress">${Math.round(st.stress)}%</span></div>
          </div>
          <div class="stress-bar-wrap">
            <div id="insp-stress-bar" class="stress-bar-fill" style="width:${Math.round(st.stress)}%;background:${st.stress > 70 ? '#ff4f4f' : '#ffbe3b'}"></div>
          </div>
          <div class="insp-actions">
            ${st.type === 'valve' || st.type === 'prism' ? '<button id="insp-btn-cycle" class="brass-btn">Cycle Mode [R]</button>' : ''}
            <button id="insp-btn-upgrade" class="brass-btn primary-btn" ${!canUp || game.scrap < upgradeCost ? 'disabled' : ''}>
              ${canUp ? `Upgrade (${upgradeCost})` : 'Max Lvl'}
            </button>
            ${isBroken || st.stress > 10 ? `<button id="insp-btn-repair" class="brass-btn" ${game.scrap < 10 ? 'disabled' : ''}>Vent/Fix (10)</button>` : ''}
            <button id="insp-btn-sell" class="brass-btn danger-btn">Sell (+${refund})</button>
          </div>
        `;

        const cyc = document.getElementById('insp-btn-cycle');
        if (cyc) cyc.addEventListener('click', () => game.cycleSelectedMode());
        const up = document.getElementById('insp-btn-upgrade');
        if (up) up.addEventListener('click', () => game.upgradeSelected());
        const rep = document.getElementById('insp-btn-repair');
        if (rep) rep.addEventListener('click', () => game.repairSelected());
        const sell = document.getElementById('insp-btn-sell');
        if (sell) sell.addEventListener('click', () => game.sellSelected());
      } else {
        const psiEl = document.getElementById('insp-psi');
        const stressEl = document.getElementById('insp-stress');
        const barEl = document.getElementById('insp-stress-bar');
        const statusEl = document.getElementById('insp-status');
        const colorEl = document.getElementById('insp-color');
        if (psiEl) psiEl.textContent = `${Math.round(st.psi)} PSI`;
        if (stressEl) stressEl.textContent = `${Math.round(st.stress)}%`;
        if (barEl) {
          barEl.style.width = `${Math.round(st.stress)}%`;
          barEl.style.background = st.stress > 70 ? '#ff4f4f' : '#ffbe3b';
        }
        if (statusEl) statusEl.textContent = statusText;
        if (colorEl) {
          colorEl.textContent = spec.name;
          colorEl.style.color = spec.hex;
        }
      }
    }
  }

  const renderer = new Renderer(canvas, masterCanvas);

  const game = new KaleidoGame(renderer, {
    onMapLoaded: (map, scrap, activeType, mapIdx) => {
      levelLabel.textContent = map.name;
      refreshPaletteStates(scrap, activeType);
      buildLevelCards(mapIdx);
      if (!guideDismissed && map.level <= 2) {
        earlyGuideEl.classList.remove('hidden');
      } else if (map.level > 2) {
        earlyGuideEl.classList.add('hidden');
      }
    },
    onBlueprintChanged: (activeType, scrap) => {
      refreshPaletteStates(scrap, activeType);
    },
    onSelectionChanged: (snap) => {
      renderInspector(snap, true);
    },
    onInspectorTick: (snap, force) => {
      renderInspector(snap, force);
    },
    onCoachUpdate: ({ hasConduit, hasTower, waveStarted }) => {
      coachStep1.classList.toggle('done', hasConduit);
      coachStep1.classList.toggle('active', !hasConduit);

      coachStep2.classList.toggle('done', hasTower);
      coachStep2.classList.toggle('active', hasConduit && !hasTower);

      coachStep3.classList.toggle('done', waveStarted);
      coachStep3.classList.toggle('active', hasConduit && hasTower && !waveStarted);
    },
    onHudUpdate: (hud) => {
      hudLives.textContent = hud.lives;
      hudScrap.textContent = hud.scrap;
      hudWave.textContent = `${hud.waveIdx} / ${hud.totalWaves}`;
      hudPsi.textContent = `${hud.avgPsi} PSI`;
      hudPsi.style.color = hud.isCritical ? '#ff6969' : hud.peakPsi >= PSI_OVERDRIVE ? '#ffd875' : '#f4ebd9';

      btnWave.disabled = hud.waveActive || hud.waveIdx >= hud.totalWaves;
      btnWave.textContent = hud.waveActive
        ? `Wave ${hud.waveIdx} Active`
        : hud.waveIdx >= hud.totalWaves
          ? 'All Waves Done'
          : `Send Wave ${hud.waveIdx + 1}`;

      if (btnUndo) btnUndo.disabled = !hud.canUndo;
      refreshPaletteStates(hud.scrap, hud.activeBlueprint);
    },
    showBanner: (msg) => {
      showWaveBanner(msg);
    },
    onGameEnd: (won, info) => {
      if (won) {
        saveCompletedLevel(info.levelNum);
        buildLevelCards(info.mapIdx);
      }
      endTitle.textContent = won
        ? (info.hasNextLevel ? `Level ${info.levelNum} Cleared!` : 'Grand Citadel Secured!')
        : 'Core Overwhelmed';
      endSummary.textContent = won
        ? `You mastered the Kaleido Manometers on ${info.mapName}, surviving all ${info.waves} waves with ${info.lives}/${info.maxLives} Core Integrity remaining.`
        : `Clockwork forces breached the Grand Kaleidoscope Core on ${info.mapName} during Wave ${info.waves}. Adjust your valve pressure and prism coverage!`;

      if (won && info.hasNextLevel) {
        btnNextLevel.textContent = `Next: Level ${info.levelNum + 1}`;
        btnNextLevel.classList.remove('hidden');
      } else {
        btnNextLevel.classList.add('hidden');
      }
      modalEnd.classList.remove('hidden');
    },
  });

  function canvasToGrid(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (clientX - rect.left) * scaleX;
    const y = (clientY - rect.top) * scaleY;
    return {
      col: Math.floor(x / TILE_SIZE),
      row: Math.floor(y / TILE_SIZE),
      px: clientX - rect.left,
      py: clientY - rect.top,
    };
  }

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const { col, row, px, py } = canvasToGrid(e.clientX, e.clientY);
    if (col >= 0 && col < GRID_COLS && row >= 0 && row < GRID_ROWS) {
      game.hoverTile = { col, row };
      const tile = game.grid[row][col];
      if (!game.activeBlueprint && tile.kind === 'structure' && tile.structure) {
        const st = tile.structure;
        const bp = BLUEPRINT_MAP[st.type];
        const spec = SPECTRUM[st.colorMask] || SPECTRUM[0];
        tooltipEl.innerHTML = `<strong>${bp.name} (L${st.level})</strong><br/>${Math.round(st.psi)} PSI · ${spec.name}`;
        tooltipEl.style.left = `${Math.min(canvas.clientWidth - 180, px + 14)}px`;
        tooltipEl.style.top = `${Math.max(8, py - 12)}px`;
        tooltipEl.classList.remove('hidden');
      } else {
        tooltipEl.classList.add('hidden');
      }
    } else {
      game.hoverTile = null;
      tooltipEl.classList.add('hidden');
    }
  });

  canvas.addEventListener('pointerleave', () => {
    game.hoverTile = null;
    tooltipEl.classList.add('hidden');
  });

  canvas.addEventListener('click', (e) => {
    window.KM.audio.ensureCtx();
    const { col, row } = canvasToGrid(e.clientX, e.clientY);
    game.handleTileClick(col, row);
  });

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const { col, row } = canvasToGrid(e.clientX, e.clientY);
    game.handleRightClick(col, row);
  });

  // First Page (Welcome) Controls
  btnTouchPlay.addEventListener('click', () => {
    window.KM.audio.ensureCtx();
    welcomeScreen.classList.add('hidden');
    game.loadMap(0);
    showWaveBanner('Level 1 · Tap Brass Pipe, connect to Boiler, then Send Wave!');
  });

  btnOpenLevels.addEventListener('click', () => {
    buildLevelCards(game.currentMapIdx);
    modalLevels.classList.remove('hidden');
  });

  btnOpenManualHome.addEventListener('click', () => {
    modalManual.classList.remove('hidden');
  });

  btnHome.addEventListener('click', () => {
    welcomeScreen.classList.remove('hidden');
  });

  btnDismissGuide.addEventListener('click', () => {
    guideDismissed = true;
    earlyGuideEl.classList.add('hidden');
  });

  btnCancelTool.addEventListener('click', () => {
    game.selectBlueprint(null);
  });

  // Top HUD Controls
  btnWave.addEventListener('click', () => {
    window.KM.audio.ensureCtx();
    game.startNextWave();
  });

  if (btnUndo) {
    btnUndo.addEventListener('click', () => {
      game.undoLastBuild();
    });
  }

  btnSpeed.addEventListener('click', () => {
    game.speedMult = game.speedMult === 1 ? 2 : 1;
    btnSpeed.textContent = `${game.speedMult}x`;
    btnSpeed.classList.toggle('active', game.speedMult === 2);
  });

  btnPause.addEventListener('click', () => {
    game.paused = !game.paused;
    btnPause.textContent = game.paused ? 'Resume' : 'Pause';
    btnPause.classList.toggle('active', game.paused);
  });

  btnOverlay.addEventListener('click', () => {
    game.showPsiOverlay = !game.showPsiOverlay;
    btnOverlay.classList.toggle('active', game.showPsiOverlay);
  });

  btnSound.addEventListener('click', () => {
    window.KM.audio.enabled = !window.KM.audio.enabled;
    btnSound.textContent = `Sound: ${window.KM.audio.enabled ? 'ON' : 'OFF'}`;
  });

  btnManual.addEventListener('click', () => modalManual.classList.remove('hidden'));
  btnCloseManual.addEventListener('click', () => modalManual.classList.add('hidden'));

  btnLevels.addEventListener('click', () => {
    buildLevelCards(game.currentMapIdx);
    modalLevels.classList.remove('hidden');
  });
  btnCloseLevels.addEventListener('click', () => modalLevels.classList.add('hidden'));

  btnNextLevel.addEventListener('click', () => {
    modalEnd.classList.add('hidden');
    const nextIdx = Math.min(MAPS.length - 1, game.currentMapIdx + 1);
    game.loadMap(nextIdx);
    showWaveBanner(`${MAPS[nextIdx].name} — Begin!`);
  });

  btnRetry.addEventListener('click', () => {
    modalEnd.classList.add('hidden');
    game.loadMap(game.currentMapIdx);
  });

  btnChooseMap.addEventListener('click', () => {
    modalEnd.classList.add('hidden');
    buildLevelCards(game.currentMapIdx);
    modalLevels.classList.remove('hidden');
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (!modalManual.classList.contains('hidden')) {
      if (e.key === 'Escape') modalManual.classList.add('hidden');
      return;
    }
    if (!modalLevels.classList.contains('hidden')) {
      if (e.key === 'Escape') modalLevels.classList.add('hidden');
      return;
    }
    if (!modalEnd.classList.contains('hidden')) {
      if (e.key === 'Escape') modalEnd.classList.add('hidden');
      return;
    }
    if (!welcomeScreen.classList.contains('hidden')) {
      if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        btnTouchPlay.click();
      }
      return;
    }

    const k = e.key.toLowerCase();
    const digitMatch = /^(?:Digit|Numpad)([1-8])$/.exec(e.code || '');
    const hotkey = digitMatch ? digitMatch[1] : k;
    const bpByKey = BLUEPRINTS.find((b) => b.hotkey === hotkey);
    if (bpByKey) {
      e.preventDefault();
      game.selectBlueprint(bpByKey.type);
      return;
    }

    if (k === 'escape') {
      game.selectBlueprint(null);
      game.selectedTile = null;
      renderInspector(null, true);
    } else if (k === ' ' || e.code === 'Space') {
      e.preventDefault();
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      game.startNextWave();
    } else if (k === 'p') {
      btnPause.click();
    } else if (k === 'f') {
      btnSpeed.click();
    } else if (k === 'v') {
      btnOverlay.click();
    } else if (k === 'm') {
      btnSound.click();
    } else if (k === 'r') {
      game.cycleSelectedMode();
    } else if (k === 'u') {
      game.upgradeSelected();
    } else if (k === 'x' || e.key === 'Delete') {
      game.sellSelected();
    } else if (k === 'z') {
      game.undoLastBuild();
    }
  });

  buildPalette();
  buildLevelCards(0);
  game.loadMap(0);

  let lastTs = performance.now();
  function frame(ts) {
    const dt = (ts - lastTs) / 1000;
    lastTs = ts;
    game.update(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
