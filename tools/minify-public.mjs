// Minify plain (non-compiled) front-end assets inside public/ only.
//
// Source files under assets/ stay readable; `npm run build` copies
// assets/ to public/ first, then this script minifies the copies
// in place (2026-12-22 performance batch A). It refuses to touch
// anything outside public/ so a stray run can never overwrite the
// readable sources. Compiled SFC output is minified separately by
// tools/build-frontend.mjs.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transform } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC_ASSETS = resolve(ROOT, 'public', 'assets');
if (!PUBLIC_ASSETS.endsWith(join('public', 'assets'))) {
  throw new Error(`refusing to minify outside public/assets: ${PUBLIC_ASSETS}`);
}

const FILES = [
  'main.mjs', 'dav-mounts.mjs', 'drive-mounts.mjs', 'file-type.mjs', 'skin.js',
  'main.css', 'skin-starship.css', 'font.css',
];

for (const name of FILES) {
  const file = join(PUBLIC_ASSETS, name);
  if (!existsSync(file)) throw new Error(`missing public asset: ${name}`);
  const loader = name.endsWith('.css') ? 'css' : 'js';
  let source = readFileSync(file, 'utf8');
  // Plain modules importing the shared file-type table get the
  // version query (assets are immutable-cached; unversioned would
  // pin a stale table forever).
  if (loader === 'js') {
    const version = JSON.parse(readFileSync(
      join(ROOT, 'assets', 'version.json'), 'utf8')).version;
    source = source.replaceAll(
      "'/assets/file-type.mjs'", `'/assets/file-type.mjs?v=${version}'`);
  }
  const { code } = await transform(source, {
    loader, minify: true, charset: 'utf8',
    target: loader === 'css' ? 'safari16' : 'es2020',
  });
  writeFileSync(file, code);
  console.log(`minified public/assets/${name}: ${source.length} -> ${code.length} B`);
}
