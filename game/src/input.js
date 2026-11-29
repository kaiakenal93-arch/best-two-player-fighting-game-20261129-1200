// Keyboard and pointer input for two fighters on one keyboard.
// Held keys give a steering direction; one-shot presses (jab, heavy,
// special, confirm, pause, restart, mute) are queued as bit flags and taken
// once by the loop, so a press between two frames is never lost and never
// counted twice. P1 uses A/D/W/S + F/G/H, P2 uses arrows + , . / — the two
// sets never overlap, so both players can press at once.

import { KEYS } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;
export const ACTION_MUTE = 8;
export const ACTION_MODE_1P = 16;
export const ACTION_MODE_2P = 32;
export const ACTION_MODE_DEMO = 64;

function emptyHeld() {
  return { left: false, right: false, up: false, down: false };
}

function emptyPresses() {
  return { jab: false, heavy: false, special: false };
}

export function createInput(target) {
  const held = { p1: emptyHeld(), p2: emptyHeld() };
  const presses = { p1: emptyPresses(), p2: emptyPresses() };
  let actions = 0;
  // Where the last pointer press landed, in canvas pixels (title menu clicks).
  let pointer = null;

  function matchKey(code, map) {
    if (code === map.left) return 'left';
    if (code === map.right) return 'right';
    if (code === map.up) return 'up';
    if (code === map.down) return 'down';
    return null;
  }

  window.addEventListener('keydown', (event) => {
    const dir1 = matchKey(event.code, KEYS.p1);
    const dir2 = matchKey(event.code, KEYS.p2);
    if (dir1) {
      held.p1[dir1] = true;
      event.preventDefault();
      return;
    }
    if (dir2) {
      held.p2[dir2] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    if (event.code === KEYS.p1.jab) { presses.p1.jab = true; event.preventDefault(); return; }
    if (event.code === KEYS.p1.heavy) { presses.p1.heavy = true; event.preventDefault(); return; }
    if (event.code === KEYS.p1.special) { presses.p1.special = true; event.preventDefault(); return; }
    if (event.code === KEYS.p2.jab) { presses.p2.jab = true; event.preventDefault(); return; }
    if (event.code === KEYS.p2.heavy) { presses.p2.heavy = true; event.preventDefault(); return; }
    if (event.code === KEYS.p2.special) { presses.p2.special = true; event.preventDefault(); return; }
    if (KEYS.confirm.includes(event.code)) { actions |= ACTION_CONFIRM; event.preventDefault(); return; }
    if (KEYS.pause.includes(event.code)) { actions |= ACTION_PAUSE; event.preventDefault(); return; }
    if (KEYS.restart.includes(event.code)) { actions |= ACTION_RESTART; return; }
    if (KEYS.mute.includes(event.code)) { actions |= ACTION_MUTE; return; }
    if (KEYS.mode1.includes(event.code)) { actions |= ACTION_MODE_1P; return; }
    if (KEYS.mode2.includes(event.code)) { actions |= ACTION_MODE_2P; return; }
    if (KEYS.mode3.includes(event.code)) { actions |= ACTION_MODE_DEMO; return; }
  });

  window.addEventListener('keyup', (event) => {
    const dir1 = matchKey(event.code, KEYS.p1);
    if (dir1) { held.p1[dir1] = false; return; }
    const dir2 = matchKey(event.code, KEYS.p2);
    if (dir2) held.p2[dir2] = false;
  });

  // A key released while the tab is hidden never sends keyup: let go of
  // everything on blur so no fighter walks off on its own.
  window.addEventListener('blur', () => {
    held.p1 = emptyHeld();
    held.p2 = emptyHeld();
  });

  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointer = {
      x: (event.clientX - rect.left) * (target.width / rect.width),
      y: (event.clientY - rect.top) * (target.height / rect.height),
    };
  });

  return {
    /**
     * This step's steering + one-shot presses for one fighter ('p1' or 'p2').
     * The presses are consumed: reading them twice in one step gives nothing
     * the second time.
     */
    fighterInput(which) {
      const h = held[which];
      const p = presses[which];
      const out = {
        left: h.left, right: h.right, up: h.up, down: h.down,
        jab: p.jab, heavy: p.heavy, special: p.special,
      };
      presses[which] = emptyPresses();
      return out;
    },
    /** The one-shot global presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer press, in canvas pixels, consumed on read. */
    takePointer() {
      const taken = pointer;
      pointer = null;
      return taken;
    },
    /** Test/driver hook: queue a press as if the key had been hit. */
    injectPress(which, name) {
      presses[which][name] = true;
    },
    /** Test/driver hook: hold or release a steering key. */
    injectHeld(which, name, value) {
      held[which][name] = value;
    },
  };
}

/** A neutral input object: no steering, no presses. */
export function neutralInput() {
  return { left: false, right: false, up: false, down: false, jab: false, heavy: false, special: false };
}
