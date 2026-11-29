// Tumbleworks — a gravity-yard physics sandbox.
// Every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule
// below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 640 };
export const STEP = 1 / 60;
export const GRAVITY = 1500;
export const MAX_PARTS = 26;

export const TOOLS = [
  { id: 'select', key: '1', name: 'Move', hint: 'Drag parts around' },
  { id: 'ball', key: '2', name: 'Ball', hint: 'Heavy steel ball' },
  { id: 'plank', key: '3', name: 'Plank', hint: 'Wooden beam, R rotates' },
  { id: 'wheel', key: '4', name: 'Wheel', hint: 'Rolls freely' },
  { id: 'crate', key: '5', name: 'Crate', hint: 'The cargo to deliver' },
  { id: 'spring', key: '6', name: 'Spring', hint: 'Bounces things up' },
  { id: 'rope', key: '7', name: 'Rope', hint: 'Click two parts to tie them' },
  { id: 'rocket', key: '8', name: 'Rocket', hint: 'Thrust while running' },
  { id: 'bomb', key: '9', name: 'Bomb', hint: 'Boom on hard impact' },
  { id: 'bolt', key: '0', name: 'Bolt', hint: 'Click two parts to weld them' },
  { id: 'erase', key: 'X', name: 'Erase', hint: 'Click a part to remove it' },
];

/** Cost in parts-count of each placed piece (all cost 1). */
export const PART_DEFS = {
  ball: { shape: 'circle', r: 22, mass: 14, rest: 0.2, fric: 0.15, color: '#8d9bb5' },
  plank: { shape: 'box', w: 150, h: 8, mass: 3, rest: 0.1, fric: 0.7, color: '#c98f4e' },
  wheel: { shape: 'circle', r: 26, mass: 4, rest: 0.2, fric: 0.15, color: '#3d4454' },
  crate: { shape: 'box', w: 46, h: 46, mass: 4, rest: 0.05, fric: 0.1, color: '#e0a458' },
  spring: { shape: 'box', w: 54, h: 20, mass: 8, rest: 0.95, fric: 0.5, color: '#e5534b' },
  rocket: { shape: 'box', w: 34, h: 58, mass: 3, rest: 0.1, fric: 0.4, color: '#d8dee9' },
  bomb: { shape: 'circle', r: 20, mass: 4, rest: 0.2, fric: 0.5, color: '#23272f' },
};

export const PALETTE = {
  skyTop: '#7ec8e3',
  skyBottom: '#dff3fb',
  hillFar: '#a8d5a2',
  hillNear: '#7fb069',
  ground: '#8a6b46',
  groundTop: '#5da24a',
  grid: 'rgba(255,255,255,0.16)',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f5f9',
  muted: '#aab4c4',
  accent: '#ffb703',
  accent2: '#2ec4b6',
  danger: '#e5534b',
  flag: '#ffb703',
  star: '#ffd60a',
  ghost: 'rgba(255,255,255,0.45)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
export const STARS_KEY = 'tumbleworks.stars';
