// Every tunable number and colour the game uses, in one place: the palette, the grid sizes each
// level is built at, how fast the walker steps, how the torch burns down, and what each tool costs.
// Nothing here draws or decides anything; the other modules read these values.

export const VIEW = { width: 1280, height: 800, margin: 34 };

export const PALETTE = {
  sky: '#070b16',
  skyGlow: '#0d1830',
  floor: '#16294c',
  floorAlt: '#1a3057',
  floorSeen: '#0e1d3a',
  floorSeenAlt: '#112342',
  wall: '#4d9fe0',
  wallSeen: '#2b5786',
  wallTop: '#2f6ea8',
  wallEdge: '#57c8ff',
  ember: '#ff9d4d',
  emberDeep: '#ff5f2e',
  exit: '#7dffb2',
  exitGlow: '#26ff9d',
  key: '#ffd76e',
  player: '#f4fbff',
  playerGlow: '#57c8ff',
  stalker: '#ff4d6d',
  fog: '#04070f',
  text: '#e8f3ff',
  textDim: '#93aecf',
  panel: 'rgba(9, 17, 33, 0.82)',
  panelEdge: 'rgba(87, 200, 255, 0.35)',
  trail: 'rgba(87, 200, 255, 0.20)',
};

/** Levels: each one a grid, a torch burn rate and what it puts in the maze. */
export const LEVELS = [
  { cols: 11, rows: 9, torch: 46, keys: 1, stalkers: 0, braid: 0.0, name: 'The First Descent' },
  { cols: 13, rows: 11, torch: 44, keys: 2, stalkers: 0, braid: 0.12, name: 'Hall of Embers' },
  { cols: 15, rows: 13, torch: 42, keys: 2, stalkers: 1, braid: 0.2, name: 'The Whispering Dark' },
  { cols: 17, rows: 13, torch: 40, keys: 3, stalkers: 2, braid: 0.26, name: 'Ashfall Deep' },
  { cols: 19, rows: 15, torch: 38, keys: 3, stalkers: 3, braid: 0.3, name: 'The Last Lantern' },
];

export const STEP_SECONDS = 0.135;
export const STEP_BUFFER_SECONDS = 0.09;
export const TORCH_MIN_RADIUS = 2.1;
export const TORCH_MAX_RADIUS = 4.6;
export const FLARE_SECONDS = 7.0;
export const FLARE_RADIUS = 6.2;
export const FLARE_PENALTY_SECONDS = 3.0;
export const STALKER_SECONDS_PER_CELL = 0.62;
export const STALKER_SIGHT_CELLS = 5;
export const STALKER_HIT_PENALTY_SECONDS = 6.0;
export const STALKER_HIT_TORCH_SECONDS = 3.0;
export const STALKER_STUN_SECONDS = 1.4;
export const TRAIL_LENGTH = 46;

export const COLORS_BY_LEVEL = ['#57c8ff', '#7dffb2', '#ffd76e', '#ff9d4d', '#c9a7ff'];
