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
    expandWaypoints,
    buildWaveDefinitions,
    PSI_LOW,
    PSI_OVERDRIVE,
    PSI_CRITICAL,
  } = window.KM.Constants;
  const { solveNetwork, DIRS, inBounds } = window.KM.Network;
  const { Enemy, Projectile } = window.KM.Entities;

  class KaleidoGame {
    constructor(renderer, uiCallbacks) {
      this.renderer = renderer;
      this.ui = uiCallbacks;

      this.currentMapIdx = 0;
      this.paused = false;
      this.speedMult = 1;
      this.showPsiOverlay = true;
      this.time = 0;

      this.activeBlueprint = null;
      this.selectedTile = null;
      this.hoverTile = null;

      this.grid = [];
      this.pathPoints = [];
      this.waves = [];
      this.waveIdx = 0;
      this.waveActive = false;
      this.spawnQueue = [];
      this.spawnTimer = 0;

      this.enemies = [];
      this.projectiles = [];
      this.arcs = [];
      this.rings = [];
      this.particles = [];
      this.floatingTexts = [];

      this.lives = 20;
      this.maxLives = 20;
      this.scrap = 230;
      this.gameOver = false;
      this.victory = false;
      this.networkStats = { avgPsi: 0, peakPsi: 0, maxStress: 0, isCritical: false };

      this._lastHudSync = 0;
    }

    loadMap(mapIdx) {
      this.currentMapIdx = mapIdx;
      const map = MAPS[mapIdx];

      this.grid = Array.from({ length: GRID_ROWS }, (_, r) =>
        Array.from({ length: GRID_COLS }, (_, c) => ({
          col: c,
          row: r,
          kind: 'empty',
          structure: null,
        }))
      );

      // Mark track tiles & build pixel waypoints
      const trackTiles = expandWaypoints(map.waypoints);
      for (const pt of trackTiles) {
        this.grid[pt.row][pt.col].kind = 'track';
      }
      const last = trackTiles[trackTiles.length - 1];
      this.grid[last.row][last.col].kind = 'core';

      this.pathPoints = map.waypoints.map(([c, r]) => ({
        x: c * TILE_SIZE + TILE_SIZE / 2,
        y: r * TILE_SIZE + TILE_SIZE / 2,
      }));

      // Place Boilers
      for (const b of map.boilers) {
        this.grid[b.row][b.col] = {
          col: b.col,
          row: b.row,
          kind: 'boiler',
          basePsi: b.basePsi,
          level: 1,
          maxLevel: 3,
          psi: b.basePsi,
          colorMask: 0,
          flowDirs: [],
        };
      }

      // Place Chromatic Wells
      for (const w of map.wells) {
        this.grid[w.row][w.col] = {
          col: w.col,
          row: w.row,
          kind: 'well',
          colorMask: w.colorMask,
        };
      }

      // Pre-place starter pipes on early levels so steam flow is immediately visible
      if (Array.isArray(map.starterPipes)) {
        for (const p of map.starterPipes) {
          if (this.grid[p.row] && this.grid[p.row][p.col] && this.grid[p.row][p.col].kind === 'empty') {
            this.grid[p.row][p.col] = {
              col: p.col,
              row: p.row,
              kind: 'structure',
              structure: {
                type: 'pipe',
                level: 1,
                totalSpent: BLUEPRINT_MAP.pipe.cost,
                valveModeIdx: 0,
                prismModeIdx: 0,
                psi: 0,
                colorMask: 0,
                stress: 0,
                disabledTimer: 0,
                connected: false,
                flowDirs: [],
                cooldown: 0,
                aimAngle: 0,
              },
            };
          }
        }
      }

      this.waves = buildWaveDefinitions(map.totalWaves);
      this.waveIdx = 0;
      this.waveActive = false;
      this.spawnQueue = [];
      this.spawnTimer = 0;

      this.enemies = [];
      this.projectiles = [];
      this.arcs = [];
      this.rings = [];
      this.particles = [];
      this.floatingTexts = [];

      this.lives = map.startingLives;
      this.maxLives = map.startingLives;
      this.scrap = map.startingScrap;
      this.buildHistory = [];
      this.gameOver = false;
      this.victory = false;
      this.paused = false;
      this.selectedTile = null;
      this.activeBlueprint = map.level === 1 ? 'cannon' : null;

      this.recomputeNetwork();
      this.ui.onMapLoaded(map, this.scrap, this.activeBlueprint, mapIdx);
      this.ui.onSelectionChanged(null);
      this.syncCoach();
      this.syncHud(true);
    }

    syncCoach() {
      if (!this.ui.onCoachUpdate) return;
      let hasConduit = false;
      let hasTower = false;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const t = this.grid[r][c];
          if (t.kind === 'structure' && t.structure) {
            const bp = BLUEPRINT_MAP[t.structure.type];
            if (bp.category === 'network') hasConduit = true;
            if (bp.category === 'tower') hasTower = true;
          }
        }
      }
      this.ui.onCoachUpdate({
        levelNum: this.currentMapIdx + 1,
        hasConduit,
        hasTower,
        waveStarted: this.waveIdx >= 1,
      });
    }

    recomputeNetwork() {
      this.networkStats = solveNetwork(this.grid);
    }

    getEffectiveRange(col, row, st) {
      const bp = BLUEPRINT_MAP[st.type];
      if (!bp || !bp.range) return 0;
      let range = bp.range + (st.level - 1) * 0.28;
      // Adjacent Manometer Regulator bonus (+15% range)
      for (const d of DIRS) {
        const nc = col + d.dc;
        const nr = row + d.dr;
        if (!inBounds(nc, nr)) continue;
        const nb = this.grid[nr][nc];
        if (nb.kind === 'structure' && nb.structure && nb.structure.type === 'regulator' && nb.structure.disabledTimer <= 0) {
          range *= 1.15;
          break;
        }
      }
      return range;
    }

    getPressureMultiplier(psi) {
      if (psi <= 1) return 0;
      if (psi < PSI_LOW) return 0.52;
      if (psi < PSI_OVERDRIVE) return 0.85 + ((psi - PSI_LOW) / (PSI_OVERDRIVE - PSI_LOW)) * 0.25;
      return 1.45; // Overdrive bonus!
    }

    selectBlueprint(type) {
      this.activeBlueprint = this.activeBlueprint === type ? null : type;
      this.ui.onBlueprintChanged(this.activeBlueprint, this.scrap);
    }

    handleTileClick(col, row) {
      if (!inBounds(col, row) || this.gameOver || this.victory) return;
      const tile = this.grid[row][col];

      if (this.activeBlueprint) {
        if (tile.kind !== 'empty') {
          // If clicking an existing structure/boiler with a build tool, allow selecting it if not buildable
          this.selectedTile = { col, row };
          this.ui.onSelectionChanged(this.getSelectedSnapshot());
          return;
        }
        const bp = BLUEPRINT_MAP[this.activeBlueprint];
        if (this.scrap < bp.cost) {
          this.spawnText(col * TILE_SIZE + 40, row * TILE_SIZE + 30, 'Need Scrap!', '#ff6969');
          return;
        }
        this.scrap -= bp.cost;
        tile.kind = 'structure';
        tile.structure = {
          type: bp.type,
          level: 1,
          totalSpent: bp.cost,
          valveModeIdx: 0,
          prismModeIdx: 0,
          psi: 0,
          colorMask: 0,
          stress: 0,
          disabledTimer: 0,
          connected: false,
          flowDirs: [],
          cooldown: 0,
          aimAngle: 0,
        };
        window.KM.audio.playBuild();
        this.buildHistory.push({ col, row, cost: bp.cost });
        this.recomputeNetwork();
        this.selectedTile = { col, row };
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
        this.syncCoach();
        this.syncHud(true);
        return;
      }

      // Touch-friendly: tapping an already-selected Valve or Prism cycles its mode directly
      if (
        this.selectedTile &&
        this.selectedTile.col === col &&
        this.selectedTile.row === row &&
        tile.kind === 'structure' &&
        tile.structure &&
        (tile.structure.type === 'valve' || tile.structure.type === 'prism')
      ) {
        this.cycleSelectedMode();
        return;
      }

      if (tile.kind === 'structure' || tile.kind === 'boiler' || tile.kind === 'well') {
        this.selectedTile = { col, row };
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
      } else {
        this.selectedTile = null;
        this.ui.onSelectionChanged(null);
      }
    }

    handleRightClick(col, row) {
      if (this.activeBlueprint) {
        this.activeBlueprint = null;
        this.ui.onBlueprintChanged(null, this.scrap);
        return;
      }
      if (inBounds(col, row)) {
        const tile = this.grid[row][col];
        if (tile.kind === 'structure') {
          this.selectedTile = { col, row };
          this.ui.onSelectionChanged(this.getSelectedSnapshot());
        }
      }
    }

    cycleSelectedMode() {
      if (!this.selectedTile) return;
      const tile = this.grid[this.selectedTile.row][this.selectedTile.col];
      if (tile.kind !== 'structure' || !tile.structure) return;
      const st = tile.structure;
      if (st.type === 'valve') {
        st.valveModeIdx = (st.valveModeIdx + 1) % VALVE_MODES.length;
        window.KM.audio.playValveTurn();
        this.recomputeNetwork();
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
      } else if (st.type === 'prism') {
        st.prismModeIdx = (st.prismModeIdx + 1) % PRISM_MODES.length;
        window.KM.audio.playPrismChime();
        this.recomputeNetwork();
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
      }
    }

    getUpgradeCost(tile) {
      if (tile.kind === 'boiler') {
        return 75 * tile.level;
      }
      if (tile.kind === 'structure' && tile.structure) {
        const bp = BLUEPRINT_MAP[tile.structure.type];
        return Math.round(bp.cost * 0.85 * tile.structure.level);
      }
      return 0;
    }

    upgradeSelected() {
      if (!this.selectedTile) return;
      const tile = this.grid[this.selectedTile.row][this.selectedTile.col];
      if (tile.kind === 'boiler') {
        if (tile.level >= tile.maxLevel) return;
        const cost = this.getUpgradeCost(tile);
        if (this.scrap < cost) return;
        this.scrap -= cost;
        tile.level++;
        window.KM.audio.playBuild();
        this.recomputeNetwork();
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
        this.syncHud(true);
      } else if (tile.kind === 'structure' && tile.structure) {
        const st = tile.structure;
        const bp = BLUEPRINT_MAP[st.type];
        if (st.level >= bp.maxLevel) return;
        const cost = this.getUpgradeCost(tile);
        if (this.scrap < cost) return;
        this.scrap -= cost;
        st.totalSpent += cost;
        st.level++;
        window.KM.audio.playBuild();
        this.recomputeNetwork();
        this.ui.onSelectionChanged(this.getSelectedSnapshot());
        this.syncHud(true);
      }
    }

    repairSelected() {
      if (!this.selectedTile) return;
      const tile = this.grid[this.selectedTile.row][this.selectedTile.col];
      if (tile.kind !== 'structure' || !tile.structure) return;
      const st = tile.structure;
      if (st.disabledTimer <= 0 && st.stress < 10) return;
      const cost = 10;
      if (this.scrap < cost) return;
      this.scrap -= cost;
      st.disabledTimer = 0;
      st.stress = 0;
      window.KM.audio.playValveTurn();
      this.recomputeNetwork();
      this.ui.onSelectionChanged(this.getSelectedSnapshot());
      this.syncHud(true);
    }

    undoLastBuild() {
      while (this.buildHistory.length > 0) {
        const last = this.buildHistory.pop();
        const tile = this.grid[last.row] && this.grid[last.row][last.col];
        if (!tile || tile.kind !== 'structure' || !tile.structure) continue;
        const refund = tile.structure.totalSpent;
        this.scrap += refund;
        tile.kind = 'empty';
        tile.structure = null;
        if (this.selectedTile && this.selectedTile.col === last.col && this.selectedTile.row === last.row) {
          this.selectedTile = null;
          this.ui.onSelectionChanged(null);
        }
        this.spawnText(last.col * TILE_SIZE + 40, last.row * TILE_SIZE + 32, `Undo +${refund}`, '#ffd875');
        window.KM.audio.playValveTurn();
        this.recomputeNetwork();
        this.syncCoach();
        this.syncHud(true);
        return true;
      }
      return false;
    }

    sellSelected() {
      if (!this.selectedTile) return;
      const { col, row } = this.selectedTile;
      const tile = this.grid[row][col];
      if (tile.kind !== 'structure' || !tile.structure) return;
      const refund = Math.round(tile.structure.totalSpent * 0.7);
      this.scrap += refund;
      tile.kind = 'empty';
      tile.structure = null;
      this.selectedTile = null;
      this.spawnText(col * TILE_SIZE + 40, row * TILE_SIZE + 32, `+${refund}`, '#ffd875');
      window.KM.audio.playValveTurn();
      this.recomputeNetwork();
      this.ui.onSelectionChanged(null);
      this.syncHud(true);
    }

    startNextWave() {
      if (this.gameOver || this.victory) return;
      if (this.waveActive) return;
      if (this.waveIdx >= this.waves.length) return;

      const wave = this.waves[this.waveIdx];
      this.waveIdx++;
      this.waveActive = true;
      this.spawnQueue = wave.entries.slice();
      this.spawnTimer = 0.25;

      window.KM.audio.playWaveHorn();
      this.ui.showBanner(`Wave ${wave.number} / ${this.waves.length} — Incoming!`);
      this.syncCoach();
      this.syncHud(true);
    }

    getSelectedSnapshot() {
      if (!this.selectedTile) return null;
      const { col, row } = this.selectedTile;
      const tile = this.grid[row][col];
      return { col, row, tile, upgradeCost: this.getUpgradeCost(tile) };
    }

    spawnParticles(x, y, color, count = 8, speed = 80) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = (0.3 + Math.random() * 0.7) * speed;
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          color,
          size: 1.8 + Math.random() * 2.4,
          life: 0.35 + Math.random() * 0.3,
          maxLife: 0.65,
        });
      }
    }

    spawnText(x, y, text, color = '#ffffff') {
      this.floatingTexts.push({
        x,
        y,
        text,
        color,
        life: 0.9,
        maxLife: 0.9,
      });
    }

    update(rawDt) {
      const dt = Math.min(0.05, rawDt) * (this.paused || this.gameOver || this.victory ? 0 : this.speedMult);
      this.time += dt;

      if (dt > 0) {
        this.updateWaves(dt);
        this.updateNetworkStressAndTowers(dt);
        this.updateEnemies(dt);
        this.updateProjectilesAndFx(dt);
      }

      this.renderer.render(this);

      if (this.time - this._lastHudSync > 0.14 || dt === 0) {
        this._lastHudSync = this.time;
        this.syncHud(false);
      }
    }

    updateWaves(dt) {
      if (!this.waveActive) return;

      if (this.spawnQueue.length > 0) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const entry = this.spawnQueue.shift();
          this.enemies.push(new Enemy(entry.kind, entry.hpScale, entry.shieldMask, this.pathPoints));
          this.spawnTimer = entry.delay;
        }
      } else if (this.enemies.length === 0) {
        this.waveActive = false;
        const waveBonus = 25 + this.waveIdx * 4;
        this.scrap += waveBonus;
        this.spawnText(this.pathPoints[this.pathPoints.length - 1].x, this.pathPoints[this.pathPoints.length - 1].y - 26, `Wave Clear +${waveBonus}`, '#ffd875');

        if (this.waveIdx >= this.waves.length) {
          this.victory = true;
          this.ui.onGameEnd(true, {
            mapIdx: this.currentMapIdx,
            levelNum: this.currentMapIdx + 1,
            hasNextLevel: this.currentMapIdx + 1 < MAPS.length,
            mapName: MAPS[this.currentMapIdx].name,
            lives: this.lives,
            maxLives: this.maxLives,
            waves: this.waves.length,
          });
        } else {
          this.ui.showBanner(`Wave ${this.waveIdx} Cleared! +${waveBonus} Scrap`);
        }
        this.syncHud(true);
      }
    }

    updateNetworkStressAndTowers(dt) {
      let needRecompute = false;

      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const tile = this.grid[r][c];
          if (tile.kind !== 'structure' || !tile.structure) continue;
          const st = tile.structure;
          const cx = c * TILE_SIZE + TILE_SIZE / 2;
          const cy = r * TILE_SIZE + TILE_SIZE / 2;

          // Recover blown gasket
          if (st.disabledTimer > 0) {
            st.disabledTimer = Math.max(0, st.disabledTimer - dt);
            if (Math.random() < dt * 8) {
              this.spawnParticles(cx, cy, '#cbd5e1', 1, 35);
            }
            if (st.disabledTimer === 0) {
              st.stress = 0;
              needRecompute = true;
            }
            continue;
          }

          // Stress buildup when overpressured (> 130 PSI)
          if (st.psi > PSI_CRITICAL && st.type !== 'regulator') {
            const excess = st.psi - PSI_CRITICAL;
            st.stress = Math.min(100, st.stress + (10 + excess * 0.65) * dt);
            if (Math.random() < dt * 5) {
              this.spawnParticles(cx, cy, '#ff8e53', 1, 40);
            }
            if (st.stress >= 100) {
              // Blown gasket -> scalding emergency steam blast!
              st.disabledTimer = 5.0;
              st.stress = 100;
              needRecompute = true;
              window.KM.audio.playSteamBlast();
              this.spawnParticles(cx, cy, '#f1f5f9', 22, 130);
              this.rings.push({ x: cx, y: cy, radius: TILE_SIZE * 1.55, color: '#f8fafc', life: 0.45, maxLife: 0.45 });
              this.spawnText(cx, cy - 18, 'STEAM BLAST!', '#ff6969');

              for (const e of this.enemies) {
                if (e.dead || e.reachedCore) continue;
                if (Math.hypot(e.x - cx, e.y - cy) <= TILE_SIZE * 1.6) {
                  e.applyDamage(55, 0);
                  e.slowTimer = Math.max(e.slowTimer, 2.2);
                  e.slowFactor = Math.min(e.slowFactor, 0.55);
                }
              }
              continue;
            }
          } else {
            st.stress = Math.max(0, st.stress - 16 * dt);
          }

          // Tower firing logic
          const bp = BLUEPRINT_MAP[st.type];
          if (!bp || bp.category !== 'tower' || !st.connected || st.psi <= 1) continue;

          st.cooldown = Math.max(0, st.cooldown - dt);
          if (st.cooldown > 0) continue;

          const psiMult = this.getPressureMultiplier(st.psi);
          if (psiMult <= 0) continue;

          const rangePx = this.getEffectiveRange(c, r, st) * TILE_SIZE;
          const dmgMult = (1 + (st.level - 1) * 0.42) * (st.psi >= PSI_OVERDRIVE ? 1.2 : 1.0);
          const potency = 1 + (st.level - 1) * 0.25;
          const spec = SPECTRUM[st.colorMask] || SPECTRUM[0];

          if (st.type === 'siphon') {
            // Area pulse siphon
            const inRange = this.enemies.filter((e) => !e.dead && !e.reachedCore && Math.hypot(e.x - cx, e.y - cy) <= rangePx);
            if (inRange.length > 0) {
              for (const e of inRange) {
                e.applyDamage(bp.damage * dmgMult, st.colorMask);
                e.applyChromaticEffect(st.colorMask, potency);
                e.slowTimer = Math.max(e.slowTimer, 1.4);
                e.slowFactor = Math.min(e.slowFactor, 0.65);
              }
              const scrapGain = 2 + st.level;
              this.scrap += scrapGain;
              this.rings.push({ x: cx, y: cy, radius: rangePx, color: spec.hex, life: 0.35, maxLife: 0.35 });
              this.spawnText(cx, cy - 16, `+${scrapGain}⚙`, '#ffd875');
              st.cooldown = 1 / (bp.fireRate * psiMult);
            }
            continue;
          }

          // Pick target furthest along path inside range
          let target = null;
          let bestDist = -1;
          for (const e of this.enemies) {
            if (e.dead || e.reachedCore) continue;
            const d = Math.hypot(e.x - cx, e.y - cy);
            if (d <= rangePx && e.distTraveled > bestDist) {
              bestDist = e.distTraveled;
              target = e;
            }
          }

          if (!target) continue;

          st.aimAngle = Math.atan2(target.y - cy, target.x - cx);
          st.cooldown = 1 / (bp.fireRate * psiMult);

          if (st.type === 'cannon') {
            window.KM.audio.playShot('cannon');
            this.projectiles.push(
              new Projectile({
                x: cx + Math.cos(st.aimAngle) * 18,
                y: cy + Math.sin(st.aimAngle) * 18,
                target,
                speed: bp.projSpeed,
                damage: bp.damage * dmgMult,
                colorMask: st.colorMask,
                potency,
                kind: 'bolt',
              })
            );
          } else if (st.type === 'mortar') {
            window.KM.audio.playShot('mortar');
            this.projectiles.push(
              new Projectile({
                x: cx + Math.cos(st.aimAngle) * 16,
                y: cy + Math.sin(st.aimAngle) * 16,
                target,
                speed: bp.projSpeed,
                damage: bp.damage * dmgMult,
                colorMask: st.colorMask,
                potency,
                splashRadius: (bp.splashRadius + (st.level - 1) * 0.15) * TILE_SIZE,
                kind: 'shell',
              })
            );
          } else if (st.type === 'arc') {
            window.KM.audio.playShot('arc');
            const hitSet = new Set();
            const pts = [{ x: cx, y: cy }];
            let cur = target;
            const maxChains = bp.chains + (st.level - 1);
            let chainDmg = bp.damage * dmgMult;

            for (let i = 0; i < maxChains && cur; i++) {
              hitSet.add(cur);
              pts.push({ x: cur.x, y: cur.y });
              const dealt = cur.applyDamage(chainDmg, st.colorMask);
              cur.applyChromaticEffect(st.colorMask, potency);
              this.spawnParticles(cur.x, cur.y, spec.hex, 4, 50);
              if (dealt > 0) this.spawnText(cur.x, cur.y - 12, `-${dealt}`, spec.hex);

              // Find next nearest enemy
              let next = null;
              let nextD = TILE_SIZE * 1.75;
              for (const cand of this.enemies) {
                if (cand.dead || cand.reachedCore || hitSet.has(cand)) continue;
                const d = Math.hypot(cand.x - cur.x, cand.y - cur.y);
                if (d < nextD) {
                  nextD = d;
                  next = cand;
                }
              }
              cur = next;
              chainDmg *= 0.8;
            }
            this.arcs.push({ points: pts, color: spec.hex, life: 0.16, maxLife: 0.16 });
          }
        }
      }

      if (needRecompute) {
        this.recomputeNetwork();
      }
    }

    updateEnemies(dt) {
      const survivors = [];
      for (const e of this.enemies) {
        e.update(dt);
        if (e.dead) {
          this.scrap += e.reward;
          this.spawnParticles(e.x, e.y, '#e7c675', 10, 90);
          this.spawnText(e.x, e.y - 10, `+${e.reward}`, '#ffd875');
          continue;
        }
        if (e.reachedCore) {
          this.lives = Math.max(0, this.lives - (e.kind === 'dreadnought' ? 3 : 1));
          this.spawnParticles(e.x, e.y, '#ff4f4f', 14, 100);
          if (this.lives <= 0 && !this.gameOver) {
            this.gameOver = true;
            this.ui.onGameEnd(false, {
              mapIdx: this.currentMapIdx,
              levelNum: this.currentMapIdx + 1,
              hasNextLevel: false,
              mapName: MAPS[this.currentMapIdx].name,
              lives: 0,
              maxLives: this.maxLives,
              waves: this.waveIdx,
            });
          }
          continue;
        }
        survivors.push(e);
      }
      this.enemies = survivors;
    }

    updateProjectilesAndFx(dt) {
      for (const p of this.projectiles) {
        p.update(
          dt,
          this.enemies,
          (x, y, c, n, s) => this.spawnParticles(x, y, c, n, s),
          (x, y, t, c) => this.spawnText(x, y, t, c)
        );
      }
      this.projectiles = this.projectiles.filter((p) => !p.dead);

      for (const a of this.arcs) a.life -= dt;
      this.arcs = this.arcs.filter((a) => a.life > 0);

      for (const r of this.rings) r.life -= dt;
      this.rings = this.rings.filter((r) => r.life > 0);

      for (const pt of this.particles) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.life -= dt;
      }
      this.particles = this.particles.filter((pt) => pt.life > 0);

      for (const ft of this.floatingTexts) {
        ft.y -= 26 * dt;
        ft.life -= dt;
      }
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);
    }

    syncHud(forceInspector) {
      this.ui.onHudUpdate({
        lives: this.lives,
        scrap: this.scrap,
        activeBlueprint: this.activeBlueprint,
        waveIdx: this.waveIdx,
        totalWaves: this.waves.length,
        waveActive: this.waveActive,
        avgPsi: this.networkStats.avgPsi,
        peakPsi: this.networkStats.peakPsi,
        isCritical: this.networkStats.isCritical,
        canUndo: this.buildHistory.length > 0,
      });
      if (this.selectedTile) {
        this.ui.onInspectorTick(this.getSelectedSnapshot(), forceInspector);
      }
    }
  }

  window.KM = window.KM || {};
  window.KM.KaleidoGame = KaleidoGame;
})();
