// world.js — Cinder Moor: the clearing, the hearth, and everything Wren can gather.
// One job: build the map from a seed and answer "what node is near this point".
import { makeRng } from './rng.js';

export const WORLD_W = 1600;
export const WORLD_H = 1200;
export const HEARTH = { x: 800, y: 600 };
export const SHELTER_SPOT = { x: 700, y: 690 };

const NODE_DEFS = {
  pine: { hits: 3, label: 'PINE', wood: 1, resin: 1 },
  boulder: { hits: 2, label: 'BOULDER', stone: 1 },
  bush: { hits: 1, label: 'BERRY BUSH', berries: 2 },
};

export function createWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const placed = [{ x: HEARTH.x, y: HEARTH.y, r: 130 }, { x: SHELTER_SPOT.x, y: SHELTER_SPOT.y, r: 90 }];

  function farEnough(x, y, r) {
    return placed.every((p) => {
      const dx = p.x - x;
      const dy = p.y - y;
      return dx * dx + dy * dy > (p.r + r) * (p.r + r);
    });
  }

  function scatter(kind, count, radius) {
    let made = 0;
    let guard = 0;
    while (made < count && guard < 900) {
      guard++;
      const x = rng.range(90, WORLD_W - 90);
      const y = rng.range(90, WORLD_H - 90);
      if (!farEnough(x, y, radius)) continue;
      placed.push({ x, y, r: radius });
      nodes.push({
        id: nodes.length,
        kind,
        x,
        y,
        sway: rng.range(0, Math.PI * 2),
        size: rng.range(0.85, 1.25),
        hitsLeft: NODE_DEFS[kind].hits,
        maxHits: NODE_DEFS[kind].hits,
        regrows: kind === 'bush',
      });
      made++;
    }
  }

  scatter('pine', 26, 46);
  scatter('boulder', 14, 42);
  scatter('bush', 12, 40);

  // A few decorative stones and tufts that are never gathered.
  const decor = [];
  for (let i = 0; i < 40; i++) {
    decor.push({
      x: rng.range(40, WORLD_W - 40),
      y: rng.range(40, WORLD_H - 40),
      kind: rng.pick(['tuft', 'pebble', 'mushroom']),
      s: rng.range(0.7, 1.3),
    });
  }

  return { seed, nodes, decor, hearth: HEARTH, shelterSpot: SHELTER_SPOT };
}

export function nodeDef(kind) {
  return NODE_DEFS[kind];
}

// Nearest gatherable node within range of (x, y), or null.
export function nearestNode(world, x, y, range) {
  let best = null;
  let bestD = range * range;
  for (const n of world.nodes) {
    if (n.hitsLeft <= 0) continue;
    const dx = n.x - x;
    const dy = n.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

// Berry bushes grow back at dawn; stumps and spent boulders stay spent.
export function regrowAtDawn(world) {
  for (const n of world.nodes) {
    if (n.regrows) n.hitsLeft = n.maxHits;
  }
}

export function nodeYield(node) {
  return NODE_DEFS[node.kind];
}
