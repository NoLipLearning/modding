// What the video remembers and how it saves files: the old code on a browser made of paper, every call written down.
import { pinned, put, tape, CALLS, SEEDS } from '../kit.mjs';
import { row } from '../filmPen.mjs';

pinned('client/src/video/clipFormat.ts', 'client/src/video/heardLines.ts', 'client/src/video/export.ts');
let log = [];
const say = (...a) => log.push(a.join(' '));
const kept = new Map();
let blocked = '';
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem(k) {
      if (blocked.includes('get')) throw Error('blocked');
      return kept.get(k) ?? null;
    },
    setItem(k, v) {
      if (blocked.includes('set')) throw Error('full');
      kept.set(k, String(v));
      say('kept', k, v);
    },
  },
});
const { clipFormat, setClipFormat, formatLabel } =
  await import('../../../../packages/client/src/video/clipFormat.ts');
const { heardFor, planLines, rememberHeard } =
  await import('../../../../packages/client/src/video/heardLines.ts');
const { canExport, createExporter, downloadBlob } =
  await import('../../../../packages/client/src/video/export.ts');
const done = () => log.splice(0);

// ---- The shape: one long story, because the pick lives as long as the page ----
{
  const steps = [];
  const out = [];
  const nice = row(99);
  for (let i = 0; i < 300; i++) {
    const s = { blocked: ['', '', '', 'get', 'set', 'get set'][Math.floor(nice() * 6)] };
    const k = nice();
    if (k < 0.35) s.set = nice() < 0.5 ? 'vertical' : 'landscape';
    else if (k < 0.5) s.found = ['vertical', 'landscape', 'square', ''][Math.floor(nice() * 4)];
    steps.push(s);
    blocked = s.blocked;
    if (s.set) setClipFormat(s.set);
    if (s.found !== undefined) kept.set('ci.clipFormat', s.found);
    out.push({ now: clipFormat(), label: formatLabel(clipFormat()), log: done() });
  }
  put('shape', { kind: 'shape', steps }, out);
}

// ---- The lines that were heard ----
const plans = CALLS.concat('cartel-shootout', 'bar-fight').flatMap((c) => SEEDS.map((n) => {
  const { freezes, voiceovers, summary, press, outro } = tape(c, n).plan;
  return { freezes, voiceovers, summary, press, outro };
})); // prettier-ignore
delete plans[1].press;
plans[2].voiceovers = Array.from({ length: 75 }, (_, i) => ({ t: i, text: `Line "${i}" — é \u2028 \\` }));
put('plans', { kind: 'plans', plans }, plans.map(planLines));
const starts = [
  null,
  '',
  '{',
  'not json',
  '[]',
  '7',
  '"text"',
  'null',
  '{"bank-heist":["a","b"],"10":["z"],"2":[]}',
  '{"a":null,"bank-heist":7}',
];
starts.forEach((start, n) => {
  kept.clear();
  if (start !== null) kept.set('ci.heardLines', start);
  const nice = row(n + 5);
  const steps = [];
  const out = [];
  for (let i = 0; i < 70; i++) {
    const s = { id: nice() < 0.4 ? 'bank-heist' : nice() < 0.2 ? String(Math.floor(nice() * 50)) : `call-${Math.floor(nice() * 45)}`, plan: Math.floor(nice() * plans.length), blocked: nice() < 0.1 ? (nice() < 0.5 ? 'get' : 'set') : '' }; // prettier-ignore
    if (start?.includes('null') && i === 0) s.id = 'a';
    // No call has a number for a name; in a list that would mean a place.
    if (start === '[]' && /^\d/.test(s.id)) s.id = 'alley-prowler';
    steps.push(s);
    blocked = s.blocked;
    rememberHeard(s.id, plans[s.plan]);
    let heard;
    try {
      heard = heardFor(s.id);
    } catch {
      heard = ['it throws'];
    }
    // A number where the lines should be: nothing to read, on both sides.
    out.push({ heard: Array.isArray(heard) ? heard : [], log: done() });
  }
  put(`heard ${n}`, { kind: 'heard', start, plans, steps }, out);
});
blocked = '';

// ---- The recorder ----
class Piece {
  constructor(parts, { type }) {
    this.size = parts.reduce((s, p) => s + p.size, 0);
    this.text = `${type} [${parts.map((p) => p.size)}]`;
  }
}
globalThis.Blob = Piece;
globalThis.URL.createObjectURL = (b) => b.text;
globalThis.URL.revokeObjectURL = () => {};
// Taking the link off the page again after four seconds is a browser's business.
globalThis.setTimeout = () => 0;
globalThis.document = { body: { append() {} }, createElement: () => ({ remove() {}, click() { say('save', this.download, this.href); } }) }; // prettier-ignore
let how = {};
const frames = { self: 1, get top() { if (how.embedded === 'unknown') throw Error('not yours'); return how.embedded ? 2 : 1; } }; // prettier-ignore
globalThis.window = frames;
let made = [];
class MediaStream {
  constructor(tracks) {
    this.tracks = tracks;
  }
}
globalThis.MediaStream = MediaStream;
class Recorder {
  static isTypeSupported = (t) => how.types.includes(t);
  constructor(stream, { mimeType }) {
    say('make', mimeType, stream.tracks.join('+'));
    if (how.broken === 'make') throw Error('no');
    this.n = made.push(this) - 1;
  }
  start() {
    say('start', this.n);
    if (how.broken === 'start') throw Error('no');
  }
  stop() {
    say('stop', this.n);
    if (how.broken === 'stop') throw Error('no');
  }
}
const all = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
for (let n = 0; n < 40; n++) {
  const nice = row(n * 31 + 7);
  const pick = (a) => a[Math.floor(nice() * a.length)];
  made = [];
  const canvas = { captureStream: (fps) => ({ getTracks: () => [`picture${fps}`] }) };
  const sound = pick([null, 'none', 'heard']);
  const exporter = createExporter(
    canvas,
    sound === null ? undefined : () => (sound === 'none' ? null : { getAudioTracks: () => ['sound'] }),
  );
  const steps = [];
  const out = [];
  for (let i = 0; i < 60; i++) {
    const s = {
      do: pick(['start', 'start', 'stop', 'data', 'data', 'data', 'stopped', 'download']), who: Math.floor(nice() * 4), size: Math.floor(nice() * 4) * 100,
      how: { can: nice() < 0.9, embedded: pick([false, false, false, false, false, false, true, 'unknown']), broken: pick(['', '', '', '', '', 'make', 'start', 'stop']), types: all.slice(pick([0, 0, 1, 2, 3])) },
    }; // prettier-ignore
    steps.push(s);
    how = s.how;
    if (how.can) globalThis.MediaRecorder = Recorder;
    else delete globalThis.MediaRecorder;
    let saved = null;
    // The newest films first: those are the ones that still send something.
    const film = made.at(-1 - s.who);
    if (s.do === 'start') exporter.start();
    if (s.do === 'stop') exporter.stop();
    if (s.do === 'data') film?.ondataavailable?.({ data: { size: s.size } });
    if (s.do === 'stopped') film?.onstop?.();
    if (s.do === 'download')
      saved = downloadBlob(new Piece([{ size: s.size }], { type: 'image/png' }), `still-${i}.png`);
    out.push({ can: canExport(canvas), active: exporter.active, saved, log: done() });
  }
  put(`recorder ${n}`, { kind: 'recorder', sound, steps }, out);
}
