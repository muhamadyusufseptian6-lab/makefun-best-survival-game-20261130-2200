// render.js — everything the eye sees: the moor, the firelight, the pack, and the HUD.
// One job: draw the state. No game logic lives here, only pictures.
import { WORLD_W, WORLD_H, HEARTH, SHELTER_SPOT } from './world.js';
import { fireRadius } from './player.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

// Reused offscreen canvas for the night-light mask (never re-allocated per frame).
let lightCanvas = null;

// timeT: 0..1 across one day. 0 = 06:00 dawn, 0.5 = 18:00 dusk, 0.75 = midnight.
export function daylight(timeT) {
  if (timeT < 0.42) return 1; // morning + afternoon
  if (timeT < 0.55) return 1 - (timeT - 0.42) / 0.13 * 0.45; // dusk
  if (timeT < 0.9) return 0.55 - 0.28 * Math.sin(((timeT - 0.55) / 0.35) * Math.PI); // deep night
  return 0.55 + (timeT - 0.9) / 0.1 * 0.45; // dawn
}

export function clockText(timeT) {
  const minutes = Math.floor(timeT * 24 * 60) + 6 * 60;
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isNight(timeT) {
  return timeT >= 0.55 && timeT < 0.9;
}

function skyColor(timeT) {
  const d = daylight(timeT);
  if (d > 0.9) return ['#8ec9e8', '#cfe9d8'];
  if (d > 0.6) return ['#e8a56b', '#f2d3a0'];
  if (d > 0.4) return ['#3d4a6b', '#7a5a72'];
  return ['#141b2e', '#232c4a'];
}

export function draw(ctx, S) {
  const { world, player: p, pack, fences, timeT, cam, particles, popups } = S;
  const day = daylight(timeT);
  const night = isNight(timeT);

  ctx.save();
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);

  // ---- sky + ground (world space, but the sky fills the screen) ----
  const [skyTop, skyBot] = skyColor(timeT);
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  sky.addColorStop(0, skyTop);
  sky.addColorStop(1, skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.translate(-cam.x, -cam.y);
  // ground
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, night ? '#2c3a2a' : '#5d7a44');
  g.addColorStop(1, night ? '#22301f' : '#4a6338');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // dirt path from hearth to the ridge (north edge, where the cart will come)
  ctx.strokeStyle = night ? '#4a3f30' : '#8a6f4d';
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(HEARTH.x, HEARTH.y);
  ctx.quadraticCurveTo(HEARTH.x + 60, 300, HEARTH.x + 140, 150);
  ctx.stroke();
  // world border: a ring of dark pines hems the moor in
  ctx.strokeStyle = night ? '#16211a' : '#2e4a2a';
  ctx.lineWidth = 34;
  ctx.strokeRect(17, 17, WORLD_W - 34, WORLD_H - 34);

  drawDecor(ctx, world, night);
  for (const n of world.nodes) drawNode(ctx, n, timeT, S.animT);
  drawShelterSpot(ctx, p, timeT, S.animT);
  for (const f of fences) drawFence(ctx, f, night);
  drawHearth(ctx, p, timeT, S.animT, S.raining);
  for (const w of pack.wolves) drawWolf(ctx, w, night, S.animT);
  drawPlayer(ctx, p, S.animT);
  if (S.cartVisible) drawRescueCart(ctx, S.animT, timeT);
  drawParticles(ctx, particles, night);

  // ---- night darkness + firelight ----
  if (day < 0.98) {
    if (!lightCanvas) {
      lightCanvas = document.createElement('canvas');
      lightCanvas.width = VIEW_W;
      lightCanvas.height = VIEW_H;
    }
    const light = lightCanvas;
    const lctx = light.getContext('2d');
    lctx.fillStyle = `rgba(8, 12, 26, ${(1 - day) * 0.82})`;
    lctx.fillRect(0, 0, VIEW_W, VIEW_H);
    lctx.globalCompositeOperation = 'destination-out';
    const cut = (wx, wy, r, a) => {
      const grad = lctx.createRadialGradient(wx - cam.x, wy - cam.y, 8, wx - cam.x, wy - cam.y, r);
      grad.addColorStop(0, `rgba(0,0,0,${a})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(wx - cam.x, wy - cam.y, r, 0, Math.PI * 2);
      lctx.fill();
    };
    if (p.fireLit) cut(HEARTH.x, HEARTH.y, fireRadius(p) + 90, 0.95);
    cut(p.x, p.y, p.torches > 0 ? 120 : 80, 0.75);
    if (S.cartVisible) cut(HEARTH.x + 140, 150, 150, 0.9);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(light, 0, 0);
    ctx.translate(-cam.x, -cam.y);
  }

  // ---- floating popups (world space) ----
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'center';
  for (const pop of popups) {
    ctx.globalAlpha = Math.max(0, pop.life / pop.max);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y - (pop.max - pop.life) * 22);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // ---- HUD (screen space, parchment + wood, same art as the world) ----
  drawHUD(ctx, S, night);
}

function drawDecor(ctx, world, night) {
  for (const d of world.decor) {
    if (d.kind === 'tuft') {
      ctx.strokeStyle = night ? '#3d5238' : '#6d8a4e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(d.x - 6 * d.s, d.y);
      ctx.lineTo(d.x - 3 * d.s, d.y - 9 * d.s);
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x, d.y - 11 * d.s);
      ctx.moveTo(d.x + 6 * d.s, d.y);
      ctx.lineTo(d.x + 3 * d.s, d.y - 9 * d.s);
      ctx.stroke();
    } else if (d.kind === 'pebble') {
      ctx.fillStyle = night ? '#4a4a52' : '#8a8a90';
      ctx.beginPath();
      ctx.ellipse(d.x, d.y, 6 * d.s, 4 * d.s, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = night ? '#7a5a3a' : '#c98a4a';
      ctx.beginPath();
      ctx.arc(d.x, d.y - 4 * d.s, 5 * d.s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = night ? '#8a6a4a' : '#e8b878';
      ctx.fillRect(d.x - 2 * d.s, d.y - 4 * d.s, 4 * d.s, 7 * d.s);
    }
  }
}

function drawNode(ctx, n, timeT, animT) {
  const night = isNight(timeT);
  if (n.kind === 'pine') {
    const sway = Math.sin(animT * 1.2 + n.sway) * 2;
    ctx.fillStyle = '#5a3d24';
    ctx.fillRect(n.x - 4, n.y - 6, 8, 22);
    const greens = night ? ['#1e3a26', '#24452c', '#2a5233'] : ['#2e5a34', '#37703d', '#41824a'];
    const w = 34 * n.size;
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(n.x + sway - w * (0.55 - i * 0.16), n.y - 6 - i * 20 * n.size);
      ctx.lineTo(n.x + sway, n.y - 34 - i * 20 * n.size);
      ctx.lineTo(n.x + sway + w * (0.55 - i * 0.16), n.y - 6 - i * 20 * n.size);
      ctx.closePath();
      ctx.fill();
    }
    if (n.hitsLeft <= 0) {
      ctx.fillStyle = '#6a4a2e';
      ctx.fillRect(n.x - 12, n.y - 8, 24, 8);
      ctx.fillStyle = '#8a6a42';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('STUMP', n.x, n.y + 22);
    }
  } else if (n.kind === 'boulder') {
    ctx.fillStyle = night ? '#4c4c58' : '#8a8a94';
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, 26 * n.size, 20 * n.size, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = night ? '#5e5e6a' : '#a8a8b2';
    ctx.beginPath();
    ctx.ellipse(n.x - 6, n.y - 6, 12 * n.size, 8 * n.size, -0.4, 0, Math.PI * 2);
    ctx.fill();
    if (n.hitsLeft <= 0) {
      ctx.fillStyle = '#c9c9c9';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('SPENT', n.x, n.y + 30);
    }
  } else {
    ctx.fillStyle = night ? '#24402a' : '#3d6a35';
    ctx.beginPath();
    ctx.arc(n.x, n.y - 4, 20 * n.size, 0, Math.PI * 2);
    ctx.fill();
    if (n.hitsLeft > 0) {
      ctx.fillStyle = '#d23c3c';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + n.sway;
        ctx.beginPath();
        ctx.arc(n.x + Math.cos(a) * 12, n.y - 4 + Math.sin(a) * 8, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = '#c9c9c9';
      ctx.font = 'bold 11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('PICKED', n.x, n.y + 26);
    }
  }
  // hits-left pips above a worked node
  if (n.hitsLeft > 0 && n.hitsLeft < n.maxHits) {
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('•'.repeat(n.hitsLeft), n.x, n.y - 58 * n.size);
  }
}

function drawShelterSpot(ctx, p, timeT, animT) {
  const night = isNight(timeT);
  const sx = SHELTER_SPOT.x;
  const sy = SHELTER_SPOT.y;
  if (p.shelterBuilt) {
    ctx.fillStyle = night ? '#3a2c1c' : '#6a4a2a';
    ctx.beginPath();
    ctx.moveTo(sx - 52, sy + 18);
    ctx.lineTo(sx, sy - 42);
    ctx.lineTo(sx + 52, sy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = night ? '#2c3a24' : '#4a6a3a';
    ctx.beginPath();
    ctx.moveTo(sx - 44, sy + 18);
    ctx.lineTo(sx, sy - 32);
    ctx.lineTo(sx + 44, sy + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('SHELTER', sx, sy + 38);
  } else {
    ctx.strokeStyle = '#c9b98a';
    ctx.setLineDash([6, 5]);
    ctx.lineWidth = 2;
    ctx.strokeRect(sx - 52, sy - 42, 104, 62);
    ctx.setLineDash([]);
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('RUINED HUT — 6 WOOD + 4 STONE', sx, sy + 38);
  }
}

function drawFence(ctx, f, night) {
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(f.x + i * 14, f.y + 12);
    ctx.lineTo(f.x + i * 14, f.y - 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(f.x + i * 14 - 4, f.y - 20);
    ctx.lineTo(f.x + i * 14, f.y - 28);
    ctx.lineTo(f.x + i * 14 + 4, f.y - 20);
    ctx.closePath();
    ctx.fillStyle = night ? '#6a4a2a' : '#a8763e';
    ctx.fill();
  }
}

function drawHearth(ctx, p, timeT, animT, raining) {
  const night = isNight(timeT);
  const hx = HEARTH.x;
  const hy = HEARTH.y;
  // stone ring
  ctx.fillStyle = night ? '#4c4c58' : '#8a8a94';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(hx + Math.cos(a) * 26, hy + Math.sin(a) * 18, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  if (p.fireLit) {
    const flick = Math.sin(animT * 9) * 3 + Math.sin(animT * 23) * 2;
    const fh = 26 + flick + p.fireFuel * 0.12;
    // glow
    const glow = ctx.createRadialGradient(hx, hy - 10, 4, hx, hy - 10, 90);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.55)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(hx, hy - 10, 90, 0, Math.PI * 2);
    ctx.fill();
    // logs
    ctx.strokeStyle = '#5a3d24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(hx - 16, hy + 4);
    ctx.lineTo(hx + 16, hy - 4);
    ctx.moveTo(hx + 16, hy + 4);
    ctx.lineTo(hx - 16, hy - 4);
    ctx.stroke();
    // flame
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.moveTo(hx - 12, hy);
    ctx.quadraticCurveTo(hx - 8, hy - fh, hx, hy - fh - 8);
    ctx.quadraticCurveTo(hx + 8, hy - fh, hx + 12, hy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(hx - 6, hy);
    ctx.quadraticCurveTo(hx - 4, hy - fh * 0.55, hx, hy - fh * 0.6);
    ctx.quadraticCurveTo(hx + 4, hy - fh * 0.55, hx + 6, hy);
    ctx.closePath();
    ctx.fill();
    if (raining) {
      ctx.fillStyle = '#cfe9ff';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('RAIN DOUSES THE FIRE — FUEL BURNS 2x', hx, hy + 46);
    }
  } else {
    ctx.fillStyle = '#3a3a42';
    ctx.beginPath();
    ctx.ellipse(hx, hy, 18, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f3e6c8';
    ctx.font = 'bold 12px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('COLD HEARTH — 3 WOOD + 2 STONE (E)', hx, hy - 34);
  }
}

function drawWolf(ctx, w, night, animT) {
  const bob = Math.sin(animT * 6 + w.x * 0.01) * 1.5;
  ctx.save();
  ctx.translate(w.x, w.y + bob);
  ctx.fillStyle = night ? '#6a6a72' : '#8a8a92';
  // tail
  ctx.beginPath();
  ctx.moveTo(-16, -4);
  ctx.quadraticCurveTo(-30, -8, -26, 4);
  ctx.quadraticCurveTo(-18, 4, -14, 2);
  ctx.closePath();
  ctx.fill();
  // body
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // head
  ctx.beginPath();
  ctx.arc(20, -6, 9, 0, Math.PI * 2);
  ctx.fill();
  // ears
  ctx.beginPath();
  ctx.moveTo(14, -12);
  ctx.lineTo(16, -20);
  ctx.lineTo(20, -13);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, -13);
  ctx.lineTo(25, -20);
  ctx.lineTo(28, -12);
  ctx.closePath();
  ctx.fill();
  // legs
  ctx.strokeStyle = night ? '#6a6a72' : '#8a8a92';
  ctx.lineWidth = 3;
  const step = Math.sin(animT * 10 + w.y * 0.05) * 3;
  ctx.beginPath();
  ctx.moveTo(-12, 8);
  ctx.lineTo(-12 + step, 16);
  ctx.moveTo(12, 8);
  ctx.lineTo(12 - step, 16);
  ctx.stroke();
  // eyes: amber slits that read at night
  ctx.fillStyle = '#ffb02e';
  ctx.beginPath();
  ctx.arc(23, -8, 2, 0, Math.PI * 2);
  ctx.fill();
  // name tag above the pack leader's head
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(w.name.toUpperCase(), 0, -30);
  ctx.restore();
}

function drawPlayer(ctx, p, animT) {
  const bob = p.moving ? Math.sin(animT * 12) * 2 : Math.sin(animT * 2) * 1;
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  if (p.hurtT > 0) ctx.globalAlpha = 0.6 + 0.4 * Math.sin(animT * 30);
  // rust-red cloak
  ctx.fillStyle = '#a83c2a';
  ctx.beginPath();
  ctx.moveTo(0, -26);
  ctx.lineTo(-13, 12);
  ctx.lineTo(13, 12);
  ctx.closePath();
  ctx.fill();
  // hood + face
  ctx.fillStyle = '#8a2f20';
  ctx.beginPath();
  ctx.arc(0, -24, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f3d9b0';
  ctx.beginPath();
  ctx.arc(p.facing * 2, -24, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // axe / torch in hand
  if (p.swingT > 0) {
    const a = -0.6 + (0.35 - p.swingT) / 0.35 * 2.2;
    ctx.save();
    ctx.rotate(p.facing * a);
    ctx.strokeStyle = '#ffd23e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 30, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
  } else if (p.torches > 0) {
    ctx.strokeStyle = '#6a4a2a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(p.facing * 12, -6);
    ctx.lineTo(p.facing * 20, -20);
    ctx.stroke();
    ctx.fillStyle = '#ff8c2e';
    ctx.beginPath();
    ctx.arc(p.facing * 20, -23, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // gather swing
  if (p.gatherT > 0) {
    ctx.strokeStyle = '#c9b98a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 24, -0.5, 1.2);
    ctx.stroke();
  }
  ctx.restore();
  // name tag
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('WREN', p.x, p.y - 42 + bob);
}

function drawRescueCart(ctx, animT, timeT) {
  const cx = HEARTH.x + 140;
  const cy = 150;
  const sway = Math.sin(animT * 1.5) * 2;
  ctx.save();
  ctx.translate(cx, cy + sway);
  // lantern glow
  const glow = ctx.createRadialGradient(0, -14, 2, 0, -14, 70);
  glow.addColorStop(0, 'rgba(255, 210, 110, 0.8)');
  glow.addColorStop(1, 'rgba(255, 210, 110, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, -14, 70, 0, Math.PI * 2);
  ctx.fill();
  // cart
  ctx.fillStyle = '#4a3421';
  ctx.fillRect(-26, -8, 52, 14);
  ctx.fillStyle = '#6a4a2a';
  ctx.beginPath();
  ctx.arc(-16, 10, 8, 0, Math.PI * 2);
  ctx.arc(16, 10, 8, 0, Math.PI * 2);
  ctx.fill();
  // lantern
  ctx.fillStyle = '#ffd26e';
  ctx.fillRect(-5, -26, 10, 14);
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 2;
  ctx.strokeRect(-5, -26, 10, 14);
  ctx.restore();
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('THE RESCUE CART — ONE MORE NIGHT', cx, cy + 34);
}

function drawParticles(ctx, particles, night) {
  for (const pt of particles) {
    if (pt.kind === 'ember') {
      ctx.fillStyle = `rgba(255, ${140 + Math.floor(pt.life * 60)}, 40, ${Math.min(1, pt.life)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'fly') {
      ctx.fillStyle = `rgba(190, 255, 120, ${0.35 + 0.35 * Math.sin(pt.life * 6)})`;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2, 0, Math.PI * 2);
      ctx.fill();
    } else if (pt.kind === 'rain') {
      ctx.strokeStyle = 'rgba(180, 210, 240, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - 4, pt.y + 14);
      ctx.stroke();
    }
  }
}

// ---- HUD ----
function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

function bar(ctx, x, y, w, h, frac, fill, label) {
  ctx.fillStyle = '#241a10';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 2, y + 2, (w - 4) * Math.max(0, Math.min(1, frac)), h - 4);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 6, y + h / 2 + 5);
}

