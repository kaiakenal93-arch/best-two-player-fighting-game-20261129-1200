// The match: two fighters, a timer, best-of-3 rounds, projectiles, hitstop,
// particles and banners. combat.js owns the rules that need both fighters at
// once — hit resolution, blocking, chip damage, knockdown, round flow — and
// calls into fighters.js for the per-fighter state.
//
// Phases: 'intro' (ROUND N — FIGHT!) -> 'fight' -> 'ko' (slow-mo) or
// 'timeup' -> 'roundEnd' (winner banner) -> next 'intro', or 'matchEnd'.

import { FIELD, FIGHTER, MOVES, ROUND_SECONDS, ROUNDS_TO_WIN, STEP } from './config.js';
import {
  STATE_ATTACK, STATE_BLOCK, STATE_BLOCKSTUN, STATE_HITSTUN, STATE_IDLE, STATE_KO,
  STATE_KNOCKDOWN, STATE_LAUNCHED, STATE_WIN, addMeter, attackBox, bodyBox,
  bodyHeight, createFighter, grounded, knockOut, startMove, stepFighter,
  takeBlock, takeHit,
} from './fighters.js';

export const PHASE_INTRO = 'intro';
export const PHASE_FIGHT = 'fight';
export const PHASE_KO = 'ko';
export const PHASE_TIMEUP = 'timeup';
export const PHASE_ROUND_END = 'roundEnd';
export const PHASE_MATCH_END = 'matchEnd';

const INTRO_FRAMES = 70;
const KO_FRAMES = 72;
const ROUND_END_FRAMES = 110;
const TIMEUP_FRAMES = 80;

/** A fresh match. `mode` is '1p' | '2p' | 'demo'. */
export function createMatch(mode, random) {
  return {
    mode,
    random,
    p1: createFighter('pyra', 400, 1),
    p2: createFighter('gale', 880, -1),
    phase: PHASE_INTRO,
    phaseT: 0,
    round: 1,
    timer: ROUND_SECONDS,
    timerFrames: ROUND_SECONDS * 60,
    hitstop: 0,
    shake: 0,
    timeScale: 1,
    projectiles: [],
    particles: [],
    floats: [],
    banner: null,
    bannerT: 0,
    winner: null,
    matchWinner: null,
    roundResult: null,
    frame: 0,
    events: [],
  };
}

function pushEvent(match, type, data) {
  match.events.push({ type, ...data });
}

/** A burst of sparks at (x, y): star points flying out, fighter-coloured. */
export function spawnSparks(match, x, y, colour, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const angle = match.random() * Math.PI * 2;
    const v = speed * (0.4 + match.random() * 0.8);
    match.particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 60,
      life: 14 + match.random() * 10, maxLife: 24, colour, size: 3 + match.random() * 4,
    });
  }
}

function spawnBlockSpark(match, x, y) {
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (match.random() - 0.5) * 1.6;
    const v = 160 + match.random() * 160;
    match.particles.push({
      kind: 'spark', x, y,
      vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
      life: 10 + match.random() * 6, maxLife: 16, colour: '#8fd8ff', size: 3 + match.random() * 3,
    });
  }
  match.floats.push({ x, y: y - 46, text: 'BLOCK', life: 26, maxLife: 26, colour: '#8fd8ff' });
}

function spawnDust(match, x, y) {
  for (let i = 0; i < 6; i += 1) {
    match.particles.push({
      kind: 'dust', x: x + (match.random() - 0.5) * 40, y,
      vx: (match.random() - 0.5) * 90, vy: -20 - match.random() * 40,
      life: 16 + match.random() * 8, maxLife: 24, colour: '#c9a58c', size: 4 + match.random() * 4,
    });
  }
}

/** Whether `defender` is blocking this move right now (standing vs low). */
export function isBlocking(defender, move) {
  if (defender.state !== STATE_BLOCK || !defender.blocking) return false;
  if (move.height === 'low') return defender.crouchBlocking;
  if (move.height === 'high') return !defender.crouchBlocking;
  return true;
}

/** Does the attack box overlap the defender's body? */
function boxHits(box, defender) {
  const body = bodyBox(defender);
  if (box.x2 < body.x1 || box.x1 > body.x2) return false;
  if (defender.airborne && !box.hitsAir) return false;
  if (!defender.airborne) {
    if (box.height === 'high' && defender.state === 'crouch') return false;
    if (box.height === 'high' && bodyHeight(defender) <= 100) return false;
  }
  return true;
}

