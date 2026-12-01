// crafting.js — the hearth recipes: what wood, stone, berries and resin become.
// One job: costs, checks, and effects. Every recipe spends one resource to save
// another — that trade is the game's second criterion.
import { HEARTH, SHELTER_SPOT } from './world.js';

export const RECIPES = {
  campfire: { name: 'CAMPFIRE', cost: { wood: 3, stone: 2 }, text: 'CAMPFIRE LIT — "Light is the only wall that matters."' },
  torch: { name: 'TORCH', cost: { wood: 1, resin: 1 }, text: 'TORCH CRAFTED — "A fistful of burning pine."' },
  meal: { name: 'COOKED MEAL', cost: { berries: 2 }, needsFire: true, text: 'MEAL COOKED — +35 HUNGER, +8 HP. "Hot food. Almost like home."' },
  fence: { name: 'SPIKE FENCE', cost: { wood: 3, stone: 2 }, text: 'SPIKE FENCE SET — "Let them test the points."' },
  shelter: { name: 'SHELTER', cost: { wood: 6, stone: 4 }, text: 'SHELTER RAISED — "A roof of pine and stone. Sleep here to skip a night."' },
};

export function canAfford(p, recipe) {
  for (const [k, v] of Object.entries(recipe.cost)) {
    if (p[k] < v) return false;
  }
  return true;
}

function pay(p, recipe) {
  for (const [k, v] of Object.entries(recipe.cost)) p[k] -= v;
}

function nearPoint(p, pt, range) {
  return Math.hypot(p.x - pt.x, p.y - pt.y) < range;
}

export function craftCampfire(p, sfx) {
  if (p.fireLit) return 'THE FIRE ALREADY BURNS — feed it with F near the hearth.';
  if (!nearPoint(p, HEARTH, 120)) return 'GO TO THE STONE HEARTH — the fire is built there, nowhere else.';
  if (!canAfford(p, RECIPES.campfire)) return 'NEED 3 WOOD + 2 STONE for a campfire.';
  pay(p, RECIPES.campfire);
  p.fireLit = true;
  p.fireFuel = 100;
  sfx('fire');
  return RECIPES.campfire.text;
}

export function refuelFire(p, sfx) {
  if (!p.fireLit) return 'NO FIRE TO FEED — build one at the hearth first.';
  if (!nearPoint(p, HEARTH, 120)) return 'STAND BY THE HEARTH to feed the fire.';
  if (p.wood < 1) return 'NO WOOD — the fire eats fast tonight.';
  if (p.fireFuel >= 100) return 'THE FIRE IS FULL — save the wood.';
  p.wood -= 1;
  p.fireFuel = Math.min(100, p.fireFuel + 30);
  sfx('fire');
  return 'FED THE FIRE — +30 FUEL. "Eat, little light."';
}

export function relightFire(p, sfx) {
  if (p.fireLit) return null;
  if (!nearPoint(p, HEARTH, 120)) return null;
  if (p.wood < 2) return 'NEED 2 WOOD to relight the dead fire.';
  p.wood -= 2;
  p.fireLit = true;
  p.fireFuel = 60;
  sfx('fire');
  return 'FIRE RELIT — +60 FUEL. "Again. Faster this time."';
}

export function craftTorch(p, sfx) {
  if (!canAfford(p, RECIPES.torch)) return 'NEED 1 WOOD + 1 RESIN for a torch.';
  pay(p, RECIPES.torch);
  p.torches += 1;
  sfx('craft');
  return RECIPES.torch.text;
}

export function cookMeal(p, sfx) {
  if (!p.fireLit) return 'NEED A LIT FIRE to cook — berries raw fill the belly poorly.';
  if (!nearPoint(p, HEARTH, 120)) return 'COOK AT THE FIRE — stand by the hearth.';
  if (!canAfford(p, RECIPES.meal)) return 'NEED 2 BERRIES for a cooked meal.';
  pay(p, RECIPES.meal);
  p.meals += 1;
  p.mealsCooked += 1;
  sfx('craft');
  return RECIPES.meal.text;
}

export function placeFence(p, fences, sfx) {
  if (!canAfford(p, RECIPES.fence)) return 'NEED 3 WOOD + 2 STONE for a spike fence.';
  if (fences.length >= 6) return 'SIX FENCES STAND — the moor has no more points to spare.';
  pay(p, RECIPES.fence);
  const fx = p.x + p.facing * 44;
  const fy = p.y;
  fences.push({ x: fx, y: fy, hits: 3 });
  p.fences += 1;
  sfx('craft');
  return RECIPES.fence.text;
}

export function buildShelter(p, sfx) {
  if (p.shelterBuilt) return 'THE SHELTER STANDS — sleep in it with S at night.';
  if (!nearPoint(p, SHELTER_SPOT, 130)) return 'BUILD AT THE RUINED HUT — the old stones mark the spot.';
  if (!canAfford(p, RECIPES.shelter)) return 'NEED 6 WOOD + 4 STONE for a shelter.';
  pay(p, RECIPES.shelter);
  p.shelterBuilt = true;
  sfx('craft');
  return RECIPES.shelter.text;
}

// Sleep through the night: +20 HP, -15 hunger, dawn comes. Only at night, only in
// a built shelter. Skipping a night costs a day of gathering — the trade.
export function sleepInShelter(p) {
  if (!p.shelterBuilt) return null;
  if (!nearPoint(p, SHELTER_SPOT, 130)) return null;
  p.hp = Math.min(p.maxHp, p.hp + 20);
  p.hunger = Math.max(0, p.hunger - 15);
  return 'SLEPT UNDER PINE AND STONE — +20 HP, -15 HUNGER. Dawn comes.';
}
