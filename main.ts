// Comet Cup Soccer — the hand-in program (Node 22, standard library only).
//
// It hands the game in: copies this repository's game/ and screenshots/
// into the output directory and writes /output/dossier.json, the summary
// the judge reads, using the vendored make.fun library. The game itself is
// plain static files (game/index.html plus ES modules, no libraries and no
// network requests), so the dossier is built straight from those files.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_IMAGES,
  DossierError,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps: text_max_bytes shapes the dossier text; the rest
// refuse an entry the scorer would refuse (too many or too large
// screenshots, game/ over its file/byte caps, a game path over 1000 bytes).
// game/ counts beside /output's own 1000-entry cap, its screenshots/ and
// dossier.json, so the caps below leave them room.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: DOSSIER_MAX_IMAGES, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one, each path
  // with the cap it is over, and exit 1. The grader keeps a run's output
  // from you, so a local run (above) is where you read this before you submit.
  for (const line of dossierRefusals(out, caps)) console.error(line);
  process.exitCode = 1;
}

// Every refusal buildDossier would make of `dir` under `caps`, one line
// each, where buildDossier itself stops at the first: a cap with the path
// over it and what was measured, or another rule a file breaks. It reads
// only directory listings and each screenshot's first 8 bytes.
function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const num = (v: number): string => v.toLocaleString('en-US');
  const isDir = (path: string): boolean => {
    try { return lstatSync(path).isDirectory(); } catch { return false; }
  };
  const list = (path: string, shown: string) => {
    try { return readdirSync(path, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };
  const walk = (path: string, shown: string, count: { n: number; bytes: number }) => {
    for (const e of list(path, shown)) {
      const p = join(path, e.name);
      const s = `${shown}/${e.name}`;
      if (e.isDirectory()) { count.n += 1; walk(p, s, count); continue; }
      count.n += 1;
      try { count.bytes += lstatSync(p).size; } catch { found.push(`dossier: ${s} cannot be read`); }
      if (Buffer.byteLength(s, 'utf8') > (caps.game_path_max_bytes ?? 1000)) {
        found.push(`dossier cap: ${s} path is ${Buffer.byteLength(s, 'utf8')} bytes, over ${caps.game_path_max_bytes}`);
      }
    }
  };
  const gameCount = { n: 0, bytes: 0 };
  walk(join(dir, 'game'), 'game', gameCount);
  if (gameCount.n > (caps.game_max_files ?? 993)) {
    found.push(`dossier cap: game has ${num(gameCount.n)} entries, over ${caps.game_max_files}`);
  }
  if (gameCount.bytes > (caps.game_max_bytes ?? 50331648)) {
    found.push(`dossier cap: game is ${num(gameCount.bytes)} bytes, over ${num(caps.game_max_bytes ?? 50331648)}`);
  }
  const shots = list(join(dir, 'screenshots'), 'screenshots').filter((e) => !e.name.startsWith('.'));
  if (shots.length > (caps.screenshots?.max ?? 4)) {
    found.push(`dossier cap: ${shots.length} screenshots, over ${caps.screenshots?.max}`);
  }
  if (!isDir(join(dir, 'game'))) found.push('dossier: game/ is missing');
  if (!found.length) found.push('dossier: buildDossier refused the entry (see its error above)');
  return found;
}
