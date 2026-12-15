// Twin Night Market v2 — hand-in program (Node 22, standard library only).
// Five levels, 45 differences, combo streaks, animated festival scene.
// Copies game/ and screenshots/ from this repository to the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR elsewhere) and writes
// dossier.json with the vendored make.fun library. The output directory is
// never deleted; files are written over whatever is already there.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

function repoRoot(): string {
  const candidates = [
    process.env.MAKEFUN_BOT_DIR,
    dirname(fileURLToPath(import.meta.url)),
    process.cwd(),
  ];
  for (const dir of candidates) {
    if (dir && existsSync(join(dir, 'game', 'index.html'))) return dir;
  }
  return dirname(fileURLToPath(import.meta.url));
}

const root = repoRoot();
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const dossier = buildDossier(out, caps);
writeFileSync(join(out, 'dossier.json'), dossier);
console.log('Twin Night Market v2 handed in: game/, screenshots/ (4 renders), ' +
  'dossier.json (' + dossier.length + ' bytes) -> ' + out);
