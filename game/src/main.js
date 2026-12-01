// main.js — Emberlight: boot, fixed clock, input, and the day-night loop.
// One job: run the game. The world, the wolves, the recipes and the pictures live
// in their own files.
import { createWorld, regrowAtDawn, HEARTH, SHELTER_SPOT } from './world.js';
import { createPlayer, movePlayer, gatherHit, eatBerry, eatMeal, drainStats, hurtPlayer, fireRadius, isAlive } from './player.js';
import { createPack, spawnNightPack, updateWolves, torchSwing, clearPack } from './wolves.js';
import { craftCampfire, refuelFire, relightFire, craftTorch, cookMeal, placeFence, buildShelter, sleepInShelter } from './crafting.js';
import { draw, drawTitle, drawEnd, isNight, daylight, VIEW_W, VIEW_H } from './render.js';
import { applyShot } from './shots.js';
import { sfx } from './audio.js';
import { makeRng } from './rng.js';

export const DAY_SECONDS = 120; // one full day is two minutes of play
const RESCUE_DAY = 8;

const params = new URLSearchParams(location.search);
const SEED = parseInt(params.get('seed') || '7', 10);
const SHOT = params.get('shot') || '';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const S = {
  seed: SEED,
  world: createWorld(SEED),
  player: createPlayer(),
  pack: createPack(),
  fences: [],
  day: 1,
  timeT: 0.08, // 08:00 on day 1
  phase: 'title', // title | play | paused | over
  won: false,
  animT: 0,
  cam: { x: 0, y: 0 },
  input: { left: false, right: false, up: false, down: false },
  banner: '',
  bannerLife: 0,
  popups: [],
  particles: [],
  raining: false,
  cartVisible: false,
  nightSpawned: false,
  helpOpen: false,
};

const rng = makeRng(SEED * 31 + 5);

function setBanner(text, seconds = 4) {
  S.banner = text;
  S.bannerLife = seconds;
}

function popup(text, color = '#ffe9b0') {
  S.popups.push({ x: S.player.x, y: S.player.y - 40, text, color, life: 1.6, max: 1.6 });
}

function fireFuelDrain(dt) {
  const p = S.player;
  if (!p.fireLit) return;
  let rate = 100 / 240; // a full tank lasts 4 minutes by day
  if (isNight(S.timeT)) rate = 100 / 120;
  if (S.raining) rate *= 2;
  p.fireFuel -= rate * dt;
  if (p.fireFuel <= 0) {
    p.fireFuel = 0;
    p.fireLit = false;
    setBanner('THE FIRE IS OUT — the dark leans in. Relight it: 2 WOOD at the hearth.', 5);
    sfx('lose');
  }
}

function onDusk() {
  if (S.day >= RESCUE_DAY) return;
  const count = spawnNightPack(S.pack, S.day, S.seed);
  S.nightSpawned = true;
  S.raining = S.day >= 4 && S.day % 2 === 0;
  setBanner(
    S.day === 7
      ? `NIGHT 7 — ${count} wolves out. Look north: the cart's lantern waits on the ridge.`
      : `NIGHT ${S.day} FALLS — ${count} wolves of the Greyback pack slip from the pines.`,
    5,
  );
  sfx('growl');
  if (S.day === 7) S.cartVisible = true;
}

function onDawn() {
  regrowAtDawn(S.world);
  clearPack(S.pack);
  S.nightSpawned = false;
  S.raining = false;
  S.cartVisible = false;
  if (S.day < RESCUE_DAY) {
    S.player.nightsSurvived += 1;
    setBanner(`DAWN OF DAY ${S.day} — the pack is gone. Berries grow back. Gather while the light lasts.`, 4);
  }
}

function onNewDay() {
  S.day += 1;
  if (S.day >= RESCUE_DAY) {
    S.phase = 'over';
    S.won = true;
    S.cartVisible = true;
    sfx('win');
  }
}

// Advance the clock, firing dusk/dawn/day crossings even across a jump (wait key).
function advanceTime(dt) {
  const prev = S.timeT;
  S.timeT += dt / DAY_SECONDS;
  const wasNight = isNight(prev);
  const nowNight = isNight(S.timeT);
  if (!wasNight && nowNight && !S.nightSpawned) onDusk();
  if (wasNight && !nowNight) onDawn();
  if (S.timeT >= 1) {
    S.timeT -= 1;
    S.nightSpawned = false;
    onNewDay();
  }
}

