// Boot and the one loop: input is read every frame, the match advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and match over.
//
// ?seed=N fixes the random stream. ?shot=title|fight|special|ko (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { STEP, WINS_KEY } from './config.js';
import { createRandom } from './random.js';
import { PHASE_MATCH_END, createMatch, resetMatch, stepMatch } from './combat.js';
import {
  ACTION_CONFIRM, ACTION_MODE_1P, ACTION_MODE_2P, ACTION_MODE_DEMO,
  ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput, neutralInput,
} from './input.js';
import { createAI } from './ai.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

/** Title menu modes, in order: 1P VS CPU, 2P LOCAL, CPU DEMO. */
const MODES = ['1p', '2p', 'demo'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch('1p', createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readWins() {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(WINS_KEY) ?? '{"p1":0,"p2":0}');
    return { p1: parsed.p1 | 0, p2: parsed.p2 | 0 };
  } catch {
    return { p1: 0, p2: 0 };
  }
}

function saveWins(wins) {
  try {
    window.localStorage.setItem(WINS_KEY, JSON.stringify(wins));
  } catch {
    // Storage can be off (private windows): the tally then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, match);
  const wins = readWins();
  if (name === 'ko') wins.p1 = Math.max(wins.p1, 1);
  let painted = 0;
  function paint() {
    renderer.draw(match, scene.screen, { wins, selectedMode: 0, muted: false });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const ai2 = createAI('gale');
  const ai1 = createAI('pyra');
  let screen = SCREEN_TITLE;
  let selectedMode = 0;
  let wins = readWins();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each round.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch(mode) {
    audio.unlock();
    match.mode = mode;
    resetMatch(match);
    ai1.reset();
    ai2.reset();
    screen = SCREEN_PLAY;
    announce(`Fight! Pyra versus Gale, ${mode === '2p' ? 'two players' : mode === 'demo' ? 'CPU demo' : 'you versus the CPU'}.`);
  }

  function toTitle() {
    resetMatch(match);
    screen = SCREEN_TITLE;
    announce('Ember Clash. Choose a mode and press Enter.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const w = match.matchWinner;
    if (w) {
      if (w.defId === 'pyra') wins.p1 += 1;
      else wins.p2 += 1;
      saveWins(wins);
    }
    announce(w ? `${w.def.name} wins the match. ${match.p1.roundWins} rounds to ${match.p2.roundWins}.` : 'Match over.');
  }

  function playEvents(events) {
    for (const e of events) {
      if (e.type === 'hit') audio.hit(e.damage);
      else if (e.type === 'block') audio.block();
      else if (e.type === 'swing') audio.swing();
      else if (e.type === 'special') audio.special();
      else if (e.type === 'jump') audio.jump();
      else if (e.type === 'fight') audio.roundStart();
      else if (e.type === 'ko') audio.ko();
      else if (e.type === 'match') audio.matchWin();
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Muted.' : 'Sound on.');
    }
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_MODE_1P) { selectedMode = 0; startMatch('1p'); return; }
      if (actions & ACTION_MODE_2P) { selectedMode = 1; startMatch('2p'); return; }
      if (actions & ACTION_MODE_DEMO) { selectedMode = 2; startMatch('demo'); return; }
      if (actions & ACTION_CONFIRM) { startMatch(MODES[selectedMode]); return; }
      const pointer = input.takePointer();
      if (pointer) {
        const hit = Math.floor((pointer.y - 360) / 62);
        if (pointer.x >= 440 && pointer.x <= 840 && hit >= 0 && hit <= 2) {
          selectedMode = hit;
          startMatch(MODES[hit]);
        }
      }
      return;
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
        return;
      }
      if (actions & ACTION_RESTART) {
        startMatch(match.mode);
        return;
      }
    }
    if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Fighting.');
        return;
      }
      if (actions & ACTION_RESTART) {
        startMatch(match.mode);
        return;
      }
    }
    if (screen === SCREEN_OVER) {
      if (actions & ACTION_RESTART) { startMatch(match.mode); return; }
      if (actions & ACTION_PAUSE) { toTitle(); return; }
      if (actions & ACTION_CONFIRM) { startMatch(match.mode); return; }
    }
    // Clicking anywhere on the fight screen pauses; clicking a paused or
    // over screen resumes / rematches.
    const pointer = input.takePointer();
    if (pointer && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  }

  function step() {
    if (match.phase === PHASE_MATCH_END) {
      endMatch();
      return;
    }
    const in1 = match.mode === 'demo' ? ai1.step(match, match.p1, match.p2) : input.fighterInput('p1');
    const in2 = match.mode === '1p' || match.mode === 'demo' ? ai2.step(match, match.p2, match.p1) : input.fighterInput('p2');
    const events = stepMatch(match, in1, in2, STEP);
    playEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
        if (match.phase === PHASE_MATCH_END) {
          endMatch();
          break;
        }
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(match, screen, { wins, selectedMode, muted: audio.isMuted() });
  }

  // Leaving the tab pauses a running fight rather than letting rounds pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // Test/driver hook: the playtest reads the match state as text.
  window.__game = { match, input, get screen() { return screen; } };
  window.render_game_to_text = () => JSON.stringify({
    screen,
    mode: match.mode,
    phase: match.phase,
    round: match.round,
    timer: Math.round(match.timer * 10) / 10,
    p1: { health: match.p1.health, meter: Math.round(match.p1.meter), state: match.p1.state, wins: match.p1.roundWins, x: Math.round(match.p1.x) },
    p2: { health: match.p2.health, meter: Math.round(match.p2.meter), state: match.p2.state, wins: match.p2.roundWins, x: Math.round(match.p2.x) },
    projectiles: match.projectiles.length,
    muted: audio.isMuted(),
  });
  window.advanceTime = (ms) => {
    const steps = Math.round(ms / 1000 / STEP);
    for (let i = 0; i < steps; i += 1) {
      if (screen === SCREEN_PLAY) step();
    }
  };

  announce('Ember Clash. Pyra versus Gale. Choose a mode and press Enter.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
