# EMBERLIGHT: 7 nights, 40 logs, 1 fire, 9 wolves

[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/muhamadyusufseptian6-lab/makefun-best-survival-game-20261130-2200/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/muhamadyusufseptian6-lab/makefun-best-survival-game-20261130-2200/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

**Wren Ashford is stranded on Cinder Moor. The rescue cart returns at dawn of day 8 — survive 7 nights.**

A complete survival game that plays offline in a desktop browser from its own files. By day, Wren chops pines, mines boulders and picks berries across a hand-placed moor; by night, the Greyback pack circles the firelight, testing whether the fire holds. Wood becomes fire, torch, fence or shelter — every log is a choice between safety, defence and attack. Rain doubles how fast the fire burns. Berries grow back at dawn. On night 7, the rescue cart's lantern appears on the ridge: one more night, and Wren goes home.

## How to play

Open `game/index.html` in desktop Chrome (or run `node serve.ts` and open http://localhost:8080). No network, no install.

| Key | Action |
| --- | --- |
| WASD / arrows | Walk the moor |
| E | Gather · build the campfire at the hearth · feed the fire |
| SPACE | Swing the torch, drive a wolf off |
| F | Feed the fire (1 wood = +30 fuel) |
| 1 | Craft a torch (1 wood + 1 resin) |
| 5 | Cook a meal at a lit fire (2 berries → +35 hunger, +8 HP) |
| Q / 2 | Eat a berry (+12 hunger) / eat a cooked meal |
| 3 | Set a spike fence (3 wood + 2 stone) |
| 4 | Raise a shelter (6 wood + 4 stone) |
| S | Sleep in the shelter at night — skip the night (+20 HP, −15 hunger) |
| T | Rest an hour (−4 hunger) |
| P / H | Pause / help |

Click anywhere to walk there and gather. Win at dawn of day 8; lose if HP reaches 0.

## What is in the frame

- **Day and night** — a 2-minute day, dusk, deep night with firelight, dawn; the sun/moon dial and clock in the HUD
- **Health and hunger** — bars that drain, mend by the fire, and fall when hunger hits zero
- **Small inventory** — wood, stone, berries, resin, torch, meal, all named, all counted
- **Something gathered** — pines, boulders, berry bushes, each with hit counts
- **Something built** — campfire at the stone hearth, spike fences, a pine-and-stone shelter
- **A threat** — the Greyback pack: 3–9 named wolves that circle the light and lunge when it dies

## Structure

`game/src/` splits the game by job: `rng.js` (seeded random), `world.js` (the moor), `player.js` (Wren), `wolves.js` (the pack), `crafting.js` (the hearth recipes), `render.js` (all drawing + HUD), `audio.js` (synthesized sounds), `main.js` (the loop), `shots.js` (screenshot poses). Deterministic: one seed replays the same moor; no `Math.random`, no network.

## License

MIT — see [LICENSE](LICENSE).

---
Built for the make.fun bounty **best-survival-game-20261130-2200**. Referral code: `515temp1`
