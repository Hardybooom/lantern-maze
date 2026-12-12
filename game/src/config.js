// Lantern Maze — shared constants: simulation step, player tuning, the five
// levels with their colour themes, and the scoring table. Everything visual
// derives from a theme so each level reads as its own place in screenshots.

export const STEP = 1 / 60;
export const TILE = 46; // world pixels per maze cell at zoom 1

export const PLAYER = {
  radius: 0.31, // in tiles
  speed: 4.35, // tiles per second
  startOil: 100,
  oilDrain: 1.55, // oil points per second at level 1; scaled per level
  oilPerFlask: 42,
  minLight: 1.55, // lantern radius in tiles with an empty tank
  maxLight: 4.6, // lantern radius in tiles with a full tank
  hurtCooldown: 1.4, // seconds of grace after a shadow touches the player
  shadowPenalty: 8, // seconds added to the clock on a shadow touch
};

export const SCORE = {
  coin: 25,
  flask: 5,
  key: 100,
  timeBonusPerSecond: 10,
  hintCost: 30,
  hintsPerLevel: 3,
};

// A theme paints one level: floor tiles, wall stone, the darkness outside the
// lantern, and the accent used for glows and HUD trim.
export const LEVELS = [
  {
    name: 'Ember Gate',
    cols: 15,
    rows: 11,
    shadows: 0,
    coins: 12,
    flasks: 3,
    oilScale: 0.8,
    braid: 0.1,
    theme: {
      floorA: '#2b2f4a',
      floorB: '#262a42',
      floorLine: '#1c1f33',
      wallTop: '#5a5f8a',
      wallFace: '#454a73',
      wallEdge: '#6d72a3',
      wallShadow: '#191b2c',
      darkness: '#070812',
      accent: '#ffb347',
      accentSoft: '#ffd9a0',
      glow: '255,170,60',
    },
  },
  {
    name: 'Moss Hollow',
    cols: 19,
    rows: 13,
    shadows: 1,
    coins: 15,
    flasks: 4,
    oilScale: 1.0,
    braid: 0.09,
    theme: {
      floorA: '#22382c',
      floorB: '#1e3227',
      floorLine: '#14241b',
      wallTop: '#4d7a5c',
      wallFace: '#3b6249',
      wallEdge: '#63916f',
      wallShadow: '#0f1f16',
      darkness: '#050d08',
      accent: '#b8e986',
      accentSoft: '#dcf5bd',
      glow: '170,230,120',
    },
  },
  {
    name: 'Ember Deep',
    cols: 23,
    rows: 15,
    shadows: 2,
    coins: 17,
    flasks: 4,
    oilScale: 1.15,
    braid: 0.08,
    theme: {
      floorA: '#3d2426',
      floorB: '#352022',
      floorLine: '#241416',
      wallTop: '#8a4a44',
      wallFace: '#6e3a36',
      wallEdge: '#a35d54',
      wallShadow: '#1d0f10',
      darkness: '#0d0506',
      accent: '#ff8c5a',
      accentSoft: '#ffc4a3',
      glow: '255,130,70',
    },
  },
  {
    name: 'Frost Vault',
    cols: 25,
    rows: 17,
    shadows: 2,
    coins: 19,
    flasks: 5,
    oilScale: 1.3,
    braid: 0.08,
    theme: {
      floorA: '#24344a',
      floorB: '#202e42',
      floorLine: '#16202f',
      wallTop: '#5f7fa8',
      wallFace: '#4a678c',
      wallEdge: '#7d9cc4',
      wallShadow: '#101a28',
      darkness: '#050a12',
      accent: '#9fd8ff',
      accentSoft: '#d3efff',
      glow: '140,200,255',
    },
  },
  {
    name: 'Gilded Vault',
    cols: 27,
    rows: 19,
    shadows: 3,
    coins: 22,
    flasks: 5,
    oilScale: 1.45,
    braid: 0.07,
    theme: {
      floorA: '#38301f',
      floorB: '#322b1c',
      floorLine: '#211c11',
      wallTop: '#8a7440',
      wallFace: '#6e5c32',
      wallEdge: '#a98f52',
      wallShadow: '#1c170c',
      darkness: '#0c0903',
      accent: '#ffd95e',
      accentSoft: '#ffedb0',
      glow: '255,205,80',
    },
  },
];

export const BEST_KEY = 'lantern-maze-best-v1';
