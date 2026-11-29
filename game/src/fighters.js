// One fighter: its state, its moves, its hitbox. The match loop in combat.js
// drives two of these; this file knows nothing about the other fighter except
// the facing it is handed each step.
//
// States: idle | walk | jump | crouch | block | attack | hitstun | blockstun |
// knockdown | launched | ko | win. An attack runs startup -> active ->
// recovery in frames; `hitDone` makes sure one swing lands at most once.

import { FIELD, FIGHTER, FIGHTERS, MOVES } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_CROUCH = 'crouch';
export const STATE_BLOCK = 'block';
export const STATE_ATTACK = 'attack';
export const STATE_HITSTUN = 'hitstun';
export const STATE_BLOCKSTUN = 'blockstun';
export const STATE_KNOCKDOWN = 'knockdown';
export const STATE_LAUNCHED = 'launched';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

/** A fresh fighter standing at `x`, facing `facing` (1 = right, -1 = left). */
export function createFighter(defId, x, facing) {
  const def = FIGHTERS[defId];
  return {
    defId,
    def,
    x,
    y: FIELD.groundY,
    vx: 0,
    vy: 0,
    facing,
    state: STATE_IDLE,
    stateT: 0,
    health: FIGHTER.health,
    meter: 0,
    move: null,
    moveT: 0,
    hitDone: false,
    specialSpawned: false,
    blocking: false,
    crouchBlocking: false,
    airborne: false,
    roundWins: 0,
    animT: 0,
  };
}

/** The fighter's body height right now (crouching is a smaller target). */
export function bodyHeight(f) {
  if (f.state === STATE_CROUCH || f.state === STATE_BLOCK && f.crouchBlocking) return FIGHTER.crouchHeight;
  if (f.state === STATE_KNOCKDOWN || f.state === STATE_KO) return 46;
  return FIGHTER.standHeight;
}

/** Whether this fighter is in a state that can act (move, block, attack). */
export function canAct(f) {
  return f.state === STATE_IDLE || f.state === STATE_WALK || f.state === STATE_CROUCH || f.state === STATE_BLOCK;
}

/** Whether this fighter is standing on the ground (not jumping or launched). */
export function grounded(f) {
  return !f.airborne && f.y >= FIELD.groundY;
}

/**
 * Begin a move: sets the attack state, spends meter for the special, and
 * returns false when the move cannot start (special without enough meter).
 */
export function startMove(f, moveId) {
  const move = MOVES[moveId];
  if (!move) return false;
  if (moveId === 'special' && f.meter < FIGHTER.specialCost) return false;
  if (moveId === 'special') f.meter -= FIGHTER.specialCost;
  f.move = move;
  f.moveT = 0;
  f.hitDone = false;
  f.specialSpawned = false;
  f.state = STATE_ATTACK;
  f.stateT = 0;
  f.vx = 0;
  return true;
}

/** Which phase of its attack the fighter is in: startup, active or recovery. */
export function attackPhase(f) {
  if (f.state !== STATE_ATTACK || !f.move) return null;
  if (f.moveT < f.move.startup) return 'startup';
  if (f.moveT < f.move.startup + f.move.active) return 'active';
  return 'recovery';
}

/** The attack's hitbox this frame, or null when it is not in active frames. */
export function attackBox(f) {
  if (attackPhase(f) !== 'active') return null;
  const move = f.move;
  const front = f.x + f.facing * (FIGHTER.halfWidth - 6);
  const reach = front + f.facing * move.range;
  return {
    x1: Math.min(front, reach),
    x2: Math.max(front, reach),
    height: move.height,
    hitsAir: move.hitsAir,
    move,
  };
}

/** The fighter's body interval, for testing whether an attack box overlaps it. */
export function bodyBox(f) {
  const h = bodyHeight(f);
  return { x1: f.x - FIGHTER.halfWidth, x2: f.x + FIGHTER.halfWidth, y1: f.y - h, y2: f.y };
}

/** Put the fighter into hitstun / knockdown / launch after a clean hit. */
export function takeHit(f, move, fromX) {
  f.move = null;
  f.hitDone = false;
  if (move.knockdown) {
    f.state = STATE_KNOCKDOWN;
    f.stateT = 0;
    f.vx = (f.x < fromX ? -1 : 1) * 260;
  } else if (move.launch) {
    f.state = STATE_LAUNCHED;
    f.stateT = 0;
    f.vy = -720;
    f.airborne = true;
    f.vx = (f.x < fromX ? -1 : 1) * 180;
  } else {
    f.state = STATE_HITSTUN;
    f.stateT = 0;
  }
  f.vx = f.state === STATE_HITSTUN ? (f.x < fromX ? -1 : 1) * 120 : f.vx;
}

/** A blocked hit: chip damage, blockstun, and the block spark's owner. */
export function takeBlock(f, move) {
  f.move = null;
  f.hitDone = false;
  f.state = STATE_BLOCKSTUN;
  f.stateT = 0;
  f.health = Math.max(0, f.health - FIGHTER.chipDamage);
}

