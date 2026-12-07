(() => {
  const {
    GRID_COLS,
    GRID_ROWS,
    BLUEPRINT_MAP,
    VALVE_MODES,
    PRISM_MODES,
    PSI_CRITICAL,
  } = window.KM.Constants;

  const DIRS = [
    { dc: 0, dr: -1 },
    { dc: 1, dr: 0 },
    { dc: 0, dr: 1 },
    { dc: -1, dr: 0 },
  ];

  function inBounds(c, r) {
    return c >= 0 && c < GRID_COLS && r >= 0 && r < GRID_ROWS;
  }

  function isTileConductive(tile) {
    if (!tile) return false;
    if (tile.kind === 'boiler') return true;
    if (tile.kind === 'structure' && tile.structure) {
      if (tile.structure.disabledTimer > 0) return false;
      return true;
    }
    return false;
  }

  function canTransmitOut(tile) {
    if (!isTileConductive(tile)) return false;
    if (tile.kind === 'structure' && tile.structure.type === 'valve') {
      const mode = VALVE_MODES[tile.structure.valveModeIdx] || VALVE_MODES[0];
      return mode.mult > 0;
    }
    return true;
  }

  /**
   * Computes PSI, connectivity, directional joints, and chromatic colorMask across the grid.
   */
  function solveNetwork(grid) {
    // 1. Reset computed fields
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = grid[r][c];
        if (tile.kind === 'boiler') {
          tile.psi = tile.basePsi + (tile.level - 1) * 24;
          tile.colorMask = 0;
          tile.connected = true;
          tile.flowDirs = [];
        } else if (tile.kind === 'structure' && tile.structure) {
          const st = tile.structure;
          st.psi = 0;
          st.colorMask = 0;
          st.connected = false;
          st.flowDirs = [];
          st.regulated = false;
        }
      }
    }

    // Helper: compute neighbor visual connections for pipes/valves/towers/boilers
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = grid[r][c];
        if (!isTileConductive(tile) && !(tile.kind === 'structure' && tile.structure)) continue;
        const dirs = [];
        for (const d of DIRS) {
          const nc = c + d.dc;
          const nr = r + d.dr;
          if (!inBounds(nc, nr)) continue;
          const nb = grid[nr][nc];
          if (nb.kind === 'boiler' || nb.kind === 'well' || (nb.kind === 'structure' && nb.structure)) {
            dirs.push(d);
          }
        }
        if (tile.kind === 'boiler') tile.flowDirs = dirs;
        if (tile.kind === 'structure' && tile.structure) tile.structure.flowDirs = dirs;
      }
    }

    // 2. Find connected components of active conductive tiles & compute demand/relief
    const compIdGrid = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(-1));
    const components = [];

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        if (compIdGrid[r][c] !== -1) continue;
        const startTile = grid[r][c];
        if (!isTileConductive(startTile)) continue;

        const cid = components.length;
        const queue = [{ c, r }];
        compIdGrid[r][c] = cid;
        const cells = [];
        let boilerCount = 0;
        let totalDemand = 0;
        let totalVent = 0;

        while (queue.length > 0) {
          const cur = queue.shift();
          const t = grid[cur.r][cur.c];
          cells.push({ c: cur.c, r: cur.r, tile: t });

          if (t.kind === 'boiler') {
            boilerCount++;
          } else if (t.kind === 'structure' && t.structure) {
            const bp = BLUEPRINT_MAP[t.structure.type];
            if (bp && bp.psiDraw) {
              totalDemand += bp.psiDraw * (1 + (t.structure.level - 1) * 0.12);
            }
            if (bp && bp.psiVent) {
              totalVent += bp.psiVent * (1 + (t.structure.level - 1) * 0.25);
            }
          }

          if (!canTransmitOut(t)) continue;

          for (const d of DIRS) {
            const nc = cur.c + d.dc;
            const nr = cur.r + d.dr;
            if (!inBounds(nc, nr) || compIdGrid[nr][nc] !== -1) continue;
            const nb = grid[nr][nc];
            if (!isTileConductive(nb)) continue;
            compIdGrid[nr][nc] = cid;
            queue.push({ c: nc, r: nr });
          }
        }

        components.push({ id: cid, cells, boilerCount, totalDemand, totalVent });
      }
    }

    // 3. Propagate pressure from each Boiler via Dijkstra-style max-pressure + valve multipliers
    const boilerContributions = Array.from({ length: GRID_ROWS }, () =>
      Array.from({ length: GRID_COLS }, () => [])
    );

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const src = grid[r][c];
        if (src.kind !== 'boiler') continue;

        const bestPsi = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(0));
        const finalized = Array.from({ length: GRID_ROWS }, () => Array(GRID_COLS).fill(false));
        const startPsi = src.basePsi + (src.level - 1) * 24;
        bestPsi[r][c] = startPsi;

        // Priority/BFS relaxation: each tile is finalized once so Boost Valves push downstream without feedback loops
        const queue = [{ c, r, psi: startPsi }];
        while (queue.length > 0) {
          let bestIdx = 0;
          for (let i = 1; i < queue.length; i++) {
            if (queue[i].psi > queue[bestIdx].psi) bestIdx = i;
          }
          const cur = queue.splice(bestIdx, 1)[0];
          if (finalized[cur.r][cur.c]) continue;
          finalized[cur.r][cur.c] = true;

          const curTile = grid[cur.r][cur.c];
          if (!canTransmitOut(curTile)) continue;

          for (const d of DIRS) {
            const nc = cur.c + d.dc;
            const nr = cur.r + d.dr;
            if (!inBounds(nc, nr) || finalized[nr][nc]) continue;
            const nb = grid[nr][nc];
            if (!isTileConductive(nb)) continue;
            if (nb.kind === 'boiler') continue;

            let nextPsi = cur.psi - 1.6; // line friction per tile
            if (nb.kind === 'structure' && nb.structure) {
              const st = nb.structure;
              if (st.type === 'valve') {
                const mode = VALVE_MODES[st.valveModeIdx] || VALVE_MODES[0];
                nextPsi = Math.min(175, nextPsi * mode.mult);
              } else if (st.type === 'regulator') {
                const cap = 116 - (st.level - 1) * 4;
                nextPsi = Math.min(nextPsi, cap);
              }
            }

            if (nextPsi > bestPsi[nr][nc] + 0.25 && nextPsi > 1) {
              bestPsi[nr][nc] = nextPsi;
              queue.push({ c: nc, r: nr, psi: nextPsi });
            }
          }
        }

        for (let rr = 0; rr < GRID_ROWS; rr++) {
          for (let cc = 0; cc < GRID_COLS; cc++) {
            if (bestPsi[rr][cc] > 0) {
              boilerContributions[rr][cc].push(bestPsi[rr][cc]);
            }
          }
        }
      }
    }

    // 4. Combine boiler pressures, subtract component demand & siphon relief, apply regulator aura
    for (const comp of components) {
      if (comp.boilerCount === 0) continue;

      const demandDrop = (comp.totalDemand * 0.42 + comp.totalVent * 0.45) / Math.max(1, comp.boilerCount * 0.85);

      for (const { c, r, tile } of comp.cells) {
        if (tile.kind === 'boiler') continue;
        const st = tile.structure;
        const contribs = boilerContributions[r][c];
        if (contribs.length === 0) continue;

        contribs.sort((a, b) => b - a);
        let combined = contribs[0];
        for (let i = 1; i < contribs.length; i++) {
          combined += contribs[i] * 0.45;
        }

        combined = Math.max(0, combined - demandDrop);
        st.psi = Math.round(combined * 10) / 10;
        st.connected = st.psi > 0.5;
      }
    }

    // Apply Manometer Regulator stabilization to self and immediate conductive neighbors
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = grid[r][c];
        if (tile.kind !== 'structure' || !tile.structure || tile.structure.type !== 'regulator') continue;
        if (tile.structure.disabledTimer > 0 || !tile.structure.connected) continue;

        const cap = 116 - (tile.structure.level - 1) * 4;
        tile.structure.psi = Math.min(tile.structure.psi, cap);
        tile.structure.regulated = true;

        for (const d of DIRS) {
          const nc = c + d.dc;
          const nr = r + d.dr;
          if (!inBounds(nc, nr)) continue;
          const nb = grid[nr][nc];
          if (nb.kind === 'structure' && nb.structure && nb.structure.connected) {
            nb.structure.psi = Math.min(nb.structure.psi, cap);
            nb.structure.regulated = true;
          }
        }
      }
    }

    // 5. Propagate Chromatic Colors (fixed-point flood from Wells + Kaleido Prisms)
    // First seed colors from Wells into adjacent connected structures, and from Prisms with explicit inject
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = grid[r][c];
        if (tile.kind === 'well') {
          for (const d of DIRS) {
            const nc = c + d.dc;
            const nr = r + d.dr;
            if (!inBounds(nc, nr)) continue;
            const nb = grid[nr][nc];
            if (nb.kind === 'structure' && nb.structure && nb.structure.connected) {
              nb.structure.colorMask |= tile.colorMask;
            }
          }
        } else if (tile.kind === 'structure' && tile.structure && tile.structure.connected) {
          const st = tile.structure;
          if (st.type === 'prism') {
            const pMode = PRISM_MODES[st.prismModeIdx] || PRISM_MODES[0];
            if (pMode.inject > 0) {
              st.colorMask |= pMode.inject;
            }
          }
        }
      }
    }

    // Fixed-point propagation across connected conductive structures
    let changed = true;
    let safety = 0;
    while (changed && safety < 40) {
      changed = false;
      safety++;
      for (let r = 0; r < GRID_ROWS; r++) {
        for (let c = 0; c < GRID_COLS; c++) {
          const tile = grid[r][c];
          if (tile.kind !== 'structure' || !tile.structure || !tile.structure.connected) continue;
          if (!canTransmitOut(tile)) continue;
          const mask = tile.structure.colorMask;
          if (mask === 0) continue;

          for (const d of DIRS) {
            const nc = c + d.dc;
            const nr = r + d.dr;
            if (!inBounds(nc, nr)) continue;
            const nb = grid[nr][nc];
            if (nb.kind !== 'structure' || !nb.structure || !nb.structure.connected) continue;
            const prev = nb.structure.colorMask;
            const next = prev | mask;
            if (next !== prev) {
              nb.structure.colorMask = next;
              changed = true;
            }
          }
        }
      }
    }

    // 6. Compute network summary stats for HUD Master Manometer
    let psiSum = 0;
    let psiCount = 0;
    let maxStress = 0;
    let peakPsi = 0;

    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const tile = grid[r][c];
        if (tile.kind === 'structure' && tile.structure && tile.structure.connected) {
          psiSum += tile.structure.psi;
          psiCount++;
          if (tile.structure.psi > peakPsi) peakPsi = tile.structure.psi;
          if (tile.structure.stress > maxStress) maxStress = tile.structure.stress;
        }
      }
    }

    return {
      avgPsi: psiCount > 0 ? Math.round(psiSum / psiCount) : 0,
      peakPsi: Math.round(peakPsi),
      maxStress: Math.round(maxStress),
      isCritical: peakPsi > PSI_CRITICAL,
    };
  }

  window.KM = window.KM || {};
  window.KM.Network = {
    DIRS,
    inBounds,
    solveNetwork,
  };
})();
