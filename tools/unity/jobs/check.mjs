// Does the C# move the mouths exactly as audio/lipSync.ts does, and does work beside the game come back as it should?
//   node tools/unity/jobs/check.mjs        needs `dotnet` 8 on the path; about 20 seconds
// The old side is bridge/lips.ts itself. Both get the same lines: a made-up voice, some of the game's recordings (left out
// without ffmpeg), and lines without a recording. Every number they write down must be the same, to the last digit.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const out = mkdtempSync(join(tmpdir(), 'jobs-'));

/** Something like a voice: a buzz through two moving filters, a hiss now and then, and a pause. */
function voice(seconds, hz) {
  const pcm = new Float32Array(Math.round(seconds * hz));
  let seed = 7;
  const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const old = [0, 0, 0, 0];
  let turn = 0;
  for (let i = 0; i < pcm.length; i++) {
    const t = i / hz;
    const beat = (t * 4.3) % 1;
    const said = Math.abs(t - seconds / 2) < 0.15 ? 0 : Math.sin(Math.PI * beat) ** 0.5;
    turn += (120 + 25 * Math.sin(t * 3)) / hz;
    let x = beat > 0.8 ? (dice() - 0.5) * 0.4 : turn % 1 < 0.1 ? 1 : -0.1;
    [500 + 250 * Math.sin(t * 9), 1500 + 700 * Math.sin(t * 5.3)].forEach((f, k) => {
      const r = Math.exp((-Math.PI * 90) / hz);
      const y = (1 - r) * x + 2 * r * Math.cos((2 * Math.PI * f) / hz) * old[k * 2] - r * r * old[k * 2 + 1];
      old[k * 2 + 1] = old[k * 2];
      x = old[k * 2] = y;
    });
    pcm[i] = x * said * 3;
  }
  return pcm;
}
/** One of the game's recordings, or null. */
function recording(name, hz) {
  const file = `${root}/packages/client/public/voice/ai/${name}.m4a`;
  const got = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-ac', '1', '-ar', `${hz}`, '-f', 'f32le', '-'],
    {
      maxBuffer: 1 << 28,
    },
  );
  if (got.status !== 0 || !got.stdout.length) return null;
  return new Float32Array(new Uint8Array(got.stdout).buffer);
}

const lines = [
  [
    'made-up voice',
    'Sir, step out of the car. I said NOOOOO, *sighs* you can’t do that!',
    voice(3, 16000),
    16000,
  ],
  [
    'made-up voice, 44100',
    'What the fuzzquat, tchotchke knight? Oooooh, phlegm...',
    voice(2.2, 44100),
    44100,
  ],
  ['too short for its scream', 'AAAAAAAAGH, help!', voice(0.5, 48000), 48000],
  ['a hundredth of a second', 'Hey.', voice(0.01, 48000), 48000],
  ['nothing said', '...', voice(0.6, 48000), 48000],
  [
    'no recording',
    'Dispatch, show me ten-eight; the wrench squeaked, bubbled and whooshed. Yeeeeah!',
    null,
    4.2,
  ],
  [
    'no recording, odd words',
    'quizzaciously ghough blorptastic rhythm nixie zzyzx jaywalkin’ mcfluffle igloooo hah oaf boyish cute',
    null,
    7,
  ],
  ['no recording, no words', '', null, 1],
];
for (const [name, text, hz] of [
  [
    'officer/doors-locked-officer-can-you-get-785c7c',
    'Door’s locked. Officer, can you get this open?',
    48000,
  ],
  ['civilian/bro-is-it-leg-day-for-2b9e08', 'Bro, is it leg day for you?', 44100],
  ['narrator/harlow-county-police-department-critical-11aff5', 'Harlow County Police Department, critical incident video.', 24000], // prettier-ignore
]) {
  const pcm = recording(name, hz);
  if (pcm) lines.push([name, text, pcm, hz]);
  else console.log(`${name}: left out, it cannot be read here (ffmpeg?)`);
}

const { lips } = await load(`${root}/packages/unity/bridge/lips.ts`, `${out}/lips.js`);
const told = lines.map(([name, text, pcm, hz], id) => {
  const job = JSON.stringify(pcm ? { id, text } : { id, text, seconds: hz });
  let heard = null;
  if (pcm) {
    heard = lips.room(pcm.length);
    heard.set(pcm);
    writeFileSync(`${out}/${id}.pcm`, new Uint8Array(pcm.buffer));
  }
  const from = performance.now();
  writeFileSync(`${out}/${id}.txt`, lips.track(job, heard, pcm ? hz : 0));
  return { name, job, hz: pcm ? hz : 0, ms: performance.now() - from };
});
writeFileSync(`${out}/lines.json`, JSON.stringify(told));
try {
  execFileSync(
    'dotnet',
    ['run', '-c', 'Release', '--project', here, '--', out, `${root}/packages/client/src/audio`],
    {
      stdio: 'inherit',
    },
  );
} catch {
  process.exitCode = 1;
}
if (!process.env.KEEP) rmSync(out, { recursive: true });
else console.log(out);
