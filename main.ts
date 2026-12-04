// NOVA DRIFT hand-in program (Node 22+, standard library only, no install step).
// It copies the game (game/) and its screenshots (screenshots/) from beside this file into the
// output directory and writes dossier.json there with the kit's buildDossier, unchanged.
// The grader's output directory is /output; set MAKEFUN_OUTPUT_DIR to try it locally:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game itself with `node serve.ts`, then open http://localhost:8080.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// The gate's limits: 160 KiB of source text, 3-4 screenshots of at most 256 KiB each,
// and a game/ tree of at most 993 entries, 48 MiB and 1000-byte paths.
const caps: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

/** Mirror one top-level folder of the repository into the output directory, replacing any stale copy. */
function mirror(name: string): void {
  const from = join(root, name);
  const to = join(outDir, name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outDir, { recursive: true });
mirror('game');
mirror('screenshots');

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`NOVA DRIFT: wrote ${join(outDir, 'dossier.json')} (${dossier.byteLength} bytes) beside game/ and screenshots/`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`NOVA DRIFT: no dossier written: ${err.message}${err.limit ? ` (cap: ${err.limit})` : ''}`);
  process.exitCode = 1;
}
