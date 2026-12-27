// Puts everything the Unity project needs but git does not carry into Assets/: the 3D files, voices and letters
// (made by packages/godot/build/all.mjs), the rules, and Microsoft's ClearScript, which runs the rules.
//   node build/setup.mjs <generated folder> [folder with bold.ttf and text.ttf]
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFonts } from './fonts.mjs';
import { writeLists } from './sound.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const [from, letters] = process.argv.slice(2).map((p) => resolve(p));
if (!from) throw new Error('say where the generated folder is');
const assets = resolve(here, '../Assets');
const dir = (p) => (mkdirSync(`${assets}/${p}`, { recursive: true }), `${assets}/${p}`);

execFileSync(process.execPath, [`${here}/rules.mjs`], { stdio: 'inherit' });
const res = dir('Resources');
for (const f of ['rules.js', 'play.js', 'lips.js', 'content.json']) copyFileSync(resolve(here, '../generated', f), `${res}/${f}.txt`);
for (const f of ['lights.json', 'sound.json']) copyFileSync(`${from}/${f}`, `${res}/${f}.txt`);
cpSync(`${from}/sound`, dir('Resources/sound'), { recursive: true });
for (const f of readdirSync(from).filter((f) => f.endsWith('.glb')))
  copyFileSync(`${from}/${f}`, `${dir(f.startsWith('person') ? 'Resources/people' : 'Generated')}/${f}`);
if (letters) copyFileSync(`${letters}/bold.ttf`, `${res}/letters.bytes`);
if (letters) for (const f of ['bold.ttf', 'text.ttf']) copyFileSync(`${letters}/${f}`, `${dir('Resources/fonts')}/${f}`);
// The letters of the on-screen display.
writeFonts(dir('Resources/hud'));
// The same recordings for today's own sound code (Assets/Scripts/Sound), which reads them as files. On a Mac the copy
// takes no room of its own. How sounds reach two ears: Chromium's own measurements.
cpSync(`${from}/sound`, dir('StreamingAssets/sound'), { recursive: true, mode: constants.COPYFILE_FICLONE });
console.log(`${writeLists(dir('StreamingAssets/sound'))} shared lines listed`);
copyFileSync(`${here}/hrtf.wav`, `${res}/hrtf.bytes`);

copyFileSync(resolve(here, '../../client/public/models/k9.bin'), `${res}/k9.bin.bytes`);

const version = '7.5.1.1';
const skia = '3.119.4';
const harf = '8.3.1.5';
const parts = {
  'microsoft.clearscript.core': ['lib/netstandard2.1/ClearScript.Core.dll', ''],
  'microsoft.clearscript.v8': ['lib/netstandard2.1/ClearScript.V8.dll', ''],
  'microsoft.clearscript.v8.icudata': ['lib/netstandard1.0/ClearScript.V8.ICUData.dll', ''],
  'microsoft.clearscript.v8.native.osx-arm64': ['runtimes/osx-arm64/native/ClearScriptV8.osx-arm64.dylib', 'mac/'],
  'microsoft.clearscript.v8.native.win-x64': ['runtimes/win-x64/native/ClearScriptV8.win-x64.dll', 'win/'],
  'system.runtime.compilerservices.unsafe': ['lib/netstandard2.0/System.Runtime.CompilerServices.Unsafe.dll', '', '6.0.0'],
  // Google's drawing library, for the faces and signs that today's game paints on a web canvas.
  skiasharp: ['lib/netstandard2.1/SkiaSharp.dll', '', skia],
  'skiasharp.nativeassets.macos': ['runtimes/osx/native/libSkiaSharp.dylib', 'mac/', skia],
  'skiasharp.nativeassets.win32': ['runtimes/win-x64/native/libSkiaSharp.dll', 'win/', skia],
  // What a browser uses to set letters beside each other, for the on-screen display.
  'skiasharp.harfbuzz': ['lib/netstandard2.1/SkiaSharp.HarfBuzz.dll', '', skia],
  harfbuzzsharp: ['lib/netstandard2.1/HarfBuzzSharp.dll', '', harf],
  'harfbuzzsharp.nativeassets.macos': ['runtimes/osx/native/libHarfBuzzSharp.dylib', 'mac/', harf],
  // Reads Ogg Vorbis recordings.
  nvorbis: ['lib/netstandard2.0/NVorbis.dll', '', '0.10.5'],
  'harfbuzzsharp.nativeassets.win32': ['runtimes/win-x64/native/libHarfBuzzSharp.dll', 'win/', harf],
};
for (const [name, [file, sub, v = version]] of Object.entries(parts)) {
  const zip = `${tmpdir()}/${name}.zip`;
  const got = await fetch(`https://api.nuget.org/v3-flatcontainer/${name}/${v}/${name}.${v}.nupkg`);
  if (!got.ok) throw new Error(`${name}: ${got.status}`);
  writeFileSync(zip, Buffer.from(await got.arrayBuffer()));
  // tar opens zip files on both Mac and Windows.
  execFileSync('tar', ['-xf', zip, '-C', dir(`Plugins/ClearScript/${sub}`), '--strip-components', `${file.split('/').length - 1}`, file]);
}
console.log('Assets are ready');