function drawHUD(ctx, S, night) {
  const { player: p, day, timeT, pack, fences } = S;
  const t = clockText(timeT);
  const nightNow = isNight(timeT);
  const nightIn = !nightNow ? Math.max(0, (0.55 - timeT) * 120) : 0; // seconds to dusk
  const mm = Math.floor(nightIn / 60);
  const ss = Math.floor(nightIn % 60);

  // top-left: day + dial + clock
  panel(ctx, 12, 12, 300, 64);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(`DAY ${day} / 7`, 24, 36);
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`${t}  ${nightNow ? '— NIGHT' : '— DAYLIGHT'}`, 24, 58);
  // sun/moon dial
  const cx = 288;
  const cy = 44;
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, Math.PI, 0);
  ctx.stroke();
  const ang = Math.PI + timeT * Math.PI;
  const sx = cx + Math.cos(ang) * 18;
  const sy = cy + Math.sin(ang) * 18;
  ctx.fillStyle = nightNow ? '#e8e8f3' : '#ffd23e';
  ctx.beginPath();
  ctx.arc(sx, sy, 7, 0, Math.PI * 2);
  ctx.fill();

  // top-center: objective + countdown (G5: named deadline + visible consequence)
  panel(ctx, 330, 12, 620, 64);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 17px Georgia, serif';
  ctx.fillText('RESCUE CART RETURNS AT DAWN OF DAY 8', 640, 36);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 14px Georgia, serif';
  if (day >= 8) {
    ctx.fillText('THE CART IS HERE — WREN GOES HOME', 640, 58);
  } else if (nightNow) {
    ctx.fillText(`NIGHT ${day} — THE GREYBACK PACK IS OUT  •  RESCUE IN ${8 - day} NIGHTS`, 640, 58);
  } else {
    ctx.fillText(`NIGHT FALLS IN ${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}  •  RESCUE IN ${8 - day} NIGHTS`, 640, 58);
  }

  // top-right: threat meter
  const near = pack.wolves.filter((w) => w.state !== 'flee').length;
  panel(ctx, 968, 12, 300, 64);
  ctx.textAlign = 'left';
  ctx.fillStyle = near > 0 ? '#ff9a5e' : '#f3e6c8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText(`GREYBACK PACK: ${near} NEAR`, 980, 36);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`WOLVES DRIVEN OFF: ${p.wolvesDriven}`, 980, 58);

  // bottom-left: HP + hunger
  panel(ctx, 12, 620, 300, 88);
  bar(ctx, 24, 632, 276, 22, p.hp / p.maxHp, '#c93a2a', `HP ${Math.ceil(p.hp)} / ${p.maxHp}`);
  bar(ctx, 24, 662, 276, 22, p.hunger / p.maxHunger, '#e8a13c', `HUNGER ${Math.ceil(p.hunger)} / ${p.maxHunger}`);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(p.hunger <= 0 ? 'STARVING — HP FALLS' : p.hp < 30 ? 'WOUNDED — EAT OR REST BY THE FIRE' : 'WREN ASHFORD · CINDER MOOR', 24, 702);

  // bottom-center: inventory (named items + counts, hotkeys)
  panel(ctx, 330, 620, 620, 88);
  const items = [
    ['WOOD', p.wood, ''],
    ['STONE', p.stone, ''],
    ['BERRIES', p.berries, 'Q eat'],
    ['RESIN', p.resin, ''],
    ['TORCH', p.torches, 'SPACE'],
    ['MEAL', p.meals, '2 eat'],
  ];
  let ix = 344;
  ctx.textAlign = 'center';
  for (const [name, count, key] of items) {
    ctx.fillStyle = count > 0 ? '#f3e6c8' : '#8a7a5e';
    ctx.font = 'bold 15px Georgia, serif';
    ctx.fillText(name, ix + 42, 644);
    ctx.font = 'bold 22px Georgia, serif';
    ctx.fillText(String(count), ix + 42, 672);
    if (key) {
      ctx.fillStyle = '#c9a86a';
      ctx.font = '12px Georgia, serif';
      ctx.fillText(key, ix + 42, 692);
    }
    ix += 100;
  }

  // bottom-right: fire fuel + shelter
  panel(ctx, 968, 620, 300, 88);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(p.fireLit ? `FIRE FUEL ${Math.ceil(p.fireFuel)}%` : 'FIRE: COLD', 980, 644);
  bar(ctx, 980, 652, 180, 16, p.fireLit ? p.fireFuel / 100 : 0, '#ff8c2e', '');
  ctx.fillStyle = '#f3e6c8';
  ctx.font = '13px Georgia, serif';
  ctx.fillText(p.shelterBuilt ? 'SHELTER: BUILT (S to sleep)' : 'SHELTER: NOT BUILT', 980, 692);
  ctx.fillText(`FENCES: ${fences.length}`, 1170, 692);

  // event banner (diegetic line, fades)
  if (S.banner && S.bannerLife > 0) {
    ctx.globalAlpha = Math.min(1, S.bannerLife);
    ctx.textAlign = 'center';
    ctx.font = 'italic bold 18px Georgia, serif';
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(S.banner, VIEW_W / 2, 108);
    ctx.globalAlpha = 1;
  }

  // controls hint
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(243, 230, 200, 0.75)';
  ctx.font = '12px Georgia, serif';
  ctx.fillText('WASD move · E gather · SPACE torch · F feed fire · 1/2/3/4 craft · H help', VIEW_W - 12, 616);

  // hurt vignette
  if (p.hurtT > 0) {
    ctx.fillStyle = `rgba(180, 30, 20, ${p.hurtT * 0.35})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

export function drawTitle(ctx, animT) {
  ctx.fillStyle = '#141b2e';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // ember glow
  const glow = ctx.createRadialGradient(640, 520, 10, 640, 520, 420);
  glow.addColorStop(0, 'rgba(255, 150, 50, 0.35)');
  glow.addColorStop(1, 'rgba(255, 150, 50, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 84px Georgia, serif';
  ctx.fillText('EMBERLIGHT', 640, 220);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText('7 nights  •  40 logs  •  1 fire  •  9 wolves', 640, 268);
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('Wren Ashford is stranded on Cinder Moor. The rescue cart returns at dawn of day 8.', 640, 330);
  ctx.fillText('Gather by day. Keep the fire alive. Do not let the Greyback pack in.', 640, 360);
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillStyle = Math.floor(animT * 2) % 2 === 0 ? '#ffe9b0' : '#c9a86a';
  ctx.fillText('PRESS ENTER TO BEGIN', 640, 450);
  ctx.fillStyle = '#c9b98a';
  ctx.font = '16px Georgia, serif';
  ctx.fillText('WASD move · E gather · SPACE swing torch · F feed fire · 1 torch · 2 meal · 3 fence · 4 shelter · S sleep · H help', 640, 520);
}

export function drawEnd(ctx, won, day, stats) {
  ctx.fillStyle = won ? 'rgba(20, 40, 26, 0.88)' : 'rgba(30, 12, 12, 0.88)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(won ? 'THE CART RETURNS' : 'THE MOOR KEEPS WREN', 640, 260);
  ctx.fillStyle = '#f3e6c8';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(
    won
      ? 'Dawn of day 8. Lanterns crest the ridge, and Wren goes home with 40 logs still to burn.'
      : `Night ${day} took her. The fire went out first — the pack only finished the job.`,
    640,
    320,
  );
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText(
    `Nights survived ${stats.nights}  •  Wolves driven off ${stats.driven}  •  Logs chopped ${stats.logs}  •  Meals cooked ${stats.meals}`,
    640,
    390,
  );
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#c9b98a';
  ctx.fillText('Press R to try the moor again', 640, 460);
}
