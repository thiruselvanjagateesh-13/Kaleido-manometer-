(() => {
  const {
    GRID_COLS,
    GRID_ROWS,
    TILE_SIZE,
    SPECTRUM,
    VALVE_MODES,
    PRISM_MODES,
    BLUEPRINT_MAP,
    PSI_LOW,
    PSI_OVERDRIVE,
    PSI_CRITICAL,
  } = window.KM.Constants;

  class Renderer {
    constructor(canvas, masterCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.masterCanvas = masterCanvas;
      this.mctx = masterCanvas ? masterCanvas.getContext('2d') : null;
    }

    render(state) {
      const ctx = this.ctx;
      const W = this.canvas.width;
      const H = this.canvas.height;

      // 1. Oiled-Iron Workshop Background
      ctx.fillStyle = '#12151c';
      ctx.fillRect(0, 0, W, H);

      this.drawGridBackdrop(ctx, state);
      this.drawTrack(ctx, state);
      this.drawNetworkStructures(ctx, state);
      this.drawEnemies(ctx, state);
      this.drawProjectilesAndEffects(ctx, state);
      this.drawHoverAndSelection(ctx, state);

      if (this.mctx) {
        this.drawMasterManometer(this.mctx, state.networkStats);
      }
    }

    drawGridBackdrop(ctx, state) {
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const x = c * TILE_SIZE;
          const y = r * TILE_SIZE;
          const checker = (c + r) % 2 === 0;
          ctx.fillStyle = checker ? '#161a22' : '#141820';
          ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);

          ctx.strokeStyle = 'rgba(185, 137, 58, 0.12)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);

          // Tiny corner brass rivets on empty buildable plates
          if (state.grid[r][c].kind === 'empty') {
            ctx.fillStyle = 'rgba(185, 137, 58, 0.22)';
            ctx.fillRect(x + 4, y + 4, 2, 2);
            ctx.fillRect(x + TILE_SIZE - 6, y + 4, 2, 2);
            ctx.fillRect(x + 4, y + TILE_SIZE - 6, 2, 2);
            ctx.fillRect(x + TILE_SIZE - 6, y + TILE_SIZE - 6, 2, 2);
          }
        }
      }
    }

    drawTrack(ctx, state) {
      const pts = state.pathPoints;
      if (!pts || pts.length < 2) return;

      // Outer brass trench curb
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#4e3919';
      ctx.lineWidth = 54;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Inner dark iron track bed
      ctx.strokeStyle = '#0c0e13';
      ctx.lineWidth = 44;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Subtle animated center guide dashes
      ctx.strokeStyle = 'rgba(231, 198, 117, 0.18)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 14]);
      ctx.lineDashOffset = -state.time * 24;
      ctx.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Spawn Portal on first tile
      const start = pts[0];
      ctx.save();
      ctx.translate(start.x, start.y);
      ctx.fillStyle = '#291717';
      ctx.strokeStyle = '#c96e3b';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff7b59';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IN', 0, 0);
      ctx.restore();

      // Grand Kaleidoscope Core at final tile
      const end = pts[pts.length - 1];
      this.drawKaleidoCore(ctx, end.x, end.y, state.time, state.lives / state.maxLives);
    }

    drawKaleidoCore(ctx, x, y, time, integrityRatio) {
      ctx.save();
      ctx.translate(x, y);

      // Aura
      const grad = ctx.createRadialGradient(0, 0, 6, 0, 0, 34);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      grad.addColorStop(0.5, 'rgba(54, 197, 255, 0.35)');
      grad.addColorStop(1, 'rgba(255, 71, 105, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.fill();

      // Brass ring
      ctx.strokeStyle = '#e7c675';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating kaleidoscope petals
      const colors = ['#ff4769', '#ffbe3b', '#39e59c', '#36c5ff', '#c66bff', '#ff8533'];
      ctx.rotate(time * 0.8);
      for (let i = 0; i < 6; i++) {
        ctx.save();
        ctx.rotate((i * Math.PI) / 3);
        ctx.fillStyle = colors[i];
        ctx.globalAlpha = 0.72 * Math.max(0.3, integrityRatio);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(18, -7);
        ctx.lineTo(18, 7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(12, 14, 18, 0.85)';
      ctx.fillRect(-20, 22, 40, 14);
      ctx.fillStyle = '#ffd875';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('CORE', 0, 29);
      ctx.restore();
    }

    drawNetworkStructures(ctx, state) {
      // Pass 1: Draw pipe arms beneath structures so connections fuse cleanly
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const tile = state.grid[r][c];
          if (tile.kind !== 'boiler' && !(tile.kind === 'structure' && tile.structure)) continue;
          const cx = c * TILE_SIZE + TILE_SIZE / 2;
          const cy = r * TILE_SIZE + TILE_SIZE / 2;
          const dirs = tile.kind === 'boiler' ? tile.flowDirs : tile.structure.flowDirs;
          const psi = tile.kind === 'boiler' ? tile.psi : tile.structure.psi;
          const mask = tile.kind === 'boiler' ? 0 : tile.structure.colorMask;
          const active = tile.kind === 'boiler' || (tile.structure.connected && tile.structure.disabledTimer <= 0);
          const spec = SPECTRUM[mask] || SPECTRUM[0];

          if (!dirs) continue;
          for (const d of dirs) {
            const ex = cx + d.dc * (TILE_SIZE / 2);
            const ey = cy + d.dr * (TILE_SIZE / 2);

            // Outer brass sleeve
            ctx.strokeStyle = '#6f5020';
            ctx.lineWidth = 16;
            ctx.lineCap = 'butt';
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(ex, ey);
            ctx.stroke();

            // Inner glass channel
            ctx.strokeStyle = '#181c24';
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(ex, ey);
            ctx.stroke();

            // Glowing fluid inside glass
            if (active && psi > 1) {
              ctx.strokeStyle = spec.hex;
              ctx.globalAlpha = Math.min(0.95, 0.35 + (psi / 130) * 0.6);
              ctx.lineWidth = 5;
              ctx.beginPath();
              ctx.moveTo(cx, cy);
              ctx.lineTo(ex, ey);
              ctx.stroke();

              // Animated pressure pulse dot
              const speed = 0.6 + (psi / 100) * 1.6;
              const t = (state.time * speed) % 1;
              const px = cx + (ex - cx) * t;
              const py = cy + (ey - cy) * t;
              ctx.fillStyle = '#ffffff';
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.arc(px, py, 2.2, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
          }
        }
      }

      // Pass 2: Draw Boilers, Wells, and Structures
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const tile = state.grid[r][c];
          const cx = c * TILE_SIZE + TILE_SIZE / 2;
          const cy = r * TILE_SIZE + TILE_SIZE / 2;

          if (tile.kind === 'boiler') {
            this.drawBoiler(ctx, cx, cy, tile, state.time);
          } else if (tile.kind === 'well') {
            this.drawWell(ctx, cx, cy, tile, state.time);
          } else if (tile.kind === 'structure' && tile.structure) {
            this.drawStructure(ctx, cx, cy, tile.structure, state);
          }
        }
      }
    }

    drawBoiler(ctx, cx, cy, tile, time) {
      ctx.save();
      ctx.translate(cx, cy);

      // Base brass octagon
      ctx.fillStyle = '#3b2c18';
      ctx.strokeStyle = '#e7c675';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Glowing firebox core
      const pulse = 0.78 + Math.sin(time * 5) * 0.16;
      const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 20);
      grad.addColorStop(0, `rgba(255, 224, 130, ${pulse})`);
      grad.addColorStop(0.6, 'rgba(235, 108, 36, 0.85)');
      grad.addColorStop(1, 'rgba(90, 30, 12, 0.9)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, Math.PI * 2);
      ctx.fill();

      // Mini dial badge
      this.drawMiniDial(ctx, 0, 0, 11, tile.psi);

      // PSI label
      ctx.fillStyle = '#fff3d6';
      ctx.font = 'bold 10px Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(tile.psi)} PSI`, 0, 25);
      ctx.restore();
    }

    drawWell(ctx, cx, cy, tile, time) {
      const spec = SPECTRUM[tile.colorMask] || SPECTRUM[1];
      ctx.save();
      ctx.translate(cx, cy);

      // Glowing ring
      const pulse = 24 + Math.sin(time * 3.2) * 3;
      ctx.fillStyle = spec.glow;
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(0, 0, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Brass socket
      ctx.fillStyle = '#222630';
      ctx.strokeStyle = '#b9893a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Faceted crystal diamond
      ctx.rotate(time * 0.5);
      ctx.fillStyle = spec.hex;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(13, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-13, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }

    drawStructure(ctx, cx, cy, st, state) {
      const spec = SPECTRUM[st.colorMask] || SPECTRUM[0];
      const psi = st.psi;
      const isOverdrive = psi >= PSI_OVERDRIVE && st.disabledTimer <= 0;
      const isCrit = psi > PSI_CRITICAL && st.disabledTimer <= 0;

      ctx.save();
      ctx.translate(cx, cy);

      // Overdrive / Critical aura
      if (isCrit) {
        ctx.strokeStyle = `rgba(255, 79, 79, ${0.5 + Math.sin(state.time * 14) * 0.35})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isOverdrive) {
        ctx.strokeStyle = 'rgba(255, 190, 59, 0.45)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 30, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (st.type === 'pipe') {
        ctx.fillStyle = '#4e3a1c';
        ctx.strokeStyle = '#c99c4a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = st.connected ? spec.hex : '#2a2f3a';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (st.type === 'valve') {
        const mode = VALVE_MODES[st.valveModeIdx] || VALVE_MODES[0];
        const modeColors = { open: '#46e08b', boost: '#ff9633', throttle: '#36c5ff', closed: '#ff4f4f' };
        ctx.fillStyle = '#2c2419';
        ctx.strokeStyle = '#e7c675';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Valve wheel spokes
        ctx.save();
        ctx.rotate((st.valveModeIdx * Math.PI) / 4);
        ctx.strokeStyle = modeColors[mode.id];
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-13, 0);
        ctx.lineTo(13, 0);
        ctx.moveTo(0, -13);
        ctx.lineTo(0, 13);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#111317';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = modeColors[mode.id];
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(mode.short, 0, 28);
      } else if (st.type === 'prism') {
        const pMode = PRISM_MODES[st.prismModeIdx] || PRISM_MODES[0];
        ctx.fillStyle = '#1d222d';
        ctx.strokeStyle = '#e7c675';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.save();
        ctx.rotate(state.time * 1.1);
        ctx.fillStyle = spec.hex;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
          const px = Math.cos(a) * 15;
          const py = Math.sin(a) * 15;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#f4ebd9';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(pMode.short, 0, 30);
      } else if (st.type === 'regulator') {
        ctx.fillStyle = '#2d261a';
        ctx.strokeStyle = '#e7c675';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(-21, -21, 42, 42, 8);
        } else {
          ctx.rect(-21, -21, 42, 42);
        }
        ctx.fill();
        ctx.stroke();

        this.drawMiniDial(ctx, 0, -2, 14, st.psi);

        ctx.fillStyle = '#46e08b';
        ctx.font = 'bold 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('REG', 0, 19);
      } else {
        // Defense Towers
        this.drawTower(ctx, st, spec, state.time);
      }

      // Level pips (top-left of tile)
      if (st.level > 1) {
        for (let i = 0; i < st.level; i++) {
          ctx.fillStyle = '#ffd875';
          ctx.beginPath();
          ctx.arc(-26 + i * 7, -28, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Blown gasket overlay
      if (st.disabledTimer > 0) {
        ctx.fillStyle = 'rgba(20, 12, 12, 0.72)';
        ctx.beginPath();
        ctx.arc(0, 0, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ff4f4f';
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.fillStyle = '#ff8b8b';
        ctx.font = 'bold 11px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`COOL ${st.disabledTimer.toFixed(1)}s`, 0, 3);
      } else if (state.showPsiOverlay && st.connected && st.type !== 'pipe') {
        const badgeText = `${Math.round(psi)}`;
        ctx.fillStyle = 'rgba(10, 12, 16, 0.82)';
        ctx.fillRect(12, -35, 25, 14);
        ctx.fillStyle = psi < PSI_LOW ? '#ffbe3b' : psi > PSI_CRITICAL ? '#ff6969' : '#e8f4f8';
        ctx.font = 'bold 10px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(badgeText, 24.5, -24);
      } else if (!st.connected && st.type !== 'pipe') {
        ctx.fillStyle = 'rgba(18, 12, 12, 0.85)';
        ctx.fillRect(-26, -35, 52, 13);
        ctx.fillStyle = '#ffbe3b';
        ctx.font = 'bold 9px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillText('NO PIPE', 0, -25);
      }

      ctx.restore();
    }

    drawTower(ctx, st, spec, time) {
      // Heavy riveted turret plinth
      ctx.fillStyle = '#272420';
      ctx.strokeStyle = '#c99c4a';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Chromatic ring
      ctx.strokeStyle = st.connected ? spec.hex : '#3c424f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.stroke();

      if (st.type === 'cannon') {
        ctx.save();
        ctx.rotate(st.aimAngle || 0);
        ctx.fillStyle = '#73582c';
        ctx.strokeStyle = '#e7c675';
        ctx.lineWidth = 1.6;
        ctx.fillRect(0, -5, 25, 10);
        ctx.strokeRect(0, -5, 25, 10);
        ctx.fillStyle = st.connected ? spec.hex : '#48505e';
        ctx.beginPath();
        ctx.arc(0, 0, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (st.type === 'arc') {
        // Copper coil rings
        for (let r = 13; r >= 5; r -= 4) {
          ctx.strokeStyle = r === 9 ? '#d97b43' : '#e7c675';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = st.connected ? spec.hex : '#48505e';
        ctx.beginPath();
        ctx.arc(0, 0, 5 + (st.connected ? Math.sin(time * 8) * 1.2 : 0), 0, Math.PI * 2);
        ctx.fill();
      } else if (st.type === 'mortar') {
        ctx.save();
        ctx.rotate(st.aimAngle || 0);
        ctx.fillStyle = '#474f5c';
        ctx.strokeStyle = '#e7c675';
        ctx.lineWidth = 2;
        ctx.fillRect(-4, -9, 24, 18);
        ctx.strokeRect(-4, -9, 24, 18);
        ctx.fillStyle = st.connected ? spec.hex : '#333842';
        ctx.beginPath();
        ctx.arc(16, 0, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (st.type === 'siphon') {
        // Spinning Venturi turbine blades
        ctx.save();
        ctx.rotate(st.connected ? time * 3.5 : 0);
        ctx.strokeStyle = st.connected ? spec.hex : '#525b6b';
        ctx.lineWidth = 3;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(10, -8, 15, 0);
          ctx.stroke();
        }
        ctx.restore();
        ctx.fillStyle = '#e7c675';
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawMiniDial(ctx, x, y, radius, psi) {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = '#f5eedc';
      ctx.strokeStyle = '#b9893a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Colored arc zones (Green -> Gold -> Red)
      const startA = Math.PI * 0.75;
      const span = Math.PI * 1.5;
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#38b873';
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3, startA, startA + span * 0.58);
      ctx.stroke();

      ctx.strokeStyle = '#e69d24';
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3, startA + span * 0.58, startA + span * 0.8);
      ctx.stroke();

      ctx.strokeStyle = '#df3f3f';
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3, startA + span * 0.8, startA + span);
      ctx.stroke();

      // Needle
      const ratio = Math.max(0, Math.min(1, psi / 160));
      const needleA = startA + ratio * span;
      ctx.strokeStyle = '#1b1d22';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(needleA) * (radius - 3), Math.sin(needleA) * (radius - 3));
      ctx.stroke();

      ctx.fillStyle = '#b9893a';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawMasterManometer(ctx, stats) {
      const W = ctx.canvas.width;
      const H = ctx.canvas.height;
      ctx.clearRect(0, 0, W, H);
      this.drawMiniDial(ctx, W / 2, H / 2, 22, stats ? stats.peakPsi : 0);
    }

    drawEnemies(ctx, state) {
      for (const e of state.enemies) {
        if (e.dead || e.reachedCore) continue;
        ctx.save();
        ctx.translate(e.x, e.y);

        // Chromatic shield ring
        if (e.shieldMask > 0) {
          const spec = SPECTRUM[e.shieldMask] || SPECTRUM[0];
          ctx.strokeStyle = spec.hex;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, e.radius + 4, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Body shape
        ctx.save();
        ctx.rotate(e.shape === 'gear' ? e.spin : e.angle);
        ctx.fillStyle = e.bodyColor;
        ctx.strokeStyle = '#201810';
        ctx.lineWidth = 2;

        if (e.shape === 'gear' || e.shape === 'boss') {
          const teeth = e.shape === 'boss' ? 8 : 6;
          const outer = e.radius;
          const inner = e.radius * 0.72;
          ctx.beginPath();
          for (let i = 0; i < teeth * 2; i++) {
            const r = i % 2 === 0 ? outer : inner;
            const a = (i * Math.PI) / teeth;
            const px = Math.cos(a) * r;
            const py = Math.sin(a) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (e.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(e.radius + 3, 0);
          ctx.lineTo(0, e.radius * 0.75);
          ctx.lineTo(-e.radius, 0);
          ctx.lineTo(0, -e.radius * 0.75);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            const px = Math.cos(a) * e.radius;
            const py = Math.sin(a) * e.radius;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Status indicators (burn/slow/shatter)
        if (e.burnTimer > 0) {
          ctx.fillStyle = 'rgba(255, 90, 54, 0.75)';
          ctx.beginPath();
          ctx.arc(-e.radius * 0.6, -e.radius * 0.6, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (e.slowTimer > 0) {
          ctx.fillStyle = 'rgba(54, 197, 255, 0.85)';
          ctx.beginPath();
          ctx.arc(0, -e.radius * 0.75, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }
        if (e.shatterTimer > 0) {
          ctx.fillStyle = 'rgba(255, 190, 59, 0.85)';
          ctx.beginPath();
          ctx.arc(e.radius * 0.6, -e.radius * 0.6, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        // HP bar
        const bw = e.radius * 2 + 6;
        const bh = 4;
        const by = -e.radius - 10;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillRect(-bw / 2, by, bw, bh);
        const ratio = Math.max(0, e.hp / e.maxHp);
        ctx.fillStyle = ratio > 0.5 ? '#46e08b' : ratio > 0.25 ? '#ffbe3b' : '#ff4f4f';
        ctx.fillRect(-bw / 2, by, bw * ratio, bh);

        ctx.restore();
      }
    }

    drawProjectilesAndEffects(ctx, state) {
      // Siphon pulse rings
      for (const ring of state.rings) {
        ctx.save();
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = Math.max(0, ring.life / ring.maxLife) * 0.55;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.radius * (1 - ring.life / ring.maxLife * 0.35), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Arc lightning chains
      for (const arc of state.arcs) {
        ctx.save();
        ctx.strokeStyle = arc.color;
        ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
        ctx.lineWidth = 3;
        ctx.beginPath();
        arc.points.forEach((p, idx) => {
          const jx = idx === 0 ? p.x : p.x + (Math.random() - 0.5) * 6;
          const jy = idx === 0 ? p.y : p.y + (Math.random() - 0.5) * 6;
          if (idx === 0) ctx.moveTo(jx, jy);
          else ctx.lineTo(jx, jy);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Projectiles
      for (const p of state.projectiles) {
        const spec = SPECTRUM[p.colorMask] || SPECTRUM[0];
        if (p.trail.length > 1) {
          ctx.save();
          ctx.strokeStyle = spec.hex;
          ctx.globalAlpha = 0.4;
          ctx.lineWidth = p.kind === 'shell' ? 4 : 2.5;
          ctx.beginPath();
          p.trail.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          ctx.restore();
        }
        ctx.fillStyle = spec.hex;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.kind === 'shell' ? 5.5 : 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Particles
      for (const pt of state.particles) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating combat/scrap text
      ctx.font = 'bold 12px Consolas, monospace';
      ctx.textAlign = 'center';
      for (const ft of state.floatingTexts) {
        ctx.save();
        ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
        ctx.fillStyle = '#000000';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }
    }

    drawHoverAndSelection(ctx, state) {
      // Highlight powered adjacent empty tiles whenever a blueprint is active (huge clarity on mobile & PC!)
      if (state.activeBlueprint) {
        const bp = BLUEPRINT_MAP[state.activeBlueprint];
        const canAfford = state.scrap >= bp.cost;
        const pulse = 0.28 + Math.sin(state.time * 5) * 0.14;
        const dirs = [
          [0, -1],
          [1, 0],
          [0, 1],
          [-1, 0],
        ];
        for (let r = 0; r < GRID_ROWS; r++) {
          for (let c = 0; c < GRID_COLS; c++) {
            if (state.grid[r][c].kind !== 'empty') continue;
            let nearPower = false;
            for (const [dc, dr] of dirs) {
              const nc = c + dc;
              const nr = r + dr;
              if (nc < 0 || nc >= GRID_COLS || nr < 0 || nr >= GRID_ROWS) continue;
              const nb = state.grid[nr][nc];
              if (nb.kind === 'boiler' || (nb.kind === 'structure' && nb.structure && nb.structure.connected)) {
                nearPower = true;
                break;
              }
            }
            if (!nearPower) continue;
            const x = c * TILE_SIZE;
            const y = r * TILE_SIZE;
            ctx.save();
            ctx.fillStyle = canAfford ? `rgba(70, 224, 139, ${pulse * 0.35})` : 'rgba(255, 190, 59, 0.1)';
            ctx.strokeStyle = canAfford ? `rgba(70, 224, 139, ${pulse + 0.25})` : 'rgba(255, 190, 59, 0.45)';
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
            ctx.strokeRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);
            ctx.restore();
          }
        }
      }

      // Selected tile highlight & range circle
      if (state.selectedTile) {
        const { col, row } = state.selectedTile;
        const tile = state.grid[row][col];
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        ctx.strokeStyle = '#ffd875';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

        if (tile.kind === 'structure' && tile.structure) {
          const bp = BLUEPRINT_MAP[tile.structure.type];
          if (bp && bp.range) {
            const rangePx = state.getEffectiveRange(col, row, tile.structure) * TILE_SIZE;
            ctx.save();
            ctx.strokeStyle = 'rgba(231, 198, 117, 0.55)';
            ctx.fillStyle = 'rgba(231, 198, 117, 0.07)';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2, rangePx, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Hover preview when placing a blueprint
      if (state.hoverTile && state.activeBlueprint) {
        const { col, row } = state.hoverTile;
        const tile = state.grid[row][col];
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        const bp = BLUEPRINT_MAP[state.activeBlueprint];
        const canPlace = tile.kind === 'empty' && state.scrap >= bp.cost;

        ctx.save();
        ctx.fillStyle = canPlace ? 'rgba(70, 224, 139, 0.18)' : 'rgba(255, 79, 79, 0.22)';
        ctx.strokeStyle = canPlace ? '#46e08b' : '#ff4f4f';
        ctx.lineWidth = 2;
        ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);
        ctx.strokeRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

        if (bp.range) {
          ctx.strokeStyle = canPlace ? 'rgba(70, 224, 139, 0.45)' : 'rgba(255, 79, 79, 0.35)';
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(x + TILE_SIZE / 2, y + TILE_SIZE / 2, bp.range * TILE_SIZE, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }

  window.KM = window.KM || {};
  window.KM.Renderer = Renderer;
})();
