// Canvas drawing: the sunset rooftop, two procedural fighters, the HUD,
// sparks, projectiles and every screen. One canvas, 1280x720 logical,
// scaled to the window by CSS. Everything is drawn from the match state, so
// a screenshot is exactly what a player sees mid-fight.

import { FIELD, FIGHTER, FONT, PALETTE } from './config.js';
import { PHASE_INTRO, PHASE_KO, PHASE_MATCH_END, PHASE_ROUND_END, PHASE_TIMEUP } from './combat.js';
import { attackPhase, bodyHeight } from './fighters.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, colour, align, weight, outline) {
  ctx.font = `${weight || 700} ${size}px ${FONT}`;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineWidth = Math.max(2, size / 8);
    ctx.strokeStyle = outline;
    ctx.strokeText(str, x, y);
  }
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}

/** A thick round-capped limb from (x1,y1) to (x2,y2). */
function limb(ctx, x1, y1, x2, y2, width, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const W = FIELD.width;
  const H = FIELD.height;

  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.groundY);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, FIELD.groundY);
    // Low sun, half-sunk behind the skyline.
    ctx.fillStyle = PALETTE.sun;
    ctx.beginPath();
    ctx.arc(640, 470, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 209, 102, 0.25)';
    ctx.beginPath();
    ctx.arc(640, 470, 96, 0, Math.PI * 2);
    ctx.fill();
    // Distant skyline, two layers so the roof reads in front of the city.
    ctx.fillStyle = PALETTE.skylineFar;
    const far = [[0, 420, 90, 120], [110, 380, 70, 160], [200, 430, 120, 110], [340, 400, 80, 140], [440, 450, 110, 90], [570, 410, 90, 130], [680, 440, 100, 100], [800, 390, 80, 150], [900, 430, 130, 110], [1050, 400, 90, 140], [1160, 440, 120, 100]];
    for (const [x, y, w, h] of far) ctx.fillRect(x, y, w, h);
    ctx.fillStyle = PALETTE.skylineNear;
    const near = [[40, 470, 110, 80], [180, 490, 90, 60], [300, 460, 130, 90], [470, 490, 100, 60], [600, 470, 110, 80], [740, 490, 120, 60], [890, 465, 100, 85], [1020, 490, 110, 60], [1150, 475, 90, 75]];
    for (const [x, y, w, h] of near) ctx.fillRect(x, y, w, h);
    // Paper lanterns strung across the roof.
    ctx.strokeStyle = '#1d1420';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(60, 500);
    ctx.quadraticCurveTo(640, 560, 1220, 500);
    ctx.stroke();
    for (let i = 0; i < 9; i += 1) {
      const t = i / 8;
      const x = 60 + t * 1160;
      const y = 500 + Math.sin(t * Math.PI) * 30;
      const lit = i % 2 === 0;
      ctx.fillStyle = lit ? '#ff7a3d' : '#ffd166';
      ctx.beginPath();
      ctx.ellipse(x, y + 16, 13, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 209, 102, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y + 16, 20, 25, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFloor() {
    ctx.fillStyle = PALETTE.roof;
    ctx.fillRect(0, FIELD.groundY, W, H - FIELD.groundY);
    ctx.fillStyle = PALETTE.roofTile;
    for (let x = 0; x < W; x += 80) ctx.fillRect(x, FIELD.groundY + 40, 2, H - FIELD.groundY - 40);
    ctx.fillStyle = PALETTE.roofEdge;
    ctx.fillRect(0, FIELD.groundY, W, 8);
    ctx.fillStyle = 'rgba(255, 138, 61, 0.25)';
    ctx.fillRect(0, FIELD.groundY + 8, W, 3);
  }

  /** The pose a fighter is drawn in, from its state and move progress. */
  function poseOf(f) {
    if (f.state === 'knockdown' || f.state === 'ko') return 'down';
    if (f.state === 'launched') return 'launched';
    if (f.state === 'hitstun') return 'hurt';
    if (f.state === 'blockstun') return 'blockstun';
    if (f.state === 'block') return f.crouchBlocking ? 'crouchblock' : 'block';
    if (f.state === 'crouch') return 'crouch';
    if (f.state === 'jump') return 'jump';
    if (f.state === 'win') return 'win';
    if (f.state === 'attack' && f.move) {
      if (f.move.id === 'jab') return 'jab';
      if (f.move.id === 'heavy') return 'heavy';
      if (f.move.id === 'sweep') return 'sweep';
      if (f.move.id === 'launcher') return 'launcher';
      if (f.move.id === 'special') return 'special';
    }
    if (f.state === 'walk') return 'walk';
    return 'idle';
  }

  function drawFighter(f) {
    const c = f.def.colours;
    const broad = f.def.silhouette === 'broad';
    const dir = f.facing;
    const x = f.x;
    const ground = f.y;
    const pose = poseOf(f);
    const bob = Math.sin(f.animT * 4) * 3;
    // Hit flash: the main colour blinks white on alternate 2-frame windows;
    // the trim, skin and darks stay put, so the fighter never turns into a ghost.
    const flash = f.state === 'hitstun' && Math.floor(f.stateT / 2) % 2 === 0;
    const main = flash ? '#ffffff' : c.main;
    const dark = c.dark;
    const light = c.light;

    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(x, FIELD.groundY + 12, pose === 'down' ? 70 : 46, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(x, ground);
    ctx.scale(dir, 1);

    if (pose === 'down') {
      // Flat on the roof, head to the left (behind).
      ctx.fillStyle = dark;
      rr(ctx, -78, -26, 120, 26, 12);
      ctx.fill();
      ctx.fillStyle = main;
      rr(ctx, -52, -34, 66, 22, 10);
      ctx.fill();
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(-84, -18, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const crouch = pose === 'crouch' || pose === 'crouchblock' || pose === 'sweep';
    const hipY = crouch ? -52 : -78;
    const shoulderY = crouch ? -96 : -128;
    const headY = crouch ? -116 : -152;
    const lean = pose === 'hurt' ? -10 : pose === 'block' || pose === 'blockstun' ? -6 : pose === 'jab' || pose === 'heavy' ? 8 : 0;
    const walkPhase = f.animT * 10;
    const legSwing = pose === 'walk' ? Math.sin(walkPhase) * 14 : 0;

    // Legs.
    ctx.strokeStyle = dark;
    if (pose === 'jump') {
      limb(ctx, 0, hipY, -14, hipY + 34, 13, dark);
      limb(ctx, 0, hipY, 16, hipY + 28, 13, dark);
    } else if (pose === 'sweep') {
      limb(ctx, 0, hipY, 58, -8, 13, dark);
      limb(ctx, 0, hipY, -22, 0, 13, dark);
    } else if (pose === 'launched') {
      limb(ctx, 0, hipY, -20, hipY + 30, 13, dark);
      limb(ctx, 0, hipY, 22, hipY + 22, 13, dark);
    } else if (crouch) {
      limb(ctx, -6, hipY, -24, 0, 13, dark);
      limb(ctx, 6, hipY, 26, 0, 13, dark);
    } else {
      limb(ctx, -6, hipY, -12 + legSwing, 0, 13, dark);
      limb(ctx, 6, hipY, 12 - legSwing, 0, 13, dark);
    }

    // Torso.
    ctx.save();
    ctx.translate(0, shoulderY + 26);
    ctx.rotate((lean * Math.PI) / 180);
    ctx.fillStyle = main;
    const torsoW = broad ? 56 : 42;
    rr(ctx, -torsoW / 2, -34, torsoW, 62, 14);
    ctx.fill();
    ctx.fillStyle = c.trim;
    ctx.fillRect(-torsoW / 2, 8, torsoW, 6);
    if (broad) {
      // Pauldrons.
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(-torsoW / 2 + 2, -26, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(torsoW / 2 - 2, -26, 12, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Sash.
      ctx.strokeStyle = c.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-torsoW / 2 + 4, -28);
      ctx.lineTo(torsoW / 2 - 4, 18);
      ctx.stroke();
    }
    ctx.restore();

    // Head.
    const hx = lean * 0.4;
    const hy = headY + (crouch ? 0 : bob * 0.4);
    ctx.fillStyle = c.skin;
    ctx.beginPath();
    ctx.arc(hx, hy, 15, 0, Math.PI * 2);
    ctx.fill();
    if (broad) {
      // Knight helm: ember crest + plume.
      ctx.fillStyle = c.dark;
      ctx.beginPath();
      ctx.arc(hx, hy - 2, 15, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.moveTo(hx - 12, hy - 12);
      ctx.quadraticCurveTo(hx + 4, hy - 34, hx + 18, hy - 14);
      ctx.quadraticCurveTo(hx + 6, hy - 18, hx - 12, hy - 12);
      ctx.fill();
    } else {
      // Monk headband with tails.
      ctx.fillStyle = c.accent;
      ctx.fillRect(hx - 15, hy - 8, 30, 6);
      const wave = Math.sin(f.animT * 6) * 4;
      limb(ctx, hx - 14, hy - 4, hx - 30, hy + 6 + wave, 4, c.accent);
      limb(ctx, hx - 14, hy - 2, hx - 28, hy + 14 + wave, 4, c.light);
    }
    // Eye.
    ctx.fillStyle = '#1d1420';
    ctx.beginPath();
    ctx.arc(hx + 7, hy - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Arms / weapon, by pose.
    const shoulderX = 6;
    const shoulderY2 = shoulderY + 4;
    if (pose === 'jab') {
      limb(ctx, shoulderX, shoulderY2, 52, shoulderY2 + 2, 11, c.skin);
      limb(ctx, shoulderX, shoulderY2, 52, shoulderY2 + 2, 11, main);
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(54, shoulderY2 + 2, 8, 0, Math.PI * 2);
      ctx.fill();
      limb(ctx, -shoulderX, shoulderY2, -16, shoulderY2 + 18, 11, main);
    } else if (pose === 'heavy') {
      // Sword (Pyra) or overhead punch (Gale): arm up, weapon arcing down.
      const prog = f.move ? Math.min(1, f.moveT / (f.move.startup + f.move.active)) : 0.5;
      const ang = -2.2 + prog * 2.4;
      const wx = shoulderX + Math.cos(ang) * 62;
      const wy = shoulderY2 + Math.sin(ang) * 62;
      limb(ctx, shoulderX, shoulderY2, wx, wy, 11, c.skin);
      if (f.def.weapon === 'sword') {
        limb(ctx, wx, wy, wx + 34, wy - 44, 7, '#e8e8f0');
        limb(ctx, wx, wy, wx + 34, wy - 44, 3, light);
        ctx.fillStyle = c.accent;
        ctx.beginPath();
        ctx.arc(wx, wy, 5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = c.skin;
        ctx.beginPath();
        ctx.arc(wx, wy, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 224, 102, 0.5)';
        ctx.beginPath();
        ctx.arc(wx, wy, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      limb(ctx, -shoulderX, shoulderY2, -18, shoulderY2 + 16, 11, main);
    } else if (pose === 'sweep') {
      limb(ctx, shoulderX, shoulderY2, 30, shoulderY2 - 12, 11, main);
      limb(ctx, -shoulderX, shoulderY2, -24, shoulderY2 + 6, 11, main);
    } else if (pose === 'launcher') {
      const prog = f.move ? Math.min(1, f.moveT / (f.move.startup + f.move.active)) : 0.5;
      const reach = -30 - prog * 26;
      limb(ctx, shoulderX, shoulderY2, 26, shoulderY2 + reach, 11, c.skin);
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(28, shoulderY2 + reach, 9, 0, Math.PI * 2);
      ctx.fill();
      limb(ctx, -shoulderX, shoulderY2, -18, shoulderY2 + 18, 11, main);
    } else if (pose === 'special') {
      // Both hands forward, the element gathering between them.
      limb(ctx, shoulderX, shoulderY2, 44, shoulderY2 + 6, 11, main);
      limb(ctx, -shoulderX, shoulderY2, 40, shoulderY2 + 16, 11, main);
      const pulse = 10 + Math.sin(f.animT * 14) * 3;
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.arc(52, shoulderY2 + 10, pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.beginPath();
      ctx.arc(52, shoulderY2 + 10, pulse * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (pose === 'block' || pose === 'blockstun' || pose === 'crouchblock') {
      limb(ctx, shoulderX, shoulderY2, 30, shoulderY2 - 2, 11, main);
      limb(ctx, -shoulderX, shoulderY2, 26, shoulderY2 + 12, 11, main);
      ctx.fillStyle = c.accent;
      ctx.beginPath();
      ctx.arc(30, shoulderY2 - 2, 7, 0, Math.PI * 2);
      ctx.fill();
      if (pose === 'blockstun') {
        ctx.fillStyle = 'rgba(143, 216, 255, 0.55)';
        ctx.beginPath();
        ctx.arc(34, shoulderY2 + 4, 16, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (pose === 'hurt') {
      limb(ctx, shoulderX, shoulderY2, 34, shoulderY2 - 22, 11, c.skin);
      limb(ctx, -shoulderX, shoulderY2, -26, shoulderY2 - 14, 11, main);
    } else if (pose === 'launched') {
      limb(ctx, shoulderX, shoulderY2, 30, shoulderY2 - 26, 11, c.skin);
      limb(ctx, -shoulderX, shoulderY2, -30, shoulderY2 - 20, 11, main);
    } else if (pose === 'win') {
      limb(ctx, shoulderX, shoulderY2, 22, shoulderY2 - 46, 11, c.skin);
      ctx.fillStyle = c.skin;
      ctx.beginPath();
      ctx.arc(24, shoulderY2 - 50, 9, 0, Math.PI * 2);
      ctx.fill();
      limb(ctx, -shoulderX, shoulderY2, -20, shoulderY2 + 14, 11, main);
    } else if (pose === 'jump') {
      limb(ctx, shoulderX, shoulderY2, 26, shoulderY2 - 10, 11, main);
      limb(ctx, -shoulderX, shoulderY2, -22, shoulderY2 + 10, 11, main);
    } else {
      // Idle / walk guard.
      const guard = Math.sin(f.animT * 3) * 2;
      limb(ctx, shoulderX, shoulderY2, 26, shoulderY2 + 10 + guard, 11, main);
      limb(ctx, -shoulderX, shoulderY2, 18, shoulderY2 + 20 - guard, 11, main);
    }

    // Sheathed sword on Pyra's back when idle.
    if (f.def.weapon === 'sword' && pose !== 'heavy') {
      ctx.save();
      ctx.translate(-8, shoulderY + 8);
      ctx.rotate(-0.6);
      ctx.fillStyle = '#c8c8d8';
      rr(ctx, -4, -34, 8, 68, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawProjectile(p) {
    if (p.kind === 'fireball') {
      // A big hot ball with a trailing ember wake, so it reads against the
      // sunset instead of blending into it.
      ctx.fillStyle = 'rgba(255, 122, 61, 0.35)';
      ctx.beginPath();
      ctx.arc(p.x - 26, p.y, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 122, 61, 0.45)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 34, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff9a3d';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.sign(p.vx) * 0.5);
      ctx.fillStyle = '#6fe3d8';
      ctx.beginPath();
      ctx.moveTo(-26, 0);
      ctx.quadraticCurveTo(0, -22, 30, -6);
      ctx.quadraticCurveTo(0, 4, -26, 0);
      ctx.fill();
      ctx.fillStyle = '#d8fff4';
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.quadraticCurveTo(0, -14, 22, -6);
      ctx.quadraticCurveTo(0, 0, -18, -2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles(match) {
    for (const pt of match.particles) {
      const alpha = Math.max(0, pt.life / pt.maxLife);
      ctx.globalAlpha = alpha;
      if (pt.kind === 'spark') {
        ctx.strokeStyle = pt.colour;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(pt.x - pt.size, pt.y);
        ctx.lineTo(pt.x + pt.size, pt.y);
        ctx.moveTo(pt.x, pt.y - pt.size);
        ctx.lineTo(pt.x, pt.y + pt.size);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size * 0.35, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = pt.colour;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const fl of match.floats) {
      const alpha = Math.max(0, fl.life / fl.maxLife);
      ctx.globalAlpha = alpha;
      text(ctx, fl.text, fl.x, fl.y, 30, fl.colour, 'center', 800, '#1d1420');
    }
    ctx.globalAlpha = 1;
  }

  function drawHealthBar(x, y, w, health, colour, flip) {
    ctx.fillStyle = PALETTE.barBack;
    rr(ctx, x, y, w, 26, 6);
    ctx.fill();
    const frac = Math.max(0, health / 100);
    const fw = Math.max(0, (w - 6) * frac);
    ctx.fillStyle = colour;
    if (flip) rr(ctx, x + 3 + (w - 6 - fw), y + 3, fw, 20, 4);
    else rr(ctx, x + 3, y + 3, fw, 20, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(x + 3, y + 3, w - 6, 5);
    if (health <= 25 && health > 0) {
      const pulse = 0.5 + Math.sin(Date.now() / 120) * 0.3;
      ctx.fillStyle = `rgba(255, 59, 48, ${pulse})`;
      rr(ctx, x, y, w, 26, 6);
      ctx.stroke();
    }
  }

  function drawMeter(x, y, w, meter, colour, flip) {
    ctx.fillStyle = PALETTE.barBack;
    rr(ctx, x, y, w, 12, 5);
    ctx.fill();
    const fw = Math.max(0, (w - 4) * (meter / 100));
    ctx.fillStyle = colour;
    rr(ctx, x + 2, y + 2, fw, 8, 3);
    ctx.fill();
    if (meter >= 50) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 10px ${FONT}`;
      // The right-hand meter's label goes to its left, so it never runs
      // off the right edge of the screen.
      ctx.textAlign = flip ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('SPECIAL READY', flip ? x - 8 : x + w + 8, y + 6);
    }
  }

  function drawPips(x, y, wins, colour) {
    for (let i = 0; i < 2; i += 1) {
      ctx.beginPath();
      ctx.arc(x + i * 26, y, 9, 0, Math.PI * 2);
      if (i < wins) {
        ctx.fillStyle = colour;
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawHUD(match) {
    // Names.
    text(ctx, 'PYRA', 40, 26, 30, PALETTE.text, 'left', 800, '#1d1420');
    text(ctx, 'GALE', 1240, 26, 30, PALETTE.text, 'right', 800, '#1d1420');
    text(ctx, 'the Ember Knight', 40, 52, 14, PALETTE.muted, 'left', 600);
    text(ctx, 'the Storm Monk', 1240, 52, 14, PALETTE.muted, 'right', 600);
    // Health bars: P1 drains right-to-left, P2 left-to-right.
    drawHealthBar(40, 64, 500, match.p1.health, PALETTE.barP1, true);
    drawHealthBar(740, 64, 500, match.p2.health, PALETTE.barP2, false);
    // Round pips.
    drawPips(46, 106, match.p1.roundWins, PALETTE.barP1);
    drawPips(1234, 106, match.p2.roundWins, PALETTE.barP2);
    // Timer badge.
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, 590, 56, 100, 56, 10);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(Math.ceil(match.timer)), 640, 84, 36, PALETTE.timer, 'center', 800);
    // Meters.
    drawMeter(40, 124, 300, match.p1.meter, PALETTE.meterP1, false);
    drawMeter(940, 124, 300, match.p2.meter, PALETTE.meterP2, true);
    text(ctx, 'METER', 40, 146, 11, PALETTE.muted, 'left', 700);
    text(ctx, 'METER', 1240, 146, 11, PALETTE.muted, 'right', 700);
    // Round label under the timer.
    text(ctx, `ROUND ${match.round}  ·  FIRST TO 2`, 640, 128, 13, PALETTE.muted, 'center', 700);
  }

  function drawBanner(big, small) {
    if (big) {
      ctx.fillStyle = 'rgba(29, 20, 32, 0.55)';
      ctx.fillRect(0, 250, W, 120);
      text(ctx, big, 640, 300, 84, '#fff3e0', 'center', 900, '#1d1420');
    }
    if (small) text(ctx, small, 640, 372, 26, PALETTE.timer, 'center', 800, '#1d1420');
  }

  function drawFight(match) {
    drawSky();
    drawFloor();
    const shakeX = match.shake > 0 ? (Math.random() - 0.5) * match.shake * 2 : 0;
    const shakeY = match.shake > 0 ? (Math.random() - 0.5) * match.shake * 2 : 0;
    ctx.save();
    ctx.translate(shakeX, shakeY);
    // Draw the fighter further from the camera first (both are on one plane;
    // the loser of a K.O. goes behind).
    const order = match.p2.state === 'ko' ? [match.p2, match.p1] : [match.p1, match.p2];
    for (const f of order) drawFighter(f);
    for (const p of match.projectiles) drawProjectile(p);
    drawParticles(match);
    ctx.restore();
    drawHUD(match);
    // Banners by phase.
    if (match.phase === PHASE_INTRO) {
      if (match.bannerT < 30) drawBanner(match.banner, `ROUND ${match.round} — FIRST TO 2`);
      else drawBanner('FIGHT!', null);
    } else if (match.phase === PHASE_KO) {
      drawBanner('K.O.', null);
    } else if (match.phase === PHASE_TIMEUP) {
      drawBanner('TIME UP', match.roundResult && match.roundResult.winner ? `${match.roundResult.winner} TAKES THE ROUND` : 'EVEN — ROUND AGAIN');
    } else if (match.phase === PHASE_ROUND_END) {
      if (match.roundResult && match.roundResult.how === 'ko') {
        drawBanner('K.O.', `${match.roundResult.winner} WINS — ROUND ${match.roundResult.round}`);
      } else {
        drawBanner(match.banner, `ROUND ${match.round}  ·  ${match.p1.roundWins} — ${match.p2.roundWins}`);
      }
    } else if (match.phase === PHASE_MATCH_END) {
      drawBanner(match.banner, 'PRESS R FOR A REMATCH  ·  ESC FOR THE MENU');
    }
    // Controls hint, small and out of the way.
    text(ctx, 'P1: A/D move · W jump · S block · F jab · G heavy · H special      P2: ←/→ · ↑ · ↓ block · , jab · . heavy · / special      P pause · M mute', 640, 700, 13, 'rgba(255, 243, 224, 0.6)', 'center', 600);
  }

  function drawTitle(match, wins, selectedMode, muted) {
    drawSky();
    drawFloor();
    // Two posed fighters flanking the logo.
    const p1 = { ...match.p1, x: 250, y: FIELD.groundY, facing: 1, state: 'idle', animT: 1.2, move: null };
    const p2 = { ...match.p2, x: 1030, y: FIELD.groundY, facing: -1, state: 'idle', animT: 2.4, move: null };
    drawFighter(p1);
    drawFighter(p2);
    // Logo.
    text(ctx, 'EMBER', 640, 150, 96, '#ff5a2e', 'center', 900, '#1d1420');
    text(ctx, 'CLASH', 640, 236, 96, '#2ec4b6', 'center', 900, '#1d1420');
    text(ctx, 'PYRA, THE EMBER KNIGHT  ×  GALE, THE STORM MONK', 640, 300, 20, PALETTE.text, 'center', 700, '#1d1420');
    // Mode menu.
    const modes = [
      { key: '1', label: '1P VS CPU', sub: 'fight Gale, the storm monk' },
      { key: '2', label: '2P LOCAL', sub: 'two players, one keyboard' },
      { key: '3', label: 'CPU DEMO', sub: 'watch the AI fight itself' },
    ];
    modes.forEach((m, i) => {
      const y = 360 + i * 62;
      const sel = selectedMode === i;
      ctx.fillStyle = sel ? 'rgba(255, 209, 102, 0.92)' : 'rgba(29, 20, 32, 0.8)';
      rr(ctx, 440, y, 400, 50, 10);
      ctx.fill();
      ctx.strokeStyle = sel ? '#ffd166' : PALETTE.panelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      text(ctx, `${m.key} — ${m.label}`, 640, y + 18, 22, sel ? '#1d1420' : PALETTE.text, 'center', 800);
      text(ctx, m.sub, 640, y + 38, 13, sel ? '#5a3a1a' : PALETTE.muted, 'center', 600);
    });
    // Control cards.
    ctx.fillStyle = 'rgba(29, 20, 32, 0.8)';
    rr(ctx, 80, 566, 340, 108, 10);
    ctx.fill();
    rr(ctx, 860, 566, 340, 108, 10);
    ctx.fill();
    text(ctx, 'P1 — PYRA', 250, 588, 17, '#ff9a3d', 'center', 800);
    text(ctx, 'A/D move · W jump · S crouch/block', 250, 614, 14, PALETTE.text, 'center', 600);
    text(ctx, 'F jab · G heavy · S+G sweep · W+G launcher', 250, 636, 14, PALETTE.text, 'center', 600);
    text(ctx, 'H special (50 meter)', 250, 658, 14, PALETTE.text, 'center', 600);
    text(ctx, 'P2 — GALE', 1030, 588, 17, '#6fe3d8', 'center', 800);
    text(ctx, '←/→ move · ↑ jump · ↓ crouch/block', 1030, 614, 14, PALETTE.text, 'center', 600);
    text(ctx, ', jab · . heavy · ↓+. sweep · ↑+. launcher', 1030, 636, 14, PALETTE.text, 'center', 600);
    text(ctx, '/ special (50 meter)', 1030, 658, 14, PALETTE.text, 'center', 600);
    text(ctx, 'PRESS ENTER OR CLICK A MODE TO FIGHT', 640, 566, 18, PALETTE.timer, 'center', 800);
    if (wins.p1 + wins.p2 > 0) {
      text(ctx, `MATCH WINS — PYRA ${wins.p1} · GALE ${wins.p2}`, 640, 700, 14, PALETTE.muted, 'center', 700);
    }
    if (muted) text(ctx, 'MUTED (M)', 1220, 24, 14, PALETTE.muted, 'right', 700);
  }

  function drawPaused(match) {
    drawFight(match);
    ctx.fillStyle = 'rgba(20, 12, 18, 0.72)';
    ctx.fillRect(0, 0, W, H);
    text(ctx, 'PAUSED', 640, 300, 72, PALETTE.text, 'center', 900, '#1d1420');
    text(ctx, 'P / ESC — resume      R — restart      M — mute', 640, 380, 20, PALETTE.muted, 'center', 700);
  }

  function drawOver(match, wins) {
    drawFight(match);
    ctx.fillStyle = 'rgba(20, 12, 18, 0.6)';
    ctx.fillRect(0, 0, W, H);
    const w = match.matchWinner;
    if (w) {
      text(ctx, `${w.def.name} WINS`, 640, 280, 84, w.def.colours.light, 'center', 900, '#1d1420');
      text(ctx, 'THE MATCH', 640, 360, 40, PALETTE.text, 'center', 800, '#1d1420');
      text(ctx, `${match.p1.roundWins} — ${match.p2.roundWins}  ·  MATCH WINS: PYRA ${wins.p1} · GALE ${wins.p2}`, 640, 420, 20, PALETTE.muted, 'center', 700);
    }
    text(ctx, 'R — REMATCH      ESC — MENU', 640, 480, 22, PALETTE.timer, 'center', 800);
  }

  return {
    draw(match, screen, ui) {
      ctx.clearRect(0, 0, W, H);
      if (screen === SCREEN_TITLE) drawTitle(match, ui.wins, ui.selectedMode, ui.muted);
      else if (screen === SCREEN_PAUSED) drawPaused(match);
      else if (screen === SCREEN_OVER) drawOver(match, ui.wins);
      else drawFight(match);
    },
  };
}
