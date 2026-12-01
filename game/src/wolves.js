// wolves.js — the Greyback pack: the threat that owns the night.
// One job: spawn, circle, lunge, bite, flee. They fear firelight and a swung torch,
// and they always leave at dawn.
import { makeRng } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';

export const WOLF_NAMES = ['Greyback', 'Ashpaw', 'Old Thorn', 'Mottle', 'Quickjaw', 'Silent Rook', 'Brindle', 'Night-Eyes', 'Frostbite'];

export function createPack() {
  return { wolves: [], spawnedNight: 0 };
}

export function spawnNightPack(pack, night, seed) {
  const rng = makeRng(seed * 1000 + night * 77);
  const count = Math.min(2 + night, 9);
  pack.wolves = [];
  for (let i = 0; i < count; i++) {
    const edge = rng.int(0, 3);
    let x;
    let y;
    if (edge === 0) { x = rng.range(60, WORLD_W - 60); y = 60; }
    else if (edge === 1) { x = rng.range(60, WORLD_W - 60); y = WORLD_H - 60; }
    else if (edge === 2) { x = 60; y = rng.range(60, WORLD_H - 60); }
    else { x = WORLD_W - 60; y = rng.range(60, WORLD_H - 60); }
    pack.wolves.push({
      name: WOLF_NAMES[i % WOLF_NAMES.length],
      x,
      y,
      hp: 20,
      state: 'approach',
      circleAngle: rng.range(0, Math.PI * 2),
      circleDir: rng.chance(0.5) ? 1 : -1,
      speed: rng.range(95, 125),
      biteCd: 0,
      lungeT: 0,
      fleeT: 0,
      growlT: rng.range(2, 9),
    });
  }
  pack.spawnedNight = night;
  return count;
}

export function updateWolves(pack, p, dt, fireR, isNight, fences, sfx) {
  let nearest = Infinity;
  for (const w of pack.wolves) {
    if (w.biteCd > 0) w.biteCd -= dt;
    if (w.growlT > 0) w.growlT -= dt;
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    const dist = Math.hypot(dx, dy);
    if (dist < nearest) nearest = dist;

    if (!isNight) {
      w.state = 'flee';
    }

    if (w.state === 'flee') {
      w.fleeT += dt;
      const ex = w.x - p.x;
      const ey = w.y - p.y;
      const el = Math.hypot(ex, ey) || 1;
      w.x += (ex / el) * 190 * dt;
      w.y += (ey / el) * 190 * dt;
      continue;
    }

    if (w.state === 'approach') {
      const step = w.speed * dt;
      w.x += (dx / (dist || 1)) * step;
      w.y += (dy / (dist || 1)) * step;
      // Stop at the firelight's edge and start circling — unless the fire is out.
      if (fireR > 0 && dist <= fireR + 26) {
        w.state = 'circle';
        w.circleAngle = Math.atan2(dy, dx);
      } else if (fireR === 0 && dist < 240) {
        w.state = 'lunge';
        w.lungeT = 0.9;
      }
    } else if (w.state === 'circle') {
      w.circleAngle += w.circleDir * 0.45 * dt;
      const targetR = fireR > 0 ? fireR + 24 : 130;
      const tx = p.x + Math.cos(w.circleAngle) * targetR;
      const ty = p.y + Math.sin(w.circleAngle) * targetR;
      w.x += (tx - w.x) * Math.min(1, 2.2 * dt);
      w.y += (ty - w.y) * Math.min(1, 2.2 * dt);
      // A wolf sometimes tests the line: if the fire is out, it lunges.
      if (fireR === 0) {
        w.state = 'lunge';
        w.lungeT = 0.9;
      }
      if (w.growlT <= 0) {
        w.growlT = 11;
        sfx('growl');
      }
    } else if (w.state === 'lunge') {
      w.lungeT -= dt;
      const step = w.speed * 1.9 * dt;
      w.x += (dx / (dist || 1)) * step;
      w.y += (dy / (dist || 1)) * step;
      if (dist < 30 && w.biteCd <= 0) {
        w.biteCd = 1.5;
        w.state = 'circle';
        w.circleAngle = Math.atan2(dy, dx) + Math.PI;
        return { bite: 12, wolf: w };
      }
      if (w.lungeT <= 0) {
        w.state = fireR > 0 ? 'circle' : 'approach';
        w.circleAngle = Math.atan2(dy, dx);
      }
    }

    // Spike fences hold the line: a wolf that touches one is thrown back.
    for (const f of fences) {
      const fdx = w.x - f.x;
      const fdy = w.y - f.y;
      const fd = Math.hypot(fdx, fdy);
      if (fd < 34 && fd > 0.01) {
        w.x = f.x + (fdx / fd) * 34;
        w.y = f.y + (fdy / fd) * 34;
        w.state = 'circle';
        w.circleAngle = Math.atan2(w.y - p.y, w.x - p.x);
        f.hits -= 1;
        sfx('fence');
      }
    }
    w.x = Math.max(20, Math.min(WORLD_W - 20, w.x));
    w.y = Math.max(20, Math.min(WORLD_H - 20, w.y));
  }
  // Drop fences that have been smashed through.
  for (let i = fences.length - 1; i >= 0; i--) {
    if (fences[i].hits <= 0) fences.splice(i, 1);
  }
  return { bite: 0, nearest };
}

// A swung torch drives off every wolf close enough to feel its heat.
export function torchSwing(pack, p) {
  let driven = 0;
  for (const w of pack.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < 95 && w.state !== 'flee') {
      w.state = 'flee';
      w.fleeT = 0;
      driven += 1;
    }
  }
  return driven;
}

export function packNear(pack, p) {
  let n = 0;
  for (const w of pack.wolves) {
    if (w.state !== 'flee' && Math.hypot(w.x - p.x, w.y - p.y) < 420) n++;
  }
  return n;
}

export function clearPack(pack) {
  pack.wolves = [];
}
