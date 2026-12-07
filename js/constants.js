(() => {
  const GRID_COLS = 14;
  const GRID_ROWS = 9;
  const TILE_SIZE = 80;

  // Color bitmask: R=1 (Ruby), B=2 (Sapphire), Y=4 (Amber)
  const COLOR_BITS = {
    NONE: 0,
    RUBY: 1,
    SAPPHIRE: 2,
    AMBER: 4,
  };

  const SPECTRUM = {
    0: { id: 'neutral', name: 'Plain Steam', effectHint: 'Standard damage', hex: '#cbd5e1', glow: 'rgba(203, 213, 225, 0.45)', dmgMult: 1.0, effect: 'none' },
    1: { id: 'ruby', name: 'Ruby', effectHint: 'Burns foes over time', hex: '#ff4769', glow: 'rgba(255, 71, 105, 0.55)', dmgMult: 1.05, effect: 'burn' },
    2: { id: 'sapphire', name: 'Sapphire', effectHint: 'Slows down foes', hex: '#36c5ff', glow: 'rgba(54, 197, 255, 0.55)', dmgMult: 1.05, effect: 'slow' },
    4: { id: 'amber', name: 'Amber', effectHint: 'Cracks armor (+25% dmg)', hex: '#ffbe3b', glow: 'rgba(255, 190, 59, 0.55)', dmgMult: 1.05, effect: 'shatter' },
    3: { id: 'violet', name: 'Violet', effectHint: 'Burn + Slow combo', hex: '#c66bff', glow: 'rgba(198, 107, 255, 0.6)', dmgMult: 1.25, effect: 'burn_slow' },
    6: { id: 'emerald', name: 'Emerald', effectHint: 'Slow + Armor Crack', hex: '#39e59c', glow: 'rgba(57, 229, 156, 0.6)', dmgMult: 1.25, effect: 'slow_shatter' },
    5: { id: 'solar', name: 'Solar', effectHint: 'Burn + Armor Crack', hex: '#ff8533', glow: 'rgba(255, 133, 51, 0.6)', dmgMult: 1.25, effect: 'burn_shatter' },
    7: { id: 'prismatic', name: 'Prismatic', effectHint: 'All effects + 1.75x vs shields', hex: '#f8fafc', glow: 'rgba(255, 255, 255, 0.8)', dmgMult: 1.5, effect: 'prismatic' },
  };

  const STATUS_LABELS = {
    BLOWN: 'Cooling Down',
    NO_FLOW: 'Needs Pipe',
    CRITICAL: 'Too Hot!',
    OVERDRIVE: 'Supercharged!',
    LOW_PSI: 'Low Steam',
    OPTIMAL: 'Running Well',
  };

  const VALVE_MODES = [
    { id: 'open', label: '100% Open', mult: 1.0, short: 'OPEN' },
    { id: 'boost', label: '150% Boost', mult: 1.48, short: 'BOOST' },
    { id: 'throttle', label: '50% Throttle', mult: 0.52, short: 'HALF' },
    { id: 'closed', label: '0% Shutoff', mult: 0.0, short: 'SHUT' },
  ];

  const PRISM_MODES = [
    { id: 'mix', label: 'Auto-Mix', inject: 0, short: 'MIX' },
    { id: 'ruby', label: 'Inject Ruby', inject: 1, short: 'RUBY' },
    { id: 'sapphire', label: 'Inject Sapphire', inject: 2, short: 'SAPPH' },
    { id: 'amber', label: 'Inject Amber', inject: 4, short: 'AMBER' },
  ];

  // Player-buildable blueprints (keys 1-8)
  const BLUEPRINTS = [
    {
      type: 'pipe',
      name: 'Brass Pipe',
      shortName: 'Pipe',
      cost: 8,
      hotkey: '1',
      category: 'network',
      desc: 'Carries steam & prism color from Boilers to turrets.',
      isConductive: true,
      maxLevel: 2,
    },
    {
      type: 'valve',
      name: 'Rotary Valve',
      shortName: 'Valve',
      cost: 28,
      hotkey: '2',
      category: 'network',
      desc: 'Boosts (+48%), slows, or shuts off pipe flow.',
      isConductive: true,
      maxLevel: 2,
    },
    {
      type: 'prism',
      name: 'Kaleido Prism',
      shortName: 'Prism',
      cost: 40,
      hotkey: '3',
      category: 'network',
      desc: 'Adds Ruby, Sapphire, or Amber—or mixes colors.',
      isConductive: true,
      maxLevel: 2,
    },
    {
      type: 'regulator',
      name: 'Regulator',
      shortName: 'Regulator',
      cost: 50,
      hotkey: '4',
      category: 'network',
      desc: 'Stops overheating (>140 PSI) & boosts turret range.',
      isConductive: true,
      maxLevel: 3,
    },
    {
      type: 'cannon',
      name: 'Steam Cannon',
      shortName: 'Cannon',
      cost: 60,
      hotkey: '5',
      category: 'tower',
      desc: 'Fast single-target steam bolts. Great starter turret.',
      isConductive: true,
      maxLevel: 3,
      range: 2.75,
      fireRate: 1.3,
      damage: 26,
      psiDraw: 10,
      projSpeed: 480,
    },
    {
      type: 'arc',
      name: 'Arc Coil',
      shortName: 'Arc Coil',
      cost: 90,
      hotkey: '6',
      category: 'tower',
      desc: 'Zaps up to 3 enemies at once with prism lightning.',
      isConductive: true,
      maxLevel: 3,
      range: 2.45,
      fireRate: 0.9,
      damage: 22,
      chains: 3,
      psiDraw: 15,
    },
    {
      type: 'mortar',
      name: 'Aether Mortar',
      shortName: 'Mortar',
      cost: 110,
      hotkey: '7',
      category: 'tower',
      desc: 'Long-range splash shell that hits groups of foes.',
      isConductive: true,
      maxLevel: 3,
      range: 3.6,
      fireRate: 0.5,
      damage: 50,
      splashRadius: 1.1,
      psiDraw: 18,
      projSpeed: 300,
    },
    {
      type: 'siphon',
      name: 'Venturi Siphon',
      shortName: 'Siphon',
      cost: 75,
      hotkey: '8',
      category: 'tower',
      desc: 'Slows nearby enemies, cools pipes & earns extra Scrap.',
      isConductive: true,
      maxLevel: 3,
      range: 2.0,
      fireRate: 1.0,
      damage: 12,
      psiDraw: 13,
      psiVent: 22,
    },
  ];

  const BLUEPRINT_MAP = Object.fromEntries(BLUEPRINTS.map((b) => [b.type, b]));

  const ENEMY_TYPES = {
    gearling: {
      name: 'Clockwork Gearling',
      hp: 58,
      speed: 74,
      reward: 14,
      radius: 14,
      color: '#c29b61',
      shape: 'gear',
    },
    strider: {
      name: 'Brass Strider',
      hp: 46,
      speed: 108,
      reward: 16,
      radius: 13,
      color: '#e5b869',
      shape: 'diamond',
    },
    automaton: {
      name: 'Ironclad Automaton',
      hp: 155,
      speed: 52,
      reward: 28,
      radius: 18,
      color: '#7f8c9b',
      shape: 'hex',
    },
    dreadnought: {
      name: 'Steam Dreadnought',
      hp: 420,
      speed: 40,
      reward: 75,
      radius: 23,
      color: '#a35d42',
      shape: 'boss',
    },
  };

  function expandWaypoints(waypoints) {
    const tiles = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      let [x, y] = waypoints[i];
      const [tx, ty] = waypoints[i + 1];
      const dx = Math.sign(tx - x);
      const dy = Math.sign(ty - y);
      while (x !== tx || y !== ty) {
        tiles.push({ col: x, row: y });
        x += dx;
        y += dy;
      }
    }
    const last = waypoints[waypoints.length - 1];
    tiles.push({ col: last[0], row: last[1] });
    return tiles;
  }

  const MAPS = [
    {
      level: 1,
      id: 'level-1-foundry',
      name: 'Level 1 · Apprentice Foundry',
      difficulty: 'Tier I · 5 Waves',
      description: 'Learn pipe routing from a steady Boiler past a Ruby Well to protect the Core.',
      startingScrap: 260,
      startingLives: 20,
      totalWaves: 5,
      waypoints: [[0, 2], [5, 2], [5, 6], [11, 6], [11, 2], [13, 2]],
      boilers: [{ col: 2, row: 4, basePsi: 110 }],
      starterPipes: [{ col: 3, row: 4 }, { col: 4, row: 4 }],
      wells: [{ col: 7, row: 4, colorMask: 1 }],
    },
    {
      level: 2,
      id: 'level-2-ruby-works',
      name: 'Level 2 · Ruby Valve Works',
      difficulty: 'Tier I · 6 Waves',
      description: 'Combine Ruby and Sapphire wells along an S-bend trench to forge Violet burn-slow bolts.',
      startingScrap: 265,
      startingLives: 20,
      totalWaves: 6,
      waypoints: [[0, 1], [4, 1], [4, 7], [9, 7], [9, 2], [13, 2]],
      boilers: [{ col: 1, row: 4, basePsi: 112 }],
      starterPipes: [{ col: 2, row: 4 }, { col: 3, row: 4 }],
      wells: [
        { col: 2, row: 2, colorMask: 1 },
        { col: 6, row: 5, colorMask: 2 },
      ],
    },
    {
      level: 3,
      id: 'level-3-sapphire-sluice',
      name: 'Level 3 · Sapphire Sluiceway',
      difficulty: 'Tier II · 7 Waves',
      description: 'A wide U-loop wraps around a central Boiler flanked by Sapphire and Amber crystal vents.',
      startingScrap: 255,
      startingLives: 20,
      totalWaves: 7,
      waypoints: [[0, 7], [2, 7], [2, 1], [11, 1], [11, 7], [13, 7]],
      boilers: [{ col: 6, row: 4, basePsi: 114 }],
      wells: [
        { col: 4, row: 4, colorMask: 2 },
        { col: 8, row: 4, colorMask: 4 },
      ],
    },
    {
      level: 4,
      id: 'level-4-dualgauge',
      name: 'Level 4 · Dual-Gauge Crossway',
      difficulty: 'Tier II · 8 Waves',
      description: 'Two Boilers flank a central hairpin lane. Watch your Manometers when linking lines!',
      startingScrap: 265,
      startingLives: 18,
      totalWaves: 8,
      waypoints: [[0, 4], [2, 4], [2, 1], [6, 1], [6, 7], [10, 7], [10, 3], [13, 3]],
      boilers: [
        { col: 4, row: 4, basePsi: 114 },
        { col: 8, row: 4, basePsi: 114 },
      ],
      wells: [
        { col: 3, row: 2, colorMask: 1 },
        { col: 9, row: 5, colorMask: 4 },
      ],
    },
    {
      level: 5,
      id: 'level-5-crucible',
      name: 'Level 5 · Twin-Boiler Crucible',
      difficulty: 'Tier III · 9 Waves',
      description: 'Dual Boilers and all three Chromatic Wells guard the central forge. Use Regulators to tame Overdrive.',
      startingScrap: 275,
      startingLives: 18,
      totalWaves: 9,
      waypoints: [[0, 2], [3, 2], [3, 7], [7, 7], [7, 1], [11, 1], [11, 6], [13, 6]],
      boilers: [
        { col: 5, row: 4, basePsi: 116 },
        { col: 9, row: 4, basePsi: 116 },
      ],
      wells: [
        { col: 1, row: 5, colorMask: 1 },
        { col: 5, row: 2, colorMask: 2 },
        { col: 9, row: 6, colorMask: 4 },
      ],
    },
    {
      level: 6,
      id: 'level-6-solar-vault',
      name: 'Level 6 · Solar Manifold Vault',
      difficulty: 'Tier III · 10 Waves',
      description: 'Long twin corridors invite Solar (Ruby + Amber) splash Mortars and throttled branch valves.',
      startingScrap: 285,
      startingLives: 18,
      totalWaves: 10,
      waypoints: [[0, 1], [12, 1], [12, 4], [2, 4], [2, 7], [13, 7]],
      boilers: [
        { col: 4, row: 2, basePsi: 118 },
        { col: 9, row: 5, basePsi: 118 },
      ],
      wells: [
        { col: 7, row: 2, colorMask: 1 },
        { col: 5, row: 6, colorMask: 4 },
      ],
    },
    {
      level: 7,
      id: 'level-7-venturi',
      name: 'Level 7 · Venturi Serpentine',
      difficulty: 'Tier IV · 11 Waves',
      description: 'Tight switchbacks reward Venturi Siphons to farm scrap, chill foes, and relieve pressure spikes.',
      startingScrap: 295,
      startingLives: 17,
      totalWaves: 11,
      waypoints: [[0, 0], [0, 7], [4, 7], [4, 1], [8, 1], [8, 7], [12, 7], [12, 2], [13, 2]],
      boilers: [
        { col: 2, row: 4, basePsi: 120 },
        { col: 10, row: 4, basePsi: 120 },
      ],
      wells: [
        { col: 2, row: 2, colorMask: 1 },
        { col: 6, row: 4, colorMask: 2 },
        { col: 10, row: 6, colorMask: 4 },
      ],
    },
    {
      level: 8,
      id: 'level-8-triprism',
      name: 'Level 8 · Tri-Prism Convergence',
      difficulty: 'Tier IV · 12 Waves',
      description: 'Three Chromatic Wells cluster inside a fortified loop—ideal for forging Prismatic Arc Coils.',
      startingScrap: 310,
      startingLives: 16,
      totalWaves: 12,
      waypoints: [[0, 7], [3, 7], [3, 1], [10, 1], [10, 7], [13, 7]],
      boilers: [
        { col: 4, row: 4, basePsi: 122 },
        { col: 9, row: 4, basePsi: 122 },
      ],
      wells: [
        { col: 6, row: 3, colorMask: 1 },
        { col: 7, row: 3, colorMask: 2 },
        { col: 6, row: 5, colorMask: 4 },
      ],
    },
    {
      level: 9,
      id: 'level-9-overdrive',
      name: 'Level 9 · Overdrive Gauntlet',
      difficulty: 'Tier V · 13 Waves',
      description: 'High-pressure 128 PSI Boilers sit at the edge of Critical Overload. Regulate wisely or harness steam blasts!',
      startingScrap: 325,
      startingLives: 16,
      totalWaves: 13,
      waypoints: [[0, 6], [2, 6], [2, 2], [5, 2], [5, 6], [8, 6], [8, 2], [11, 2], [11, 6], [13, 6]],
      boilers: [
        { col: 3, row: 4, basePsi: 128 },
        { col: 9, row: 4, basePsi: 128 },
      ],
      wells: [
        { col: 6, row: 4, colorMask: 1 },
        { col: 6, row: 1, colorMask: 2 },
        { col: 6, row: 7, colorMask: 4 },
      ],
    },
    {
      level: 10,
      id: 'level-10-citadel',
      name: 'Level 10 · Grand Kaleidoscope Citadel',
      difficulty: 'Grandmaster · 15 Waves',
      description: 'The ultimate 15-wave siege! Master dual 130 PSI Boilers, Prismatic beams, and Steam Dreadnought bosses.',
      startingScrap: 350,
      startingLives: 15,
      totalWaves: 15,
      waypoints: [[0, 1], [3, 1], [3, 7], [6, 7], [6, 1], [9, 1], [9, 7], [12, 7], [12, 3], [13, 3]],
      boilers: [
        { col: 1, row: 4, basePsi: 130 },
        { col: 10, row: 4, basePsi: 130 },
      ],
      wells: [
        { col: 4, row: 3, colorMask: 1 },
        { col: 7, row: 5, colorMask: 2 },
        { col: 11, row: 1, colorMask: 4 },
      ],
    },
  ];

  // Generate balanced waves per map
  function buildWaveDefinitions(totalWaves) {
    const waves = [];
    for (let w = 1; w <= totalWaves; w++) {
      const entries = [];
      const hpScale = 1 + (w - 1) * 0.22 + Math.pow(Math.max(0, w - 5), 1.4) * 0.08;
      const count = 6 + Math.floor(w * 1.5);

      const shieldPool = [0];
      if (w >= 2) shieldPool.push(1);
      if (w >= 3) shieldPool.push(2);
      if (w >= 4) shieldPool.push(4);
      if (w >= 6) shieldPool.push(3, 6);
      if (w >= 8) shieldPool.push(5);
      if (w >= 10) shieldPool.push(7);

      for (let i = 0; i < count; i++) {
        let kind = 'gearling';
        if (w >= 3 && i % 4 === 2) kind = 'strider';
        if (w >= 4 && i % 5 === 4) kind = 'automaton';
        if (w % 5 === 0 && i === count - 1) kind = 'dreadnought';

        const shield = shieldPool[(i + w) % shieldPool.length];
        entries.push({
          kind,
          hpScale,
          shieldMask: i % 2 === 0 || w >= 5 ? shield : 0,
          delay: kind === 'dreadnought' ? 1.15 : Math.max(0.42, 0.92 - w * 0.028),
        });
      }
      waves.push({ number: w, entries });
    }
    return waves;
  }

  window.KM = window.KM || {};
  window.KM.Constants = {
    GRID_COLS,
    GRID_ROWS,
    TILE_SIZE,
    COLOR_BITS,
    SPECTRUM,
    STATUS_LABELS,
    VALVE_MODES,
    PRISM_MODES,
    BLUEPRINTS,
    BLUEPRINT_MAP,
    ENEMY_TYPES,
    MAPS,
    expandWaypoints,
    buildWaveDefinitions,
    PSI_LOW: 20,
    PSI_OVERDRIVE: 95,
    PSI_CRITICAL: 140,
  };
})();
