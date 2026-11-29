// Ember Clash — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A round lasts 60 seconds of fighting time (intro and K.O. do not count). */
export const ROUND_SECONDS = 60;

/** First fighter to this many round wins takes the match (best of 3). */
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  halfWidth: 34,
  standHeight: 148,
  crouchHeight: 96,
  walkSpeed: 225,
  jumpVelocity: -860,
  gravity: 2500,
  health: 100,
  meterMax: 100,
  specialCost: 50,
  meterOnHitDealt: 8,
  meterOnHitTaken: 4,
  meterOnBlocked: 2,
  chipDamage: 1,
  blockstunFrames: 8,
};

/**
 * Frame data, one entry per move. startup/active/recovery are in frames.
 * height: 'mid' hits a grounded standing or crouching fighter, 'low' hits a
 * grounded fighter (only a crouch-block stops it), 'high' hits a standing or
 * jumping fighter (a crouch ducks under it). hitsAir: the move can catch a
 * jumping fighter. knockdown: the loser goes down and must get back up.
 */
export const MOVES = {
  jab: {
    id: 'jab', name: 'Jab', startup: 4, active: 3, recovery: 7,
    range: 92, damage: 4, height: 'mid', hitsAir: false,
    hitstop: 3, hitstun: 10, knockdown: false, launch: false,
  },
  heavy: {
    id: 'heavy', name: 'Heavy Slash', startup: 10, active: 4, recovery: 16,
    range: 128, damage: 9, height: 'mid', hitsAir: false,
    hitstop: 5, hitstun: 14, knockdown: false, launch: false,
  },
  sweep: {
    id: 'sweep', name: 'Sweep', startup: 9, active: 4, recovery: 18,
    range: 118, damage: 7, height: 'low', hitsAir: false,
    hitstop: 5, hitstun: 12, knockdown: true, launch: false,
  },
  launcher: {
    id: 'launcher', name: 'Launcher', startup: 12, active: 5, recovery: 20,
    range: 112, damage: 8, height: 'high', hitsAir: true,
    hitstop: 5, hitstun: 14, knockdown: false, launch: true,
  },
  special: {
    id: 'special', name: 'Ember Burst', startup: 14, active: 1, recovery: 22,
    range: 0, damage: 12, height: 'mid', hitsAir: true,
    hitstop: 7, hitstun: 16, knockdown: false, launch: false,
    projectile: true, cost: 50,
  },
};

/** Per-fighter flavour on top of the shared frame data. */
export const FIGHTERS = {
  pyra: {
    id: 'pyra',
    name: 'PYRA',
    title: 'the Ember Knight',
    walkSpeed: 210,
    jumpVelocity: -840,
    specialName: 'Ember Burst',
    projectileSpeed: 620,
    projectileName: 'fireball',
    colours: {
      main: '#e8442e', dark: '#8f1f12', light: '#ff9a3d',
      accent: '#ffc53d', skin: '#f2c19b', trim: '#ffd166',
    },
    silhouette: 'broad',
    weapon: 'sword',
  },
  gale: {
    id: 'gale',
    name: 'GALE',
    title: 'the Storm Monk',
    walkSpeed: 252,
    jumpVelocity: -900,
    specialName: 'Storm Blade',
    projectileSpeed: 700,
    projectileName: 'windblade',
    colours: {
      main: '#1fa8a0', dark: '#0d5c66', light: '#6fe3d8',
      accent: '#9ff5e4', skin: '#e8b98a', trim: '#bff3ea',
    },
    silhouette: 'slim',
    weapon: 'fists',
  },
};

/** Keyboard: P1 on the left-hand cluster, P2 on arrows + , . / — no overlap. */
export const KEYS = {
  p1: {
    left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
    jab: 'KeyF', heavy: 'KeyG', special: 'KeyH',
  },
  p2: {
    left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
    jab: 'Comma', heavy: 'Period', special: 'Slash',
  },
  confirm: ['Space', 'Enter'],
  pause: ['KeyP', 'Escape'],
  restart: ['KeyR'],
  mute: ['KeyM'],
  mode1: ['Digit1', 'Numpad1'],
  mode2: ['Digit2', 'Numpad2'],
  mode3: ['Digit3', 'Numpad3'],
};

export const PALETTE = {
  skyTop: '#2b1b4d',
  skyMid: '#b83a4b',
  skyLow: '#ff8a3d',
  sun: '#ffd166',
  skylineFar: '#4a2b52',
  skylineNear: '#33203f',
  roof: '#3a2a33',
  roofEdge: '#241a20',
  roofTile: '#4a3640',
  panel: '#1d1420',
  panelEdge: '#5a3a44',
  text: '#fff3e0',
  muted: '#d8a58c',
  barBack: '#2a1218',
  barP1: '#ff5a2e',
  barP2: '#2ec4b6',
  meterP1: '#ffc53d',
  meterP2: '#7ef0e0',
  timer: '#ffd166',
  spark: '#ffe066',
  blockSpark: '#8fd8ff',
  ko: '#ff3b30',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the match-win tally is kept between visits (this browser only). */
export const WINS_KEY = 'ember-clash.wins';
