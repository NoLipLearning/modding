// Voice-session helper. Needs ffmpeg (Mac: `brew install ffmpeg`).
//   node tools/sound-session.mjs script [--out dir] [--priority 1]   writes the read-aloud script (.md and .html)
//   node tools/sound-session.mjs list   [--part A] [--priority 1]      prints the cue list
//   node tools/sound-session.mjs split recording.wav --part A [--priority 1] [--dry] [--replace]
// The recording has, for every take: you say "Cue 12, take 2", wait about 1 second, perform the sound, then
// stay silent for 2+ seconds. The splitter finds the sound blocks by silence, takes the first burst of each block
// as the spoken cue (thrown away) and the rest as the take, then names them <name>_<take>.m4a in public/sfx.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PARTS, plan } from './sound-session/cues.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const cmd = argv.shift();
const flag = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i < 0 ? d : argv[i + 1]?.startsWith('--') || argv[i + 1] === undefined ? true : argv[i + 1];
};
const files = argv.filter((a, i) => !a.startsWith('--') && !(argv[i - 1] ?? '').startsWith('--'));
const partsArg = flag('part', null);
const parts = typeof partsArg === 'string' ? partsArg.toUpperCase().split(',') : null;
const prioArg = flag('priority', null);
const maxPriority = prioArg ? Number(prioArg) : undefined;
const maxTakes = Number(flag('takes', 0)) || undefined;
const single = !!flag('single', false);
const sel = plan({ parts, maxPriority, maxTakes });
const PRI = { 1: 'MUST', 2: 'nice', 3: 'bonus' };
const word = (n) => String(n);