function update(dt) {
  S.animT += dt;
  if (S.phase !== 'play') return;
  const p = S.player;

  movePlayer(p, S.input, dt, S.world);
  advanceTime(dt);
  if (S.phase !== 'play') return; // dawn of day 8 ends the game

  const night = isNight(S.timeT);
  const fr = fireRadius(p);
  const nearFire = p.fireLit && Math.hypot(p.x - HEARTH.x, p.y - HEARTH.y) < fr;
  drainStats(p, dt, night, nearFire);
  fireFuelDrain(dt);

  if (night) {
    const res = updateWolves(S.pack, p, dt, fr, true, S.fences, sfx);
    if (res && res.bite > 0) {
      hurtPlayer(p, res.bite);
      popup(`-${res.bite} HP — ${res.wolf.name} bites!`, '#ff7a5e');
      sfx('bite');
    }
  }

  if (!isAlive(p)) {
    S.phase = 'over';
    S.won = false;
    sfx('lose');
    return;
  }

  // camera follows Wren, clamped to the moor
  S.cam.x = Math.max(0, Math.min(1600 - VIEW_W, p.x - VIEW_W / 2));
  S.cam.y = Math.max(0, Math.min(1200 - VIEW_H, p.y - VIEW_H / 2));

  // particles: embers from the fire, fireflies at night, rain when it rains
  if (p.fireLit && rng.chance(0.5)) {
    S.particles.push({ kind: 'ember', x: HEARTH.x + rng.range(-10, 10), y: HEARTH.y - 12, vx: rng.range(-6, 6), vy: rng.range(-42, -22), life: rng.range(0.8, 1.6), max: 1.6 });
  }
  if (night && S.particles.filter((q) => q.kind === 'fly').length < 26 && rng.chance(0.2)) {
    S.particles.push({ kind: 'fly', x: S.cam.x + rng.range(0, VIEW_W), y: S.cam.y + rng.range(0, VIEW_H), vx: rng.range(-8, 8), vy: rng.range(-6, 6), life: rng.range(2, 5), max: 5 });
  }
  if (S.raining && rng.chance(0.8)) {
    S.particles.push({ kind: 'rain', x: S.cam.x + rng.range(0, VIEW_W), y: S.cam.y - 10, vx: -30, vy: 420, life: 1.2, max: 1.2 });
  }
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const pt = S.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) S.particles.splice(i, 1);
  }
  if (S.particles.length > 220) S.particles.splice(0, S.particles.length - 220);
  for (let i = S.popups.length - 1; i >= 0; i--) {
    S.popups[i].life -= dt;
    if (S.popups[i].life <= 0) S.popups.splice(i, 1);
  }
  if (S.bannerLife > 0) S.bannerLife -= dt;
}

function render() {
  if (S.phase === 'title') {
    drawTitle(ctx, S.animT);
    return;
  }
  if (S.phase === 'over') {
    draw(ctx, S);
    drawEnd(ctx, S.won, S.day, {
      nights: S.player.nightsSurvived,
      driven: S.player.wolvesDriven,
      logs: S.player.logsChopped,
      meals: S.player.mealsCooked,
    });
    return;
  }
  draw(ctx, S);
  if (S.phase === 'paused') {
    ctx.fillStyle = 'rgba(10, 10, 18, 0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED — press P to walk on', VIEW_W / 2, VIEW_H / 2);
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

// ---- input ----
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };

function actGather() {
  const line = gatherHit(S.player, S.world, sfx);
  if (line) {
    setBanner(line, 2.5);
    popup(line.split('—')[0].trim(), '#ffe9b0');
  }
}

