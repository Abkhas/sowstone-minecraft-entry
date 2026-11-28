// SOWSTONE's hand-in: the entry is game/ (static files a desktop browser loads
// offline) plus screenshots/; this program copies both to the output directory
// and writes dossier.json with the vendored make.fun library.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The caps are the scorer's (reference/gate.json): 160 KiB of source text,
// 4 screenshots of at most 256 KiB each, 993 files and 48 MiB of game files,
// and no path under game/ longer than 1000 bytes.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
// Rebuild from scratch so stale captures from an earlier hand-in never linger.
rmSync(join(out, 'game'), { recursive: true, force: true });
rmSync(join(out, 'screenshots'), { recursive: true, force: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

const parsed = JSON.parse(Buffer.from(dossier).toString('utf8'));
console.log(`SOWSTONE: ${parsed.images.length} screenshots, ${dossier.length} bytes of dossier -> ${join(out, 'dossier.json')}`);
