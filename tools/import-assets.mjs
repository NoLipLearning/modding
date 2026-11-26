// Unpacks the Quaternius asset packs (CC0) into packages/client/public/packs/, keeping each pack's
// folder structure but only the web-loadable parts: glTF/GLB exports, their textures, previews and
// licence files. FBX and engine-specific duplicates (Unity/Unreal) are skipped.
//
//   npm run assets:import                # reads ~/Desktop/assets
//   npm run assets:import -- <zip dir>   # or any folder holding the .zip packs
//
// The output is gitignored (~340 MB unpacked); re-run this after a fresh clone.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const src = process.argv[2] ?? join(homedir(), 'Desktop', 'assets');
const out = 'packages/client/public/packs';

/** zip file name -> [output folder, path prefix inside the zip to strip, include filter] */
const PACKS = {
  'Downtown City MegaKit[Standard].zip': [
    'downtown-city',
    '',
    (p) =>
      /^Exports\/glTF \(Godot\)\//.test(p) ||
      /^Textures\/[^/]+$/.test(p) ||
      /^(Preview_\d\.jpg|License_Standard\.txt)$/.test(p),
  ],
  'Universal Base Characters[Standard].zip': [
    'base-characters',
    'Universal Base Characters[Standard]/',
    (p) => !/FBX|\/Unity\/|Unreal-Engine-README|\.fbx$/i.test(p),
  ],
  'Universal Animation Library[Standard].zip': [
    'animation-library',
    'Universal Animation Library[Standard]/',
    (p) => /^Unreal-Godot\/|^(License|README)\.txt$/.test(p),
  ],
};

if (!existsSync(src)) {
  console.error(`Asset folder not found: ${src}`);
  process.exit(1);
}
let total = 0;
for (const [zip, [dir, strip, keep]] of Object.entries(PACKS)) {
  const zipPath = join(src, zip);
  if (!existsSync(zipPath)) {
    console.warn(`skip: ${zip} not in ${src}`);
    continue;
  }
  const entries = execFileSync('unzip', ['-Z1', zipPath], { encoding: 'utf8', maxBuffer: 1 << 26 })
    .split('\n')
    .filter((e) => e && !e.endsWith('/') && e.startsWith(strip) && keep(e.slice(strip.length)));
  const dest = join(out, dir);
  mkdirSync(dest, { recursive: true });
  // Extract into a temp dir then move, so the zip's own top-level folder is stripped.
  const tmp = join(out, `.tmp-${dir}`);
  execFileSync('rm', ['-rf', tmp]);
  mkdirSync(tmp, { recursive: true });
  for (let i = 0; i < entries.length; i += 200)
    // -qq quiet, -o overwrite; entries are literal paths, so escape unzip's wildcard characters.
    execFileSync('unzip', [
      '-qq',
      '-o',
      zipPath,
      ...entries.slice(i, i + 200).map((e) => e.replace(/[[\]*?]/g, '\\$&')),
      '-d',
      tmp,
    ]);
  execFileSync('rsync', ['-a', `${join(tmp, strip)}/`, `${dest}/`]);
  execFileSync('rm', ['-rf', tmp]);
  const size = du(dest);
  total += size;
  console.log(`${dir}: ${entries.length} files, ${(size / 1e6).toFixed(1)} MB`);
}
fixMissingImages(out);
console.log(`total ${(total / 1e6).toFixed(1)} MB in ${out}`);

/** Some exports reference `X_png.png` while the pack ships `X.png`; copy the file under that name. */
function fixMissingImages(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) fixMissingImages(p);
    else if (f.endsWith('.gltf'))
      for (const img of JSON.parse(readFileSync(p, 'utf8')).images ?? []) {
        const want = join(dir, img.uri ?? '');
        const have = want.replace(/_png\.png$/, '.png');
        if (img.uri && !existsSync(want) && have !== want && existsSync(have)) copyFileSync(have, want);
      }
  }
}

function du(p) {
  const s = statSync(p);
  if (!s.isDirectory()) return s.size;
  return readdirSync(p).reduce((n, f) => n + du(join(p, f)), 0);
}