function actSwing() {
  const p = S.player;
  if (p.swingCd > 0 || p.torches < 1) return;
  p.swingCd = 0.6;
  p.swingT = 0.35;
  const driven = torchSwing(S.pack, p);
  if (driven > 0) {
    p.wolvesDriven += driven;
    setBanner(`THE TORCH DRIVES ${driven === 1 ? 'A WOLF' : driven + ' WOLVES'} OFF — "${driven === 1 ? 'Not tonight.' : 'Back to the pines!'}"`, 3);
    sfx('fire');
  }
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && S.phase === 'title') {
    S.phase = 'play';
    setBanner('DAY 1 — Gather wood, stone and berries before night. The hearth waits.', 5);
    return;
  }
  if (e.code === 'KeyR' && S.phase === 'over') {
    location.search = `?seed=${S.seed}`;
    return;
  }
  if (e.code === 'KeyH') {
    S.helpOpen = !S.helpOpen;
    document.getElementById('help').style.display = S.helpOpen ? 'block' : 'none';
    return;
  }
  if (S.phase === 'title' || S.phase === 'over') return;
  if (e.code === 'KeyP') {
    S.phase = S.phase === 'paused' ? 'play' : 'paused';
    return;
  }
  if (S.phase === 'paused') return;
  if (KEYMAP[e.code]) {
    S.input[KEYMAP[e.code]] = true;
    e.preventDefault();
    return;
  }
  const p = S.player;
  switch (e.code) {
    case 'KeyE': {
      // Gather, or build/feed at the hearth when standing by it.
      const nearHearth = Math.hypot(p.x - HEARTH.x, p.y - HEARTH.y) < 120;
      if (nearHearth && !p.fireLit) {
        const line = craftCampfire(p, sfx) || relightFire(p, sfx);
        if (line) setBanner(line, 3.5);
      } else if (nearHearth && p.fireLit && p.wood >= 1 && p.fireFuel < 70) {
        setBanner(refuelFire(p, sfx), 3);
      } else {
        actGather();
      }
      break;
    }
    case 'KeyF': {
      const line = p.fireLit ? refuelFire(p, sfx) : relightFire(p, sfx);
      if (line) setBanner(line, 3);
      break;
    }
    case 'Space':
      actSwing();
      e.preventDefault();
      break;
    case 'KeyQ': {
      const line = eatBerry(p);
      if (line) setBanner(line, 2.5);
      break;
    }
    case 'Digit2': {
      const line = eatMeal(p);
      if (line) setBanner(line, 2.5);
      break;
    }
    case 'Digit1': {
      const line = craftTorch(p, sfx);
      if (line) setBanner(line, 3);
      break;
    }
    case 'Digit3': {
      const line = placeFence(p, S.fences, sfx);
      if (line) setBanner(line, 3);
      break;
    }
    case 'Digit4': {
      const line = buildShelter(p, sfx);
      if (line) setBanner(line, 3);
      break;
    }
    case 'KeyS': {
      if (isNight(S.timeT) && p.shelterBuilt && Math.hypot(p.x - SHELTER_SPOT.x, p.y - SHELTER_SPOT.y) < 130) {
        const line = sleepInShelter(p);
        if (line) {
          // sleep jumps to dawn: run the dawn crossing, then the sleep line.
          S.timeT = 0.905;
          onDawn();
          setBanner(line, 4);
        }
      } else if (isNight(S.timeT) && p.shelterBuilt) {
        setBanner('GO TO THE SHELTER to sleep the night away.', 2.5);
      }
      break;
    }
    case 'KeyT': {
      // Rest an hour: the clock moves, the belly empties. A real mechanic, not a cheat.
      p.hunger = Math.max(0, p.hunger - 4);
      advanceTime(DAY_SECONDS / 24);
      setBanner('RESTED AN HOUR — -4 HUNGER. The moor does not wait.', 2);
      break;
    }
    case 'Digit5': {
      // Cook at the fire: 2 berries become a meal.
      const line = cookMeal(p, sfx);
      if (line) setBanner(line, 3);
      break;
    }
  }
});

window.addEventListener('keyup', (e) => {
  if (KEYMAP[e.code]) S.input[KEYMAP[e.code]] = false;
});

// Mouse: click near a node to gather it, click the hearth to tend the fire.
canvas.addEventListener('click', (e) => {
  if (S.phase === 'title') {
    S.phase = 'play';
    setBanner('DAY 1 — Gather wood, stone and berries before night. The hearth waits.', 5);
    return;
  }
  if (S.phase !== 'play') return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const sy = (e.clientY - rect.top) * (VIEW_H / rect.height);
  S.player.x = Math.max(24, Math.min(1600 - 24, S.cam.x + sx));
  S.player.y = Math.max(24, Math.min(1200 - 24, S.cam.y + sy));
  actGather();
});

// Screenshot presets (real states of the same simulation, fast-forwarded).
if (SHOT) {
  S.phase = 'play';
  applyShot(S, SHOT, { onDusk, onDawn, setBanner, sfx, rng });
}

// Test hook for the play-test: the screenshot script reads state through this.
window.__game = {
  state: S,
  start() { if (S.phase === 'title') { S.phase = 'play'; } },
  press(code) { window.dispatchEvent(new KeyboardEvent('keydown', { code })); },
  release(code) { window.dispatchEvent(new KeyboardEvent('keyup', { code })); },
};

requestAnimationFrame(loop);
