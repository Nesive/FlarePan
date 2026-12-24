// Precompile Vue SFCs at build time.
//
// Why: the old entry loaded vue3-sfc-loader (1.84 MB raw / ~396 KB brotli)
// from a CDN and compiled every .vue file in the browser before first
// paint. That alone put FCP in the seconds range even on localhost and
// ~7 s on slow networks. Here each assets/*.vue becomes a plain ES
// module under assets/compiled-<version>/ (versioned directory, so the
// immutable long-cache headers stay safe), component styles are bundled
// into front.css / admin.css, and the page only ships the Vue runtime.
//
// Run via `npm run build` (also runnable standalone: node tools/build-frontend.mjs).
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync,
  rmSync, writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compileScript, compileStyle, compileTemplate, parse,
} from '@vue/compiler-sfc';
import { transform as esbuildTransform } from 'esbuild';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'assets');
const version = JSON.parse(
  readFileSync(join(ASSETS, 'version.json'), 'utf8')).version;
const OUT_NAME = `compiled-${version}`;
const OUT = join(ASSETS, OUT_NAME);

// Drop stale compiled dirs from previous versions.
for (const name of readdirSync(ASSETS)) {
  if (name.startsWith('compiled-') && name !== OUT_NAME) {
    rmSync(join(ASSETS, name), { recursive: true, force: true });
  }
}
mkdirSync(OUT, { recursive: true });

// Self-host the Vue runtime (no CDN dependency, versioned long cache).
mkdirSync(join(ASSETS, 'vendor'), { recursive: true });
copyFileSync(
  join(ROOT, 'node_modules/vue/dist/vue.runtime.esm-browser.prod.js'),
  join(ASSETS, 'vendor/vue.runtime.esm-browser.prod.js'));

