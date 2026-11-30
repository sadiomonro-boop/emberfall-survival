// Emberfall entry program (Node 22, standard library only).
//
// It hands the game in: copies the static game/ folder and the screenshots/
// folder from beside this file into the output directory, then writes
// /output/dossier.json with buildDossier from the vendored make.fun library.
//
// Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// The gate caps dossier.json at 1.5 MiB (RULES.txt), tighter than the
// library's own 4 MiB constant, so enforce the gate's number here.
const DOSSIER_GATE_MAX_BYTES = 1572864;

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: the text cap shapes the dossier,
// the rest refuse an entry the scorer would refuse outright.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countEntries(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    total += 1;
    if (statSync(p).isDirectory()) total += countEntries(p);
  }
  return total;
}

function totalBytes(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) total += totalBytes(p);
    else total += st.size;
  }
  return total;
}

function listShots(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => !n.startsWith('.'))
    .sort();
}

function main(): number {
  const started = Date.now();
  const gameSrc = join(repoRoot, 'game');
  const shotsSrc = join(repoRoot, 'screenshots');
  const gameDst = join(outDir, 'game');
  const shotsDst = join(outDir, 'screenshots');

  if (!existsSync(gameSrc)) {
    console.error('main.ts: game/ is missing beside this file');
    return 1;
  }
  const gameFiles = countEntries(gameSrc);
  if (gameFiles > caps.game_max_files) {
    console.error(`main.ts: game/ holds ${gameFiles} entries, cap is ${caps.game_max_files}`);
    return 1;
  }
  const gameBytes = totalBytes(gameSrc);
  if (gameBytes > caps.game_max_bytes) {
    console.error(`main.ts: game/ is ${gameBytes} bytes, cap is ${caps.game_max_bytes}`);
    return 1;
  }
  const shots = listShots(shotsSrc);
  if (shots.length < 3 || shots.length > caps.screenshots.max) {
    console.error(`main.ts: screenshots/ holds ${shots.length} images, need 3-${caps.screenshots.max}`);
    return 1;
  }
  for (const shot of shots) {
    const size = statSync(join(shotsSrc, shot)).size;
    if (size > caps.screenshots.max_bytes) {
      console.error(`main.ts: screenshots/${shot} is ${size} bytes, cap is ${caps.screenshots.max_bytes}`);
      return 1;
    }
  }

  mkdirSync(outDir, { recursive: true });
  cpSync(gameSrc, gameDst, { recursive: true });
  mkdirSync(shotsDst, { recursive: true });
  if (existsSync(shotsSrc)) cpSync(shotsSrc, shotsDst, { recursive: true });

  let dossier: Uint8Array;
  try {
    dossier = buildDossier(outDir, caps);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('main.ts: dossier refused — ' + err.message);
      return 1;
    }
    throw err;
  }
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  const bytes = dossier.length;
  if (bytes > DOSSIER_GATE_MAX_BYTES) {
    console.error(`main.ts: dossier.json is ${bytes} bytes, cap is ${DOSSIER_GATE_MAX_BYTES}`);
    return 1;
  }
  const ms = Date.now() - started;
  console.log(
    `main.ts: packed ${gameFiles} game files + ${shots.length} screenshots ` +
    `(${shots.join(', ')}) in ${ms} ms; dossier.json ${bytes} bytes`,
  );
  return 0;
}

process.exitCode = main();