/** Resolve one attacker's active frames against the defender. */
function resolveAttack(match, attacker, defender) {
  const box = attackBox(attacker);
  if (!box || attacker.hitDone) return;
  if (!boxHits(box, defender)) return;
  attacker.hitDone = true;
  const move = box.move;
  const hitX = defender.x - defender.facing * 20;
  const hitY = defender.y - bodyHeight(defender) * 0.62;

  if (isBlocking(defender, move)) {
    takeBlock(defender, move);
    addMeter(attacker, FIGHTER.meterOnBlocked);
    addMeter(defender, FIGHTER.meterOnBlocked);
    spawnBlockSpark(match, hitX, hitY);
    match.hitstop = Math.max(match.hitstop, 3);
    pushEvent(match, 'block', { by: attacker.defId, move: move.id });
    return;
  }

  defender.health = Math.max(0, defender.health - move.damage);
  takeHit(defender, move, attacker.x);
  defender.hitstunFrames = move.hitstun;
  addMeter(attacker, FIGHTER.meterOnHitDealt);
  addMeter(defender, FIGHTER.meterOnHitTaken);
  spawnSparks(match, hitX, hitY, attacker.def.colours.light, move.damage >= 9 ? 16 : 10, 320);
  if (move.damage >= 7) {
    match.floats.push({ x: hitX, y: hitY - 30, text: String(move.damage), life: 30, maxLife: 30, colour: '#ffe066' });
    match.shake = Math.max(match.shake, move.damage >= 9 ? 4 : 2);
  }
  match.hitstop = Math.max(match.hitstop, move.hitstop);
  pushEvent(match, 'hit', { by: attacker.defId, move: move.id, damage: move.damage });
  if (defender.health <= 0) endRoundByKo(match, attacker, defender);
}

/** A projectile (fireball / wind blade) travelling across the stage. */
function spawnProjectile(match, owner) {
  const dir = owner.facing;
  match.projectiles.push({
    x: owner.x + dir * 60,
    y: owner.y - 96,
    vx: dir * owner.def.projectileSpeed,
    owner: owner.defId,
    damage: MOVES.special.damage,
    colour: owner.def.colours.light,
    kind: owner.def.projectileName,
    life: 240,
  });
  pushEvent(match, 'special', { by: owner.defId });
}

function stepProjectiles(match, dt) {
  for (const p of match.projectiles) {
    p.x += p.vx * dt;
    p.life -= 1;
  }
  match.projectiles = match.projectiles.filter((p) => p.life > 0 && p.x > -40 && p.x < FIELD.width + 40);
  for (const p of match.projectiles) {
    const defender = p.owner === 'pyra' ? match.p2 : match.p1;
    if (defender.state === STATE_KO) continue;
    const body = bodyBox(defender);
    if (p.x > body.x1 - 8 && p.x < body.x2 + 8 && p.y > body.y1 && p.y < body.y2) {
      const move = MOVES.special;
      const hitX = defender.x;
      const hitY = p.y;
      match.projectiles = match.projectiles.filter((q) => q !== p);
      if (isBlocking(defender, move)) {
        takeBlock(defender, move);
        addMeter(defender, FIGHTER.meterOnBlocked);
        spawnBlockSpark(match, hitX, hitY);
        match.hitstop = Math.max(match.hitstop, 3);
        pushEvent(match, 'block', { by: p.owner, move: 'special' });
      } else {
        defender.health = Math.max(0, defender.health - move.damage);
        takeHit(defender, move, p.x - Math.sign(p.vx) * 10);
        defender.hitstunFrames = move.hitstun;
        addMeter(defender, FIGHTER.meterOnHitTaken);
        spawnSparks(match, hitX, hitY, p.colour, 18, 380);
        match.floats.push({ x: hitX, y: hitY - 30, text: String(move.damage), life: 30, maxLife: 30, colour: '#ffe066' });
        match.shake = 5;
        match.hitstop = Math.max(match.hitstop, move.hitstop);
        pushEvent(match, 'hit', { by: p.owner, move: 'special', damage: move.damage });
        if (defender.health <= 0) {
          const attacker = p.owner === 'pyra' ? match.p1 : match.p2;
          endRoundByKo(match, attacker, defender);
        }
      }
    }
  }
}

function stepParticles(match, dt) {
  for (const pt of match.particles) {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 500 * dt;
    pt.life -= 1;
  }
  match.particles = match.particles.filter((pt) => pt.life > 0);
  for (const fl of match.floats) {
    fl.y -= 42 * dt;
    fl.life -= 1;
  }
  match.floats = match.floats.filter((fl) => fl.life > 0);
  if (match.shake > 0) match.shake = Math.max(0, match.shake - 0.35);
}

