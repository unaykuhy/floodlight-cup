// Floodlight Cup hand-in program (Node 22, standard library only).
//
// The game itself is game/: plain static files that open in a desktop browser with no
// build step and no network request. This program does what the bounty's harness asks:
// it copies game/ and screenshots/ beside its output directory and writes
// out/dossier.json, the summary an AI judge reads, using the kit's own
// vendor/makefun-game.ts. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// It refuses (and says why) an entry the scorer would refuse: a missing page, too many
// or oversized screenshots, a game tree over its caps, or a dossier over its byte cap.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repositoryRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The soccer scorer's own limits: 160 KiB of source text, at most 4 screenshots of
// 256 KiB each, at most 993 files and 48 MiB under game/, each path at most 1000 bytes.
const SOCCER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Copy the entry's game and screenshots into `outputDirectory`, then write its dossier. */
function handIn(): void {
  const gameSource = join(repositoryRoot, 'game');
  const screenshotsSource = join(repositoryRoot, 'screenshots');
  if (!existsSync(join(gameSource, 'index.html'))) {
    throw new Error(`main.ts: ${gameSource}/index.html is missing: game/ holds the playable page at its root`);
  }
  if (!existsSync(screenshotsSource)) {
    throw new Error(`main.ts: ${screenshotsSource}/ is missing: it holds 3 or 4 real screenshots of the game`);
  }
  mkdirSync(outputDirectory, { recursive: true });
  cpSync(gameSource, join(outputDirectory, 'game'), { recursive: true });
  cpSync(screenshotsSource, join(outputDirectory, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outputDirectory, SOCCER_CAPS);
  writeFileSync(join(outputDirectory, 'dossier.json'), dossier);
  console.log(`main.ts: wrote ${join(outputDirectory, 'dossier.json')} (${dossier.byteLength} bytes)`);
}

try {
  handIn();
} catch (error) {
  if (error instanceof DossierError) {
    // The grader hides a run's output, so a local run is where the reason is read.
    console.error(`main.ts: no dossier.json written: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
