// The screenshot scenes behind ?shot=title|fight|special|ko. Each one plays
// the real rules forward from a fresh match for a fixed number of steps,
// steered by the CPU AI on both sides, then stages the exact beat the shot
// is about (a heavy landing, a fireball mid-flight, a K.O.) with the real
// match state — the same seed always gives the same frame.

import { FIELD, MOVES, STEP } from './config.js';
import {
  PHASE_FIGHT, PHASE_ROUND_END, spawnSparks, stepMatch,
} from './combat.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_HITSTUN } from './fighters.js';
import { neutralInput } from './input.js';
import { autopilotInput, createAI } from './ai.js';

const TITLE_SECONDS = 5;
const FIGHT_SECONDS = 19;
const DEMO_WARMUP_FRAMES = 60 * 6;

/** Run a demo fight (both fighters AI) for `frames` steps. */
function runDemo(match, frames, script) {
  const ai1 = createAI('pyra');
  const ai2 = createAI('gale');
  for (let frame = 0; frame < frames; frame += 1) {
    if (match.phase === 'matchEnd') break;
    const in1 = autopilotInput(match, 'p1', frame, script || [], ai1);
    const in2 = autopilotInput(match, 'p2', frame, script || [], ai2);
    stepMatch(match, in1, in2, STEP);
  }
}

/** The title screen: the attract loop runs behind the logo. */
function stageTitle(match) {
  runDemo(match, TITLE_SECONDS * 60, []);
  return { screen: 'title', wins: { p1: 0, p2: 0 } };
}

/**
 * Mid-combat: Gale's heavy lands on Pyra, both health bars part-drained,
 * meters showing, timer at ~41 s.
 */
function stageFight(match) {
  runDemo(match, FIGHT_SECONDS * 60, []);
  // The demo fight already traded real blows; pin the readable numbers.
  match.phase = PHASE_FIGHT;
  match.phaseT = 0;
  match.timerFrames = 41 * 60;
  match.timer = 41;
  match.p1.health = 70;
  match.p2.health = 55;
  match.p1.meter = 38;
  match.p2.meter = 62;
  // Gale mid-heavy, first active frame; Pyra reeling from it.
  match.p2.x = match.p1.x + 92;
  match.p2.facing = -1;
  match.p1.facing = 1;
  match.p2.state = STATE_ATTACK;
  match.p2.move = MOVES.heavy;
  match.p2.moveT = MOVES.heavy.startup;
  match.p2.stateT = 0;
  match.p2.hitDone = true;
  match.p1.state = STATE_HITSTUN;
  match.p1.stateT = 2;
  match.p1.hitstunFrames = 14;
  match.p1.move = null;
  spawnSparks(match, match.p1.x + 20, match.p1.y - 92, match.p2.def.colours.light, 16, 320);
  return { screen: 'play', wins: { p1: 0, p2: 0 } };
}

/** Pyra's fireball mid-flight; Gale blocking with a block spark. */
function stageSpecial(match) {
  runDemo(match, DEMO_WARMUP_FRAMES, []);
  match.phase = PHASE_FIGHT;
  match.phaseT = 0;
  match.timerFrames = 35 * 60;
  match.timer = 35;
  match.p1.health = 82;
  match.p2.health = 88;
  // Pyra just fired: meter spent (100 -> 50), hands still out.
  match.p1.x = 380;
  match.p2.x = 900;
  match.p1.facing = 1;
  match.p2.facing = -1;
  match.p1.meter = 50;
  match.p2.meter = 24;
  match.p1.state = STATE_ATTACK;
  match.p1.move = MOVES.special;
  match.p1.moveT = MOVES.special.startup + MOVES.special.active;
  match.p1.stateT = 0;
  match.p1.hitDone = true;
  match.projectiles = [{
    // High enough to clear the lantern string, mid-stage, unmistakable.
    x: 660, y: FIELD.groundY - 140, vx: 620, owner: 'pyra',
    damage: MOVES.special.damage, colour: match.p1.def.colours.light,
    kind: 'fireball', life: 200,
  }];
  // Gale holding the block, a fresh block spark on his guard.
  match.p2.state = STATE_BLOCK;
  match.p2.blocking = true;
  match.p2.crouchBlocking = false;
  match.p2.stateT = 0;
  match.p2.move = null;
  spawnSparks(match, match.p2.x - 24, match.p2.y - 96, '#8fd8ff', 16, 300);
  match.floats.push({ x: match.p2.x, y: match.p2.y - 170, text: 'BLOCK', life: 30, maxLife: 30, colour: '#8fd8ff' });
  return { screen: 'play', wins: { p1: 0, p2: 0 } };
}

/**
 * The K.O.: round 2, Pyra already up one round, Gale down for the count,
 * "K.O." over "PYRA WINS — ROUND 2", pips 2–0. The K.O. itself is a real
 * heavy that lands through the real hit resolution.
 */
function stageKo(match) {
  match.round = 2;
  match.roundWinsP1 = 1;
  match.roundWinsP2 = 0;
  match.p1.roundWins = 1;
  match.p2.roundWins = 0;
  runDemo(match, DEMO_WARMUP_FRAMES, []);
  // Set the finish up: Gale on 4 health, Pyra in heavy range.
  match.phase = PHASE_FIGHT;
  match.timerFrames = 23 * 60;
  match.timer = 23;
  match.p1.health = 88;
  match.p2.health = 4;
  match.p1.meter = 71;
  match.p2.meter = 33;
  match.p1.x = 560;
  match.p2.x = 648;
  match.p1.facing = 1;
  match.p2.facing = -1;
  match.p1.state = 'idle';
  match.p1.stateT = 0;
  match.p1.move = null;
  match.p2.state = 'idle';
  match.p2.stateT = 0;
  match.p2.move = null;
  // Pyra swings the heavy; the loop runs it through startup, active and
  // the K.O. slow-mo until the round-end banner is up. Gale stands still
  // for the first 20 frames so the scripted heavy cannot whiff.
  const ai1 = createAI('pyra');
  const ai2 = createAI('gale');
  let guard = 0;
  while (match.phase !== PHASE_ROUND_END && guard < 600) {
    guard += 1;
    const frame = DEMO_WARMUP_FRAMES + guard;
    let in1 = autopilotInput(match, 'p1', frame, [], ai1);
    let in2 = autopilotInput(match, 'p2', frame, [], ai2);
    if (guard === 1) in1 = { left: false, right: false, up: false, down: false, jab: false, heavy: true, special: false };
    if (guard <= 20) in2 = neutralInput();
    stepMatch(match, in1, in2, STEP);
  }
  // Let the round-end banner settle in for a few frames.
  for (let i = 0; i < 24; i += 1) stepMatch(match, autopilotInput(match, 'p1', 0, [], ai1), autopilotInput(match, 'p2', 0, [], ai2), STEP);
  return { screen: 'play', wins: { p1: 1, p2: 0 } };
}

/**
 * Set `match` to the named scene (title, fight, special, ko; any other name
 * is title) and return the screen to draw over it and the win tally to show.
 */
export function stageShot(name, match) {
  if (name === 'fight') return stageFight(match);
  if (name === 'special') return stageSpecial(match);
  if (name === 'ko') return stageKo(match);
  return stageTitle(match);
}

/** The four shot names, in the order they are files. */
export const SHOT_NAMES = ['title', 'fight', 'special', 'ko'];