// ---------- script ----------
function scriptMd() {
  const out = ['# Paid Leave PD: the big noise session', '', 'Read each **bold line** out loud, wait one second, make the sound, then say nothing for 2 seconds. The recording is cut automatically from those spoken cues.', ''];
  for (const p of PARTS) {
    const cues = sel.cues.filter((c) => c.part === p.id);
    if (!cues.length) continue;
    const mins = Math.ceil(cues.reduce((s, c) => s + c.takes * 8, 0) / 60);
    out.push(`---`, '', `# PART ${p.id}: ${p.title}`, '', `_${p.blurb} About ${mins} minutes. ${single ? 'Keep recording, no new file.' : 'Start a NEW recording for each part.'}_`, '');
    out.push(`> **Start of part ${p.id}.** ${single && p.id !== sel.cues[0].part ? 'Keep going.' : `Say "Part ${p.id}, go", then 3 seconds of silence (the room tone).`}`, '');
    for (const c of cues) {
      out.push(`## Cue ${c.cue}: ${c.name}   [${PRI[c.priority]}]`, '', `- **Used for:** ${c.use}`, `- **Voice:** ${c.voice}`, `- **Do this:** ${c.how}`, `- **Takes:** ${c.takes}. Make every take different (pitch, length, how silly).`, '');
      for (let t = 1; t <= c.takes; t++) out.push(`### **“Cue ${word(c.cue)}, take ${t}.”**  ... 1 second ... **[SOUND]** ... silence 2 seconds`, '');
    }
  }
  out.push('---', '', '**That is it. Say "End of part", wait 3 seconds, stop the recording. Drink water.**');
  return out.join('\n');
}
function scriptHtml() {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let h = `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Noise session script</title><style>
body{background:#111;color:#eee;font:20px/1.45 system-ui,sans-serif;max-width:760px;margin:0 auto;padding:16px}
h1,h2{color:#ffcc33}h2{margin-top:2em;border-top:3px solid #444;padding-top:.6em}
.cue{background:#1c1c1c;border-left:6px solid #ffcc33;padding:10px 14px;margin:18px 0;border-radius:6px}
.cue.p2{border-color:#4aa3ff}.cue.p3{border-color:#888}.meta{color:#aaa;font-size:16px}
.say{font-size:28px;font-weight:700;margin:10px 0;display:flex;gap:12px;align-items:center}
.say input{width:28px;height:28px}.small{font-size:15px;color:#999}
input:checked+span{opacity:.35;text-decoration:line-through}</style>
<h1>Paid Leave PD: the big noise session</h1><p>Say the <b>yellow line</b> out loud, wait 1 second, make the sound, stay silent 2 seconds. Tap the box when done. <b>${single ? 'One single recording for everything.' : 'Start a new recording for each part.'}</b></p>`;
  for (const p of PARTS) {
    const cues = sel.cues.filter((c) => c.part === p.id);
    if (!cues.length) continue;
    h += `<h2>PART ${p.id}: ${esc(p.title)}</h2><p class=meta>${esc(p.blurb)}</p><p>${single ? (p.id === sel.cues[0].part ? 'Start recording. Say <b>“Go”</b>, then stay silent for 3 seconds.' : 'Keep recording.') : `Start recording. Say <b>“Part ${p.id}, go”</b>, then stay silent for 3 seconds.`}</p>`;
    for (const c of cues) {
      h += `<div class="cue p${c.priority}"><div><b>Cue ${c.cue}: ${esc(c.name)}</b> <span class=meta>[${PRI[c.priority]}] voice: ${esc(c.voice)}</span></div><div class=meta>For: ${esc(c.use)}</div><div>${esc(c.how)}</div>`;
      for (let t = 1; t <= c.takes; t++) h += `<label class=say><input type=checkbox><span>“Cue ${c.cue}, take ${t}.”</span></label>`;
      h += `<div class=small>Make every take different. Then 2 seconds of silence.</div></div>`;
    }
    h += `<p>Say <b>“End of part”</b>, wait 3 seconds, stop the recording.</p>`;
  }
  return h;
}
if (cmd === 'script') {
  const dir = typeof flag('out') === 'string' ? flag('out') : join(root, 'sound-session');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'recording-script.md'), scriptMd());
  writeFileSync(join(dir, 'recording-script.html'), scriptHtml());
  console.log(`${sel.cues.length} cues, ${sel.takes.length} takes -> ${dir}`);
  process.exit(0);
}
if (cmd === 'list' && flag('json', false)) {
  console.log(JSON.stringify(sel.takes.map((t) => ({ cue: t.cue, name: t.name, take: t.take }))));
  process.exit(0);
}
if (cmd === 'list') {
  for (const c of sel.cues) console.log(`${String(c.cue).padStart(3)} ${c.part} P${c.priority} x${c.takes}  ${c.name}`);
  console.log(`${sel.cues.length} cues, ${sel.takes.length} takes`);
  process.exit(0);
}
if (cmd !== 'split' || !files.length) {
  console.log('usage: script | list | split <recording> --part A [--priority 1] [--dry] [--replace] [--skip 17,18] [--block-gap 1.6] [--cue-gap 0.6]');
  process.exit(1);
}

