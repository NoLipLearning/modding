// Puts everything the Unity project needs but git does not carry into Assets/: the 3D files, voices and letters
// (made by packages/godot/build/all.mjs), the rules, and Microsoft's ClearScript, which runs the rules.
//   node build/setup.mjs <generated folder> [folder with bold.ttf and text.ttf]
import { execFileSync } from 'node:child_process';
import { constants, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { films } from './films.mjs';
import { writeFonts } from './fonts.mjs';
import { writeLists } from './sound.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const [from, letters] = process.argv.slice(2).map((p) => resolve(p));
if (!from) throw new Error('say where the generated folder is');
const assets = resolve(here, '../Assets');
const dir = (p) => (mkdirSync(`${assets}/${p}`, { recursive: true }), `${assets}/${p}`);

for (const f of ['rules', 'net']) execFileSync(process.execPath, [`${here}/${f}.mjs`], { stdio: 'inherit' });
const res = dir('Resources');
for (const f of ['rules.js', 'game.js', 'side.js', 'lips.js', 'content.json']) copyFileSync(resolve(here, '../generated', f), `${res}/${f}.txt`);
if (letters) copyFileSync(`${letters}/bold.ttf`, `${res}/letters.bytes`);
if (letters) for (const f of ['bold.ttf', 'text.ttf']) copyFileSync(`${letters}/${f}`, `${dir('Resources/fonts')}/${f}`);
// The letters of the on-screen display.
writeFonts(dir('Resources/hud'));
// The recordings, which Assets/Scripts/Sound reads as files. 33,000 of them: Unity would look at each one, so they stay
// outside Assets and go into the finished game (Make.cs). On a Mac the copy
// takes no room of its own. How sounds reach two ears: Chromium's own measurements.
const heard = dir('../generated/streaming/sound');
// Only what is new: looking at every file again takes minutes.
if (!existsSync(`${heard}/index.json`)) cpSync(`${from}/sound`, heard, { recursive: true, mode: constants.COPYFILE_FICLONE });
console.log(`${writeLists(dir('../generated/streaming/sound'))} shared lines listed`);
copyFileSync(`${here}/hrtf.wav`, `${res}/hrtf.bytes`);

// The dog and the street's small models, all in one folder: the game asks for them by name. And the cards' pictures.
const pub = resolve(here, '../../client/public');
for (const f of readdirSync(`${pub}/models`, { recursive: true, withFileTypes: true }))
  if (f.isFile()) copyFileSync(`${f.parentPath}/${f.name}`, `${dir('../generated/streaming/models')}/${f.name}`);
for (const f of readdirSync(`${pub}/menu/calls`).filter((f) => !f.endsWith('.webm')))
  copyFileSync(`${pub}/menu/calls/${f}`, `${dir('../generated/streaming/menu/calls')}/${f}`);
await films(dir('../generated/streaming/menu'));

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
  // Runs the listener for the microphone (Assets/Scripts/Mic).
  'microsoft.ml.onnxruntime.managed': ['lib/netstandard2.0/Microsoft.ML.OnnxRuntime.dll', '', '1.32.0'],
  // Reads Ogg Vorbis recordings.
  nvorbis: ['lib/netstandard2.0/NVorbis.dll', '', '0.10.5'],
  'harfbuzzsharp.nativeassets.win32': ['runtimes/win-x64/native/libHarfBuzzSharp.dll', 'win/', harf],
};
for (const [name, [file, sub, v = version]] of Object.entries(parts)) {
  const zip = `${dir('../generated/nuget')}/${name}.${v}.zip`;
  if (!existsSync(zip)) {
    const got = await fetch(`https://api.nuget.org/v3-flatcontainer/${name}/${v}/${name}.${v}.nupkg`);
    if (!got.ok) throw new Error(`${name}: ${got.status}`);
    writeFileSync(zip, Buffer.from(await got.arrayBuffer()));
  }
  // tar opens zip files on both Mac and Windows.
  execFileSync('tar', ['-xf', zip, '-C', dir(`Plugins/ClearScript/${sub}`), '--strip-components', `${file.split('/').length - 1}`, file]);
}
console.log('Assets are ready');