function rewriteImports(code) {
  return code
    // Bare 'vue' needs an import map, which Safari < 16.4 ignores:
    // the entry module then dies and the skeleton never lifts
    // (iOS 16 field report 2026-12-24). Rewrite to the real
    // versioned vendor path at build time instead.
    .replace(/(['"])vue\1/g,
      `$1/assets/vendor/vue.runtime.esm-browser.prod.js?v=${version}$1`)
    // Sibling SFCs now live next to each other as .mjs in the same
    // versioned directory (static and dynamic imports alike).
    .replace(/(['"])\.\/([A-Za-z]+)\.vue\1/g, '$1./$2.mjs$1')
    // Shared plain modules get the version query for immutable caching.
    .replace(/(['"])(\/assets\/[a-z-]+\.mjs)\1/g, `$1$2?v=${version}$1`);
}

const frontCss = [];
const adminCss = [];
const files = readdirSync(ASSETS).filter((f) => f.endsWith('.vue')).sort();

for (const file of files) {
  const name = file.replace(/\.vue$/, '');
  const source = readFileSync(join(ASSETS, file), 'utf8');
  const { descriptor, errors } = parse(source, { filename: file });
  if (errors.length) throw new Error(`${file}: ${errors.join('; ')}`);
  const id = `data-v-${name.toLowerCase()}`;
  const scoped = descriptor.styles.some((s) => s.scoped);

  let scriptCode;
  let bindings;
  if (descriptor.scriptSetup) {
    const compiled = compileScript(descriptor, { id });
    scriptCode = compiled.content;
    bindings = compiled.bindings;
  } else if (descriptor.script) {
    scriptCode = descriptor.script.content;
  } else {
    scriptCode = 'export default {};';
  }
  scriptCode = rewriteImports(scriptCode);
  if (!/export\s+default/.test(scriptCode)) {
    throw new Error(`${file}: no default export`);
  }
  scriptCode = scriptCode.replace(/export\s+default/, 'const __sfc__ =');

  let renderCode = '';
  if (descriptor.template) {
    const tpl = compileTemplate({
      source: descriptor.template.content,
      filename: file,
      id,
      scoped,
      compilerOptions: { mode: 'module', bindingMetadata: bindings },
    });
    if (tpl.errors.length) throw new Error(`${file} template: ${tpl.errors}`);
    renderCode = rewriteImports(tpl.code).replace(
      /export\s+function\s+render/, 'function render');
  }

  const out = [
    `// Precompiled from assets/${file} by tools/build-frontend.mjs. Do not edit.`,
    scriptCode,
    renderCode,
    renderCode ? '__sfc__.render = render;' : '',
    scoped ? `__sfc__.__scopeId = ${JSON.stringify(id)};` : '',
    'export default __sfc__;',
    '',
  ].join('\n');
  // Minify compiled output (2026-12-22 performance batch A):
  // App.mjs alone drops ~275 KB -> ~135 KB raw, halving parse cost
  // on warm cache too. __PAN_VERSION__ placeholders (e.g. Admin
  // background URL) are stamped with the current version here so a
  // version bump can never leave a stale ?v= behind.
  const stamped = out.replaceAll('__PAN_VERSION__', version);
  const { code: minified } = await esbuildTransform(stamped, {
    loader: 'js', minify: true, target: 'es2020', charset: 'utf8',
  });
  writeFileSync(join(OUT, `${name}.mjs`), minified);

  for (const style of descriptor.styles) {
    const compiled = compileStyle({
      source: style.content, filename: file, id, scoped: style.scoped,
    });
    if (compiled.errors.length) {
      throw new Error(`${file} style: ${compiled.errors}`);
    }
    (name === 'Admin' ? adminCss : frontCss).push(
      `/* ${file} */\n${compiled.code}`);
  }
  console.log(`compiled ${file} -> ${OUT_NAME}/${name}.mjs (${out.length} -> ${minified.length} B)`);
}

for (const [cssName, parts] of [['front.css', frontCss], ['admin.css', adminCss]]) {
  const joined = parts.join('\n').replaceAll('__PAN_VERSION__', version);
  const { code } = await esbuildTransform(joined, {
    loader: 'css', minify: true, target: 'safari16', charset: 'utf8',
  });
  writeFileSync(join(OUT, cssName), code);
  console.log(`${cssName} ${joined.length} -> ${code.length} B`);
}

// Stale-version guard: any ?v=20YYMMDD-NN in compiled output or the
// HTML shells that is not the current version fails the build. This
// is the check that would have caught the Admin background image
// downloading twice under an old version URL (2026-12-22 audit).
const stalePattern = /\?v=(20\d{6}-\d{2})/g;
const guardFiles = [
  ...readdirSync(OUT).map((f) => join(OUT, f)),
  join(ROOT, 'index.html'), join(ROOT, 'admin.html'), join(ROOT, '404.html'),
  // font.css carries the font-core ?v= stamp and is not compiled,
  // so it needs the same guard (2026-12-22 batch D).
  join(ASSETS, 'font.css'),
];
for (const file of guardFiles) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(stalePattern)) {
    if (match[1] !== version) {
      throw new Error(
        `stale ?v=${match[1]} in ${file} (current version ${version})`);
    }
  }
}
console.log(`stale ?v= guard passed (version ${version})`);
// Legacy-WebKit guard: no import maps and no bare 'vue' specifier may
// ship again (Safari < 16.4 cannot resolve them; see rewriteImports).
for (const file of guardFiles) {
  const text = readFileSync(file, 'utf8');
  if (/type="importmap"/.test(text) || /from\s*['"]vue['"]/.test(text) ||
      /import\(\s*['"]vue['"]\s*\)/.test(text)) {
    throw new Error(`importmap/bare vue specifier in ${file}`);
  }
}
console.log('legacy webkit guard passed (no importmap, no bare vue)');

if (!existsSync(join(ASSETS, 'vendor/vue.runtime.esm-browser.prod.js'))) {
  throw new Error('vue runtime copy failed');
}

// Responsive background variants, generated from the 2560px original
// (390 KB) so the repo does not need binary copies committed.
// 2026-12-24: the background is the LCP element on the front page, so
// quality dropped (1600 q72->q50: 117->84 KB; 900 q70->q50: 44->32 KB,
// visually indistinguishable under the frosted panel) and a 1280px
// tier (~69 KB) covers laptop widths instead of the full 1600.
const sharp = (await import('sharp')).default;
for (const [width, quality, name] of [
  [1600, 50, 'bg-light-1600.webp'],
  [1280, 55, 'bg-light-1280.webp'],
  [900, 50, 'bg-light-900.webp'],
]) {
  await sharp(join(ASSETS, 'bg-light.webp'))
    .resize({ width }).webp({ quality, effort: 6 })
    .toFile(join(ASSETS, name));
  console.log(`generated ${name}`);
}