/** Keep the fighters from walking through each other; push both apart. */
function separateFighters(match) {
  const a = match.p1;
  const b = match.p2;
  const minGap = FIGHTER.halfWidth * 2 - 6;
  const gap = b.x - a.x;
  if (Math.abs(gap) >= minGap) return;
  const push = (minGap - Math.abs(gap)) / 2;
  const dir = gap >= 0 ? 1 : -1;
  if (grounded(a) && grounded(b)) {
    a.x -= dir * push;
    b.x += dir * push;
  } else if (grounded(a)) {
    b.x += dir * push * 2;
  } else if (grounded(b)) {
    a.x -= dir * push * 2;
  }
  const min = 60 + FIGHTER.halfWidth;
  const max = FIELD.width - 60 - FIGHTER.halfWidth;
  a.x = Math.min(max, Math.max(min, a.x));
  b.x = Math.min(max, Math.max(min, b.x));
}

function startRound(match) {
  match.p1 = createFighter('pyra', 400, 1);
  match.p2 = createFighter('gale', 880, -1);
  match.p1.roundWins = match.roundWinsP1 || 0;
  match.p2.roundWins = match.roundWinsP2 || 0;
  match.projectiles = [];
  match.timer = ROUND_SECONDS;
  match.timerFrames = ROUND_SECONDS * 60;
  match.phase = PHASE_INTRO;
  match.phaseT = 0;
  match.timeScale = 1;
  match.banner = match.round === 3 ? 'FINAL ROUND' : `ROUND ${match.round}`;
  match.bannerT = 0;
  match.winner = null;
  match.roundResult = null;
}

function awardRound(match, winner, loser, how) {
  winner.roundWins += 1;
  if (winner.defId === 'pyra') match.roundWinsP1 = winner.roundWins;
  else match.roundWinsP2 = winner.roundWins;
  match.winner = winner;
  match.roundResult = {
    winner: winner.def.name,
    winnerId: winner.defId,
    loser: loser.def.name,
    how,
    round: match.round,
    p1Wins: match.p1.roundWins,
    p2Wins: match.p2.roundWins,
  };
}

function endRoundByKo(match, attacker, defender) {
  if (match.phase !== PHASE_FIGHT) return;
  knockOut(defender);
  attacker.state = STATE_WIN;
  attacker.stateT = 0;
  attacker.move = null;
  awardRound(match, attacker, defender, 'ko');
  match.phase = PHASE_KO;
  match.phaseT = 0;
  match.timeScale = 0.25;
  match.banner = 'K.O.';
  match.bannerT = 0;
  match.shake = 8;
  spawnSparks(match, defender.x, defender.y - 80, attacker.def.colours.light, 26, 460);
  pushEvent(match, 'ko', { by: attacker.defId });
}

function endRoundByTimeout(match) {
  if (match.phase !== PHASE_FIGHT) return;
  const a = match.p1;
  const b = match.p2;
  match.banner = 'TIME UP';
  match.bannerT = 0;
  if (a.health === b.health) {
    match.roundResult = { winner: null, how: 'draw', round: match.round, p1Wins: a.roundWins, p2Wins: b.roundWins };
    match.phase = PHASE_TIMEUP;
    match.phaseT = 0;
    pushEvent(match, 'timeout-draw', {});
    return;
  }
  const winner = a.health > b.health ? a : b;
  const loser = winner === a ? b : a;
  winner.state = STATE_WIN;
  winner.stateT = 0;
  winner.move = null;
  loser.state = STATE_IDLE;
  awardRound(match, winner, loser, 'timeout');
  match.phase = PHASE_TIMEUP;
  match.phaseT = 0;
  pushEvent(match, 'timeout', { by: winner.defId });
}

/** After the round-end banner: next round, or the match is over. */
function advanceAfterRound(match) {
  if (match.roundResult && match.roundResult.how === 'draw') {
    startRound(match);
    return;
  }
  const p1Wins = match.p1.roundWins;
  const p2Wins = match.p2.roundWins;
  if (p1Wins >= ROUNDS_TO_WIN || p2Wins >= ROUNDS_TO_WIN) {
    match.matchWinner = p1Wins >= ROUNDS_TO_WIN ? match.p1 : match.p2;
    match.phase = PHASE_MATCH_END;
    match.phaseT = 0;
    match.banner = `${match.matchWinner.def.name} WINS THE MATCH`;
    match.bannerT = 0;
    pushEvent(match, 'match', { by: match.matchWinner.defId });
    return;
  }
  match.round += 1;
  startRound(match);
}