// ---------- split ----------
const input = files[0];
const blockGap = Number(flag('block-gap', 1.6));
const cueGap = Number(flag('cue-gap', 0.6));
const SR = 16000;
const WIN = 0.02;
const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', input, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
const n = Math.floor(raw.length / 2 / (SR * WIN));
const db = new Float64Array(n);
for (let w = 0; w < n; w++) {
  let s = 0;
  const o = w * SR * WIN;
  for (let i = 0; i < SR * WIN; i++) {
    const v = raw.readInt16LE((o + i) * 2) / 32768;
    s += v * v;
  }
  db[w] = 10 * Math.log10(s / (SR * WIN) + 1e-12);
}
const sorted = [...db].sort((a, b) => a - b);
const floor = sorted[Math.floor(n * 0.1)];
const thr = Math.max(floor + 12, -55);
// Active runs, bridging tiny dips (150 ms) so one word or scream is not chopped up.
const runs = [];
let cur = null;
for (let w = 0; w < n; w++) {
  if (db[w] > thr) {
    if (cur && w - cur[1] <= 8) cur[1] = w;
    else runs.push((cur = [w, w]));
  }
}
const segs = runs.filter((r) => r[1] - r[0] >= 3).map(([a, b]) => ({ s: a * WIN, e: (b + 1) * WIN }));
// Group into blocks at long silences.
const blocks = [];
for (const sg of segs) {
  const last = blocks.at(-1);
  if (last && sg.s - last.at(-1).e < blockGap) last.push(sg);
  else blocks.push([sg]);
}
const total = n * WIN;
// The first block is "Part A, go" and the last is "End of part" when present.
const isMarker = (b) => b.length && b.at(-1).e - b[0].s < 2.5;
const dropped = [];
while (blocks.length > sel.takes.length && blocks.length && isMarker(blocks[0])) dropped.push(blocks.shift());
while (blocks.length > sel.takes.length && blocks.length && isMarker(blocks.at(-1))) dropped.push(blocks.pop());
const skip = new Set(String(flag('skip', '')).split(',').filter(Boolean).map(Number));
const kept = blocks.filter((_, i) => !skip.has(i + 1));
blocks.length = 0;
blocks.push(...kept);
const takes = blocks.map((b) => {
  let k = 1;
  while (k < b.length && b[k].s - b[k - 1].e < cueGap) k++;
  const cue = { s: b[0].s, e: b[k - 1].e };
  return k >= b.length ? { cue, take: null, d: 0 } : { cue, take: { s: b[k].s, e: b.at(-1).e }, d: b.at(-1).e - b[k].s };
});
console.log(`threshold ${thr.toFixed(1)} dB (noise floor ${floor.toFixed(1)} dB), ${blocks.length} sound blocks found, ${sel.takes.length} expected`);
const outDir = join(root, 'sound-session-out');
const rawDir = join(outDir, 'raw');
const sfxDir = join(root, 'packages/client/public/sfx');
const ok = blocks.length === sel.takes.length && takes.every((t) => t.take);
const mismatch = () => {
  console.log('\nThe count does not match, so nothing was filed. Block list (number, start time, take length):');
  takes.forEach((t, i) => console.log(`  ${String(i + 1).padStart(3)}  at ${t.cue.s.toFixed(1)}s  ${t.take ? t.d.toFixed(1) + 's' : 'NO SOUND AFTER CUE'}  expected ${sel.takes[i] ? `cue ${sel.takes[i].cue} take ${sel.takes[i].take} ${sel.takes[i].name}` : '(none)'}`));
  console.log('\nTip: a missing or doubled take shifts everything after it. Find the first line whose time looks wrong, or re-record that part. Try --block-gap 1.2 (blocks glued together) or --block-gap 2.2 (a take got cut in two).');
};
if (!ok) {
  mismatch();
  process.exit(2);
}
if (flag('dry', false)) {
  console.log('dry run: counts match, nothing written.');
  process.exit(0);
}
mkdirSync(rawDir, { recursive: true });
mkdirSync(sfxDir, { recursive: true });
const report = [];
sel.takes.forEach((tk, i) => {
  const t = takes[i].take;
  const a = Math.max(0, t.s - 0.06);
  const b = Math.min(total, t.e + 0.3);
  const tag = `${String(tk.cue).padStart(3, '0')}_${tk.name}_${tk.take}`;
  const wav = join(rawDir, `${tag}.wav`);
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', input, '-ss', String(a), '-to', String(b), '-ac', '1', '-ar', '44100', wav]);
  const vd = spawnSync('ffmpeg', ['-i', wav, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(vd)?.[1] ?? -3);
  const gain = -3 - peak;
  const dest = join(sfxDir, `${tk.name}_${tk.take}.m4a`);
  if (existsSync(dest) && !flag('replace', false)) return report.push(`skipped (exists, use --replace): ${dest}`);
  spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', wav, '-af', `highpass=f=80,volume=${gain.toFixed(2)}dB,afade=t=in:d=0.01,afade=t=out:st=${Math.max(0, b - a - 0.15).toFixed(2)}:d=0.15`, '-c:a', 'aac', '-b:a', '96k', dest]);
  const kb = Math.round(statSync(dest).size / 1024);
  report.push(`${tk.name}_${tk.take}.m4a  ${(b - a).toFixed(1)}s  ${kb} KB${peak > -0.5 ? '  CLIPPED, re-record' : ''}${kb > 300 ? '  too big' : ''}`);
});
console.log(report.join('\n'));
spawnSync('node', [join(root, 'tools/sounds.mjs')], { stdio: 'inherit', cwd: root });
console.log(`\nFiled ${sel.takes.length} takes. Untouched originals are in ${rawDir}`);
