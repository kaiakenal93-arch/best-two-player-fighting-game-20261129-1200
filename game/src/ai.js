// The CPU opponent: a small state machine, re-decided every 6 frames, with
// per-round difficulty (it blocks better in later rounds). The same module
// also drives the scripted autopilot behind the deterministic ?shot= scenes:
// the autopilot is just the AI plus a few forced moves at chosen frames.

import { FIGHTER, MOVES } from './config.js';
import { neutralInput } from './input.js';
import { attackPhase, canAct, grounded } from './fighters.js';

const DECIDE_EVERY = 6;

/** Block probability by round: 55% in round 1, 65% in round 2, 75% in round 3. */
function blockChance(round) {
  return round === 1 ? 0.55 : round === 2 ? 0.65 : 0.75;
}

/** How far the fighter likes to stand from its opponent, in pixels. */
function preferredRange(defId) {
  return defId === 'pyra' ? 90 : 70;
}

/**
 * One AI brain. Call it every step; it only re-decides every 6 frames and
 * holds the last decision in between, so the CPU looks deliberate instead
 * of twitchy. Returns a fresh input object for the fighter.
 */
export function createAI(defId) {
  let held = neutralInput();
  let decideIn = 0;

  function decide(match, me, foe) {
    const out = neutralInput();
    const random = match.random;
    if (!canAct(me) || match.phase !== 'fight') return out;

    const dist = Math.abs(foe.x - me.x);
    const dirToFoe = foe.x > me.x ? 1 : -1;
    const toward = dirToFoe === 1 ? 'right' : 'left';
    const away = dirToFoe === 1 ? 'left' : 'right';
    const foePhase = attackPhase(foe);
    const foeMove = foe.move;

    // Block: the opponent is winding up a move close by, and we are on the ground.
    if (foePhase === 'startup' && foeMove && dist < 280 && grounded(me)) {
      if (random() < blockChance(match.round)) {
        out[away] = true;
        if (foeMove.id === 'sweep') out.down = true;
        return out;
      }
    }

    // Special: full meter and the opponent is far away — fire it now.
    if (me.meter >= FIGHTER.specialCost && dist > 300 && grounded(me)) {
      out.special = true;
      return out;
    }

    // Punish: the opponent whiffed a heavy and is recovering, and we are close.
    if (foePhase === 'recovery' && foeMove && foeMove.id === 'heavy' && dist < 150) {
      out.heavy = true;
      return out;
    }

    // Anti-air: the opponent jumped in on us.
    if (foe.airborne && dist < 170 && grounded(me)) {
      out.up = true;
      out.heavy = true;
      return out;
    }

    // In range: poke. Jab up close, heavy when the opponent is standing
    // still, sweep now and then to keep them guessing.
    const range = preferredRange(defId);
    if (dist < 105) {
      const roll = random();
      if (roll < 0.45) { out.jab = true; return out; }
      if (roll < 0.62 && foe.state !== 'block') { out.heavy = true; return out; }
      if (roll < 0.74 && grounded(foe)) { out.down = true; out.heavy = true; return out; }
      if (roll < 0.82) { out[away] = true; return out; }
      return out;
    }

    // Too far: walk in; jump in occasionally when very far.
    if (dist > range + 20) {
      out[toward] = true;
      if (dist > 420 && random() < 0.07 && grounded(me)) out.up = true;
      return out;
    }

    // At preferred range: shuffle, sometimes throw a jab to test the waters.
    if (random() < 0.12) out.jab = true;
    else if (random() < 0.2) out[toward] = true;
    else out[away] = true;
    return out;
  }

  return {
    /** The input for this step; `match` and `foe` come from the caller. */
    step(match, me, foe) {
      decideIn -= 1;
      if (decideIn <= 0) {
        held = decide(match, me, foe);
        decideIn = DECIDE_EVERY;
      }
      // One-shot presses only fire on the deciding frame; steering is held.
      const out = {
        left: held.left, right: held.right, up: held.up, down: held.down,
        jab: false, heavy: false, special: false,
      };
      if (decideIn === DECIDE_EVERY) {
        out.jab = held.jab;
        out.heavy = held.heavy;
        out.special = held.special;
      }
      return out;
    },
    /** Forget the current decision (round change, K.O., test reset). */
    reset() {
      held = neutralInput();
      decideIn = 0;
    },
  };
}

/**
 * The screenshot autopilot: both fighters driven by the AI, with a script
 * of forced moves at chosen frames so a scene always shows the same beats.
 * `script` is a list of { frame, who: 'p1' | 'p2', press: 'jab' | 'heavy' |
 * 'special', hold: 'left' | 'right' | 'down' | null }. Returns the input
 * for `who` at `frame`.
 */
export function autopilotInput(match, who, frame, script, ai) {
  const me = who === 'p1' ? match.p1 : match.p2;
  const foe = who === 'p1' ? match.p2 : match.p1;
  const base = ai.step(match, me, foe);
  for (const entry of script) {
    if (entry.frame === frame && entry.who === who) {
      const out = neutralInput();
      if (entry.hold) out[entry.hold] = true;
      if (entry.press) out[entry.press] = true;
      return out;
    }
  }
  return base;
}

/** How many frames a demo fight runs before a screenshot is taken. */
export const DEMO_FRAMES = 60 * 19;

/** A rough measure of how well the AI is doing, for the playtest log. */
export function aiSummary(match) {
  return {
    p1Health: match.p1.health,
    p2Health: match.p2.health,
    p1Meter: Math.round(match.p1.meter),
    p2Meter: Math.round(match.p2.meter),
    p1Wins: match.p1.roundWins,
    p2Wins: match.p2.roundWins,
    round: match.round,
    phase: match.phase,
    timer: Math.round(match.timer),
  };
}
