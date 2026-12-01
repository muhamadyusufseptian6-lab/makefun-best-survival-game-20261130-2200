// player.js — Wren Ashford: movement, stats, gathering, and everything she carries.
// One job: the survivor's body and pack. The world, the wolves and the recipes live
// in their own files.
import { WORLD_W, WORLD_H, nearestNode, nodeYield } from './world.js';

export const PLAYER_SPEED = 175;
export const GATHER_RANGE = 62;

export function createPlayer() {
  return {
    name: 'Wren Ashford',
    x: WORLD_W / 2 + 60,
    y: WORLD_H / 2 + 90,
    facing: 1, // -1 left, 1 right
    moving: false,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    maxHunger: 100,
    wood: 0,
    stone: 0,
    berries: 0,
    resin: 0,
    torches: 1,
    meals: 0,
    fences: 0,
    shelterBuilt: false,
    fireLit: false,
    fireFuel: 0, // 0..100
    fireMaxFuel: 100,
    swingT: 0, // torch swing animation timer
    swingCd: 0,
    gatherT: 0, // gather swing animation timer
    gatherCd: 0,
    gatherTarget: null,
    nightsSurvived: 0,
    wolvesDriven: 0,
    logsChopped: 0,
    stonesMined: 0,
    mealsCooked: 0,
    hurtT: 0, // red flash timer after a bite
  };
}

export function movePlayer(p, input, dt, world) {
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  if (dx !== 0 || dy !== 0) {
    const len = Math.hypot(dx, dy);
    dx /= len;
    dy /= len;
    p.facing = dx < 0 ? -1 : dx > 0 ? 1 : p.facing;
    p.x += dx * PLAYER_SPEED * dt;
    p.y += dy * PLAYER_SPEED * dt;
    p.moving = true;
  } else {
    p.moving = false;
  }
  p.x = Math.max(24, Math.min(WORLD_W - 24, p.x));
  p.y = Math.max(24, Math.min(WORLD_H - 24, p.y));
  // Soft push-out from solid nodes (trees and boulders are trunks, not walls).
  for (const n of world.nodes) {
    if (n.hitsLeft <= 0 || n.kind === 'bush') continue;
    const ddx = p.x - n.x;
    const ddy = p.y - n.y;
    const d = Math.hypot(ddx, ddy);
    const min = 30;
    if (d > 0.01 && d < min) {
      p.x = n.x + (ddx / d) * min;
      p.y = n.y + (ddy / d) * min;
    }
  }
  if (p.swingT > 0) p.swingT -= dt;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.gatherT > 0) p.gatherT -= dt;
  if (p.gatherCd > 0) p.gatherCd -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
}

// One gather hit on the nearest node. Returns a popup line for the HUD, or null.
export function gatherHit(p, world, sfx) {
  if (p.gatherCd > 0) return null;
  const node = nearestNode(world, p.x, p.y, GATHER_RANGE);
  if (!node) return null;
  p.gatherCd = 0.45;
  p.gatherT = 0.35;
  p.gatherTarget = node;
  const def = nodeYield(node);
  node.hitsLeft -= 1;
  if (node.kind === 'pine') {
    p.wood += def.wood;
    p.logsChopped += 1;
    if (node.hitsLeft === node.maxHits - 1 && def.resin) {
      p.resin += def.resin;
      sfx('chop');
      return `+${def.wood} WOOD, +${def.resin} RESIN — "The pine gives twice. Good."`;
    }
    sfx('chop');
    return node.hitsLeft > 0 ? `+${def.wood} WOOD — "Two more swings."` : `+${def.wood} WOOD — "Down it goes. Three logs."`;
  }
  if (node.kind === 'boulder') {
    p.stone += def.stone;
    p.stonesMined += 1;
    sfx('mine');
    return node.hitsLeft > 0 ? `+${def.stone} STONE — "The pick rings."` : `+${def.stone} STONE — "Split clean. The hearth will hold."`;
  }
  // bush
  p.berries += def.berries;
  sfx('pick');
  return `+${def.berries} BERRIES — "Sour, but they keep."`;
}

export function eatBerry(p) {
  if (p.berries <= 0) return null;
  if (p.hunger >= p.maxHunger) return 'HUNGER FULL — save the berries for the pot.';
  p.berries -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 12);
  return 'ATE A BERRY — +12 HUNGER. "Sour, but they keep."';
}

export function eatMeal(p) {
  if (p.meals <= 0) return null;
  p.meals -= 1;
  p.hunger = Math.min(p.maxHunger, p.hunger + 35);
  p.hp = Math.min(p.maxHp, p.hp + 8);
  return 'ATE A COOKED MEAL — +35 HUNGER, +8 HP. "Hot food. Almost like home."';
}

// Hunger always falls; faster at night. HP falls only when hunger is empty, and
// mends slowly beside a lit fire.
export function drainStats(p, dt, isNight, nearFire) {
  const rate = (100 / (3.5 * 120)) * (isNight ? 1.5 : 1);
  p.hunger = Math.max(0, p.hunger - rate * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - 2.5 * dt);
  } else if (nearFire && p.hp < p.maxHp) {
    p.hp = Math.min(p.maxHp, p.hp + 1.2 * dt);
  }
}

export function hurtPlayer(p, amount) {
  p.hp = Math.max(0, p.hp - amount);
  p.hurtT = 0.5;
}

export function fireRadius(p) {
  if (!p.fireLit) return 0;
  return 150 + p.fireFuel * 1.2;
}

export function isAlive(p) {
  return p.hp > 0;
}