/** Fall over for the K.O.: the loser stays down, the winner strikes a pose. */
export function knockOut(f) {
  f.state = STATE_KO;
  f.stateT = 0;
  f.move = null;
  f.vx = 0;
  f.vy = 0;
}

/** Add meter, clamped to the cap. */
export function addMeter(f, amount) {
  f.meter = Math.min(FIGHTER.meterMax, Math.max(0, f.meter + amount));
}

/**
 * Advance one fighter one fixed step from its input. `facing` is where the
 * opponent stands (1 = opponent to the right). Returns 'jump' on the frame
 * the fighter leaves the ground, so the caller can play the sound.
 */
export function stepFighter(f, input, facing, dt) {
  f.animT += dt;
  f.stateT += 1;

  // Timed states run themselves out, then the fighter is idle again.
  if (f.state === STATE_HITSTUN) {
    f.x += f.vx * dt;
    f.vx *= 0.88;
    clampToStage(f);
    if (f.stateT >= (f.hitstunFrames || 10)) { f.state = STATE_IDLE; f.stateT = 0; f.vx = 0; }
    else return null;
  }
  if (f.state === STATE_BLOCKSTUN) {
    if (f.stateT >= FIGHTER.blockstunFrames) { f.state = STATE_IDLE; f.stateT = 0; }
    else return null;
  }
  if (f.state === STATE_KNOCKDOWN) {
    if (f.stateT >= 42) { f.state = STATE_IDLE; f.stateT = 0; f.vx = 0; }
    else { f.x += f.vx * dt; f.vx *= 0.86; clampToStage(f); return null; }
  }
  if (f.state === STATE_LAUNCHED) {
    f.vy += FIGHTER.gravity * dt;
    f.y += f.vy * dt;
    f.x += f.vx * dt;
    if (f.y >= FIELD.groundY) {
      f.y = FIELD.groundY;
      f.vy = 0;
      f.airborne = false;
      f.state = STATE_KNOCKDOWN;
      f.stateT = 0;
      f.vx = 0;
    }
    clampToStage(f);
    return null;
  }
  if (f.state === STATE_KO || f.state === STATE_WIN) return null;

  if (f.state === STATE_ATTACK) {
    f.moveT += 1;
    // The special's projectile leaves the hands at the end of startup, not
    // on the press — the opponent gets the full 14-frame warning.
    if (f.move.id === 'special' && !f.specialSpawned && f.moveT >= f.move.startup) {
      f.specialSpawned = true;
      return 'special';
    }
    const total = f.move.startup + f.move.active + f.move.recovery;
    if (f.moveT >= total) {
      f.state = STATE_IDLE;
      f.stateT = 0;
      f.move = null;
    }
    return null;
  }

  if (f.state === STATE_JUMP) {
    f.vy += FIGHTER.gravity * dt;
    f.y += f.vy * dt;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    f.x += dir * f.def.walkSpeed * 0.85 * dt;
    if (f.y >= FIELD.groundY) {
      f.y = FIELD.groundY;
      f.vy = 0;
      f.airborne = false;
      f.state = STATE_IDLE;
      f.stateT = 0;
    }
    clampToStage(f);
    return null;
  }

  // Grounded and free: face the opponent, then walk / jump / crouch / block / attack.
  f.facing = facing;
  const backHeld = facing === 1 ? input.left : input.right;
  const fwdHeld = facing === 1 ? input.right : input.left;

  // A fresh attack press starts a move (sweep and launcher are combos).
  // The special's projectile spawns at the end of startup (see the attack
  // branch above), so this only reports that the move began.
  if (input.special) {
    if (startMove(f, 'special')) return 'specialStart';
  } else if (input.heavy) {
    if (input.down) { if (startMove(f, 'sweep')) return 'sweep'; }
    else if (input.up) { if (startMove(f, 'launcher')) return 'launcher'; }
    else if (startMove(f, 'heavy')) return 'heavy';
  } else if (input.jab) {
    if (startMove(f, 'jab')) return 'jab';
  }

  if (input.up && grounded(f)) {
    f.state = STATE_JUMP;
    f.stateT = 0;
    f.vy = f.def.jumpVelocity;
    f.airborne = true;
    return 'jump';
  }

  if (backHeld) {
    f.state = STATE_BLOCK;
    f.blocking = true;
    f.crouchBlocking = !!input.down;
    f.stateT = 0;
    f.vx = 0;
    return null;
  }
  f.blocking = false;
  f.crouchBlocking = false;

  if (input.down) {
    f.state = STATE_CROUCH;
    f.stateT = 0;
    f.vx = 0;
    return null;
  }

  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (dir !== 0) {
    f.state = STATE_WALK;
    f.x += dir * f.def.walkSpeed * dt;
    clampToStage(f);
    return null;
  }

  f.state = STATE_IDLE;
  f.vx = 0;
  return null;
}

function clampToStage(f) {
  const min = 60 + FIGHTER.halfWidth;
  const max = FIELD.width - 60 - FIGHTER.halfWidth;
  if (f.x < min) f.x = min;
  if (f.x > max) f.x = max;
}
