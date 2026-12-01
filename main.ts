// Emberlight — entry packer.
//
// Takes the game and its screenshots from the folders sitting next to this
// script, stages them into the output folder, and asks the make.fun vendor
// library to write the dossier that describes them. Nothing here reaches
// the network and nothing random happens: the same input always stages the
// same bytes, so two runs land byte for byte identical.
//
// Usage: node main.ts
//   The output folder comes from MAKEFUN_OUTPUT_DIR when it is set, and
//   defaults to /output. The folder itself is never removed — only what is
//   inside it is cleared first, so a second run starts from a clean slate.

import { cpSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

// Where this script lives on disk; every input path hangs off it, so the
// working directory the command was launched from never matters.
const scriptDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the bounty gate hands the scorer: how much text the dossier may
// carry, how many screenshots and how large each may be, and how big the
// game tree may grow. Passing the gate's own numbers means this packer
// refuses exactly where the scorer would.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function clearContents(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function stageInputs(): void {
  cpSync(join(scriptDir, 'game'), join(outputDir, 'game'), { recursive: true });
  cpSync(join(scriptDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

clearContents(outputDir);
stageInputs();

const dossier = buildDossier(outputDir, dossierCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);

console.log(`staged game/ and screenshots/ into ${outputDir}`);
console.log(`wrote dossier.json (${dossier.length} bytes)`);
