# Ember Clash — Pyra vs Gale

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/kaiakenal93-arch/best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/kaiakenal93-arch/best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

A complete two-player fighting game, built for the
[best-two-player-fighting-game-20261129-1200](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200)
bounty on make.fun. Two elemental fighters on a sunset rooftop — **Pyra, the
Ember Knight** (heavy sword, slow and strong) vs **Gale, the Storm Monk**
(fast fists, quick and light). Best of 3 rounds, 60-second timer, five moves
each with real frame data, blocking, hitstop, a special meter, and a CPU
opponent with a state-machine AI.

No libraries, no build step, no network requests: vanilla JavaScript +
Canvas 2D, fixed 60 Hz timestep, seeded RNG. Sound is WebAudio synth only.

## Play

Serve `game/` and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

Pick a mode on the title screen (click, or press `1` / `2` / `3`, then Enter):

- **1P VS CPU** — you are Pyra, Gale is the CPU
- **2P LOCAL** — two players, one keyboard
- **CPU DEMO** — watch the AI fight itself

`P` / `Esc` pause, `R` restart, `M` mute.

## Controls

| | P1 — Pyra | P2 — Gale |
|---|---|---|
| Move | `A` / `D` | `←` / `→` |
| Jump | `W` | `↑` |
| Crouch / block low | `S` | `↓` |
| Block | hold away from your opponent | hold away from your opponent |
| Jab | `F` | `,` |
| Heavy | `G` | `.` |
| Sweep (crouch + heavy) | `S` + `G` | `↓` + `.` |
| Launcher (jump + heavy) | `W` + `G` | `↑` + `.` |
| Special (50 meter) | `H` | `/` |

## The rules, in numbers

- Health 100 each. A round ends by K.O. or when the 60 s timer hits zero —
  the fighter with more health takes the round. First to 2 round wins takes
  the match.
- Frame data (startup / active / recovery, in frames): Jab 4/3/7, Heavy
  10/4/16, Sweep 9/4/18, Launcher 12/5/20, Special 14/—/22. Damage: 4 / 9 /
  7 / 8 / 12.
- Standing block stops mids and highs, not sweeps — a sweep must be blocked
  low. A blocked hit deals 1 chip damage and 8 frames of blockstun.
- Hitstop freezes the action for 3 frames on a jab, 5 on a heavy/sweep/
  launcher, 7 on a special. Heavy hits shake the screen and pop a damage
  number.
- Special meter (0–100) builds +8 when you land a hit, +4 when you take one,
  +2 on a blocked hit. The special costs 50 and throws a full-screen
  projectile: Pyra's fireball, Gale's wind blade.
- The CPU approaches, pokes, punishes whiffed heavies, blocks (55% in round
  1, 75% in round 3), and fires its special the moment its meter is full and
  you are far away.

## Files

```
main.ts            # hands the entry in: copies game/ + screenshots/, writes dossier.json
serve.ts           # local static server for game/
vendor/makefun-game.ts   # kit copy, unchanged
game/
  index.html
  src/
    config.js      # tuning: frame data, fighters, palette, keys
    input.js       # two-player keyboard input, one-shot action flags
    fighters.js    # fighter state, moves, hitboxes, block, meter
    combat.js      # hit resolution, rounds, projectiles, hitstop
    ai.js          # CPU state machine + screenshot autopilot
    audio.js       # WebAudio synth sounds
    render.js      # canvas: stage, fighters, HUD, sparks, screens
    shots.js       # deterministic ?shot= scenes
    random.js      # seeded RNG
    main.js        # boot + fixed-step loop + screens
screenshots/       # 1-title.jpg, 2-fight.jpg, 3-special.jpg, 4-ko.jpg
```

## Screenshots

The four screenshots are real Chromium renders of the game's own code,
staged deterministically with `?shot=<name>&seed=1`:

1. `1-title.jpg` — title screen, logo, both fighters posed, mode select
2. `2-fight.jpg` — Gale's heavy landing on Pyra, health 70/55, timer 41 s
3. `3-special.jpg` — Pyra's fireball mid-flight, Gale blocking
4. `4-ko.jpg` — K.O., Gale down, "PYRA WINS — ROUND 2", pips 2–0
