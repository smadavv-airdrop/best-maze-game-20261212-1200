// The entrypoint the grader runs: Node 22+, standard library only, one cpu, ten seconds.
//
// Ember Labyrinth ships as plain static files — game/index.html and the ES modules beside it, no
// library to install, no asset to fetch, no network request at run time — so handing the entry in
// is two copies and one file:
//   game/        -> <out>/game/          the playable tree the scorer serves
//   screenshots/ -> <out>/screenshots/   the entry images, first by name is the cover
//   <out>/dossier.json                   the summary an AI judge reads, built by the vendored
//                                        make.fun library from what actually landed in <out>
// Every number the judge is shown therefore comes out of the copied files themselves, never out of
// a literal typed here. A refusal from the scorer's own caps prints the reason and exits 1, so
// running `MAKEFUN_OUTPUT_DIR=out node main.ts` locally is where a too-large screenshot or a stray
// symlink shows up before submitting.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts      # outside the grader's container
//   node main.ts                             # inside it: /output
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DossierError, GAME_PATH_MAX_BYTES, buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

/** Where this file sits, so the copies below never depend on the shell's cwd. */
const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's caps, from its own gate: how much text it keeps, which images it takes, what tree it allows. */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(out, { recursive: true });

let missing = false;

/** Copies one directory from beside this file into `out`. */
function handOver(name: string): void {
  const from = join(here, name);
  if (!existsSync(from)) {
    console.error(`missing: ${name}/ is not beside main.ts`);
    missing = true;
    return;
  }
  cpSync(from, join(out, name), { recursive: true });
  console.log(`${name}/ -> ${join(out, name)}`);
}

handOver('game');
handOver('screenshots');

if (missing) {
  process.exitCode = 1;
} else {
  try {
    const dossier = buildDossier(out, CAPS);
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log(`dossier.json: ${dossier.length} bytes`);
  } catch (error) {
    // buildDossier stops at its first refusal: name it and the cap it broke, then fail the run.
    if (!(error instanceof DossierError)) throw error;
    console.error(`dossier refused: ${error.message}`);
    console.error(`cap: ${error.limit ?? 'the input itself'}`);
    process.exitCode = 1;
  }
}
