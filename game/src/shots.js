// shots.js — screenshot presets: real states of the same simulation, fast-forwarded
// to the moment each picture needs. Nothing here invents a scene the game cannot
// reach by playing; it only sets the clock, the pack and the pack's contents.
// One job: pose the game for its four pictures.
import { spawnNightPack } from './wolves.js';
import { HEARTH, SHELTER_SPOT } from './world.js';

function setPlayer(S, patch) {
  Object.assign(S.player, patch);
}

function placeWolves(S, spots) {
  // spots: [{angleDeg, dist, state}] around the player (or the hearth).
  S.pack.wolves = spots.map((s, i) => {
    const a = (s.angleDeg * Math.PI) / 180;
    const cx = s.around === 'hearth' ? HEARTH.x : S.player.x;
    const cy = s.around === 'hearth' ? HEARTH.y : S.player.y;
    return {
      name: ['Greyback', 'Ashpaw', 'Old Thorn', 'Mottle', 'Quickjaw'][i % 5],
      x: cx + Math.cos(a) * s.dist,
      y: cy + Math.sin(a) * s.dist,
      hp: 20,
      state: s.state || 'circle',
      circleAngle: a,
      circleDir: 1,
      speed: 110,
      biteCd: 0,
      lungeT: 0,
      fleeT: 0,
      growlT: 6,
    };
  });
  S.pack.spawnedNight = S.day;
}

export function applyShot(S, shot, hooks) {
  const p = S.player;
  const { setBanner } = hooks;
  // Put Wren by the hearth so the fire, the shelter and the pack all fit one frame.
  p.x = HEARTH.x + 60;
  p.y = HEARTH.y + 90;
  S.cam.x = Math.max(0, Math.min(1600 - 1280, p.x - 640));
  S.cam.y = Math.max(0, Math.min(1200 - 720, p.y - 360));

  if (shot === 'cover') {
    // Dusk, day 3: fire lit, shelter built, two fences up, three wolves at the
    // light's edge, pack full, rain starting. The whole game in one frame.
    S.day = 3;
    S.timeT = 0.52; // 18:30 — dusk, the light is going
    S.raining = false;
    setPlayer(S, { hp: 78, hunger: 64, wood: 12, stone: 8, berries: 5, resin: 3, torches: 1, meals: 2, shelterBuilt: true, fireLit: true, fireFuel: 58, wolvesDriven: 9, logsChopped: 14, nightsSurvived: 2 });
    S.fences = [
      { x: HEARTH.x - 90, y: HEARTH.y + 150, hits: 3 },
      { x: HEARTH.x + 150, y: HEARTH.y + 120, hits: 2 },
    ];
    placeWolves(S, [
      { angleDeg: 200, dist: 300, state: 'circle', around: 'hearth' },
      { angleDeg: 330, dist: 320, state: 'circle', around: 'hearth' },
      { angleDeg: 80, dist: 310, state: 'circle', around: 'hearth' },
    ]);
    setBanner("Greyback snarls: 'The fire will not last forever.'", 30);
  } else if (shot === 'gather') {
    // Bright morning, day 2: Wren mid-chop at a pine, berries on the bush beside her.
    S.day = 2;
    S.timeT = 0.18; // 10:20
    setPlayer(S, { hp: 96, hunger: 88, wood: 6, stone: 4, berries: 3, resin: 1, torches: 1, meals: 0, shelterBuilt: false, fireLit: false, fireFuel: 0, wolvesDriven: 0, logsChopped: 4, nightsSurvived: 1 });
    // Stand her at the pine nearest the hearth, so hearth + shelter stay in frame.
    const pine = S.world.nodes
      .filter((n) => n.kind === 'pine')
      .sort((a, b) => (a.x - HEARTH.x) ** 2 + (a.y - HEARTH.y) ** 2 - ((b.x - HEARTH.x) ** 2 + (b.y - HEARTH.y) ** 2))[0];
    if (pine) {
      p.x = pine.x + 46;
      p.y = pine.y + 20;
      p.gatherT = 0.3;
      p.gatherTarget = pine;
      pine.hitsLeft = 2;
    }
    S.cam.x = Math.max(0, Math.min(1600 - 1280, p.x - 640));
    S.cam.y = Math.max(0, Math.min(1200 - 720, p.y - 360));
    setBanner('+1 WOOD — "Two more swings."', 30);
  } else if (shot === 'night') {
    // Full night, day 4: five wolves circling the firelight, torch mid-swing, rain.
    S.day = 4;
    S.timeT = 0.72; // 23:15
    S.raining = true;
    setPlayer(S, { hp: 78, hunger: 41, wood: 9, stone: 6, berries: 2, resin: 2, torches: 1, meals: 1, shelterBuilt: true, fireLit: true, fireFuel: 42, wolvesDriven: 11, logsChopped: 21, nightsSurvived: 3, swingT: 0.3, swingCd: 0.3 });
    S.fences = [
      { x: HEARTH.x - 110, y: HEARTH.y + 140, hits: 2 },
      { x: HEARTH.x + 140, y: HEARTH.y - 60, hits: 3 },
    ];
    placeWolves(S, [
      { angleDeg: 190, dist: 290, state: 'circle', around: 'hearth' },
      { angleDeg: 250, dist: 300, state: 'circle', around: 'hearth' },
      { angleDeg: 310, dist: 295, state: 'circle', around: 'hearth' },
      { angleDeg: 40, dist: 305, state: 'circle', around: 'hearth' },
      { angleDeg: 120, dist: 320, state: 'lunge', around: 'hearth' },
    ]);
    setBanner('The pack circles. The fire holds — for now.', 30);
  } else if (shot === 'dawn') {
    // Dawn of day 8: the rescue cart's lantern on the ridge, wolves fleeing.
    // Wren walks up the ridge path so the cart is in frame with her.
    S.day = 8;
    S.timeT = 0.93; // 06:20 — first light
    S.cartVisible = true;
    setPlayer(S, { x: HEARTH.x + 140, y: 260, hp: 64, hunger: 22, wood: 4, stone: 3, berries: 1, resin: 0, torches: 1, meals: 0, shelterBuilt: true, fireLit: true, fireFuel: 18, wolvesDriven: 17, logsChopped: 38, nightsSurvived: 7 });
    S.cam.x = Math.max(0, Math.min(1600 - 1280, p.x - 640));
    S.cam.y = 0; // ridge at the top of the frame
    S.fences = [{ x: HEARTH.x - 90, y: HEARTH.y + 150, hits: 1 }];
    placeWolves(S, [
      { angleDeg: 150, dist: 300, state: 'flee', around: 'player' },
      { angleDeg: 20, dist: 300, state: 'flee', around: 'player' },
    ]);
    setBanner('Lanterns on the ridge — the cart kept its promise.', 30);
  }
  S.nightSpawned = shot === 'night' || shot === 'cover';
}