/**
 * Advance the whole match one fixed step. `in1` / `in2` are the per-fighter
 * input objects (see input.js). Returns the events that fired this step
 * (hit, block, ko, ...) so the caller can play sounds and announce.
 */
export function stepMatch(match, in1, in2, dt) {
  match.events = [];
  match.frame += 1;
  match.phaseT += 1;
  if (match.bannerT < 10000) match.bannerT += 1;

  if (match.phase === PHASE_INTRO) {
    if (match.phaseT === 30) {
      match.banner = 'FIGHT!';
      match.bannerT = 0;
      pushEvent(match, 'fight', {});
    }
    if (match.phaseT >= INTRO_FRAMES) {
      match.phase = PHASE_FIGHT;
      match.phaseT = 0;
      match.banner = null;
    }
    stepParticles(match, dt);
    return match.events;
  }

  if (match.phase === PHASE_KO) {
    // Slow-mo: fighters barely move, the loser sinks, sparks drift.
    stepParticles(match, dt * 0.25);
    if (match.phaseT >= KO_FRAMES) {
      match.timeScale = 1;
      match.phase = PHASE_ROUND_END;
      match.phaseT = 0;
      match.banner = match.roundResult
        ? `${match.roundResult.winner} WINS — ROUND ${match.roundResult.round}`
        : null;
      match.bannerT = 0;
    }
    return match.events;
  }

  if (match.phase === PHASE_TIMEUP) {
    stepParticles(match, dt);
    if (match.phaseT >= TIMEUP_FRAMES) {
      match.phase = PHASE_ROUND_END;
      match.phaseT = 0;
      match.banner = match.roundResult && match.roundResult.winner
        ? `${match.roundResult.winner} WINS — ROUND ${match.roundResult.round}`
        : 'DRAW — ROUND AGAIN';
      match.bannerT = 0;
    }
    return match.events;
  }

  if (match.phase === PHASE_ROUND_END) {
    stepParticles(match, dt);
    if (match.phaseT >= ROUND_END_FRAMES) advanceAfterRound(match);
    return match.events;
  }

  if (match.phase === PHASE_MATCH_END) {
    stepParticles(match, dt);
    return match.events;
  }

  // PHASE_FIGHT
  if (match.hitstop > 0) {
    match.hitstop -= 1;
    stepParticles(match, dt);
    return match.events;
  }

  match.timerFrames -= 1;
  match.timer = Math.max(0, match.timerFrames / 60);
  if (match.timerFrames <= 0) {
    endRoundByTimeout(match);
    return match.events;
  }

  const f1 = stepFighter(match.p1, in1, match.p2.x >= match.p1.x ? 1 : -1, dt);
  const f2 = stepFighter(match.p2, in2, match.p1.x >= match.p2.x ? 1 : -1, dt);
  if (f1 === 'special') spawnProjectile(match, match.p1);
  if (f2 === 'special') spawnProjectile(match, match.p2);
  if (f1 === 'jump') pushEvent(match, 'jump', { by: 'pyra' });
  if (f2 === 'jump') pushEvent(match, 'jump', { by: 'gale' });
  if ((f1 === 'jab' || f1 === 'heavy' || f1 === 'sweep' || f1 === 'launcher') && match.p1.move) {
    pushEvent(match, 'swing', { by: 'pyra', move: f1 });
    if (f1 === 'sweep' || f1 === 'launcher') spawnDust(match, match.p1.x, FIELD.groundY);
  }
  if ((f2 === 'jab' || f2 === 'heavy' || f2 === 'sweep' || f2 === 'launcher') && match.p2.move) {
    pushEvent(match, 'swing', { by: 'gale', move: f2 });
    if (f2 === 'sweep' || f2 === 'launcher') spawnDust(match, match.p2.x, FIELD.groundY);
  }

  separateFighters(match);
  resolveAttack(match, match.p1, match.p2);
  if (match.phase === PHASE_FIGHT) resolveAttack(match, match.p2, match.p1);
  stepProjectiles(match, dt);
  stepParticles(match, dt);
  return match.events;
}

/** Reset the whole match (rematch) without changing the mode. */
export function resetMatch(match) {
  match.round = 1;
  match.roundWinsP1 = 0;
  match.roundWinsP2 = 0;
  match.matchWinner = null;
  match.winner = null;
  match.roundResult = null;
  match.hitstop = 0;
  match.shake = 0;
  match.timeScale = 1;
  match.projectiles = [];
  match.particles = [];
  match.floats = [];
  startRound(match);
}
