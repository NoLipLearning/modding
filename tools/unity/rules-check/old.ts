// The old game's half of the comparison (compare.mjs runs it): plays a call and writes down what happened.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { buildCatalog, type Level } from '@ci/shared';
import {
  addOfficer, createShift, hordeIncident, createWorld, isFinished, shiftWorld, stateHash, stepAll, stepShift, computeReview, toRecording,
  chaosBot, type World,
} from '@ci/sim';
import { buildPlan } from '@ci/director';
import { createVoiceWarmer } from '../../../packages/client/src/audio/predict';
import { asked } from './asked';

const root = process.env.CONTENT!;
const folder = (name: string): unknown[] =>
  readdirSync(`${root}/${name}`).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(readFileSync(`${root}/${name}/${f}`, 'utf8')) as unknown);

/** Every value on a line of its own, by its path, so two dumps can be laid side by side. */
export function dump(x: unknown, skip: string[] = []): string {
  const out: string[] = [];
  const on = new Set<unknown>();
  const go = (v: unknown, at: string): void => {
    if (v === undefined || typeof v === 'function') return;
    if (v === null || typeof v !== 'object') return void out.push(`${at} = ${v === null ? 'null' : typeof v === 'string' ? JSON.stringify(v) : String(v)}`);
    if (on.has(v)) return void out.push(`${at} = ^`);
    on.add(v);
    if (Array.isArray(v) || ArrayBuffer.isView(v)) {
      const l = v as unknown[];
      out.push(`${at}.# = ${l.length}`);
      for (let i = 0; i < l.length; i++) go(l[i] ?? null, `${at}.${i}`);
    } else if (v instanceof Map) {
      out.push(`${at}.# = ${v.size}`);
      let i = 0;
      for (const [k, y] of v) { go(k, `${at}.${i}.k`); go(y ?? null, `${at}.${i++}.v`); }
    } else if (v instanceof Set) {
      out.push(`${at}.# = ${v.size}`);
      let i = 0;
      for (const k of v) go(k, `${at}.${i++}`);
    } else {
      const o = v as Record<string, unknown>;
      for (const k of Object.keys(o).sort()) {
        // "Let go of it", in a file: C# has one kind of nothing, so there it is an empty text. (Where a medic turns to, also `face`, is a number or nothing.)
        const y = o[k] === null && k === 'gaze' ? { x: NaN, z: NaN } : o[k] === null && (k === 'hold' || (k === 'face' && !('yaw' in o))) ? '' : o[k];
        if (!(at === '' && skip.includes(k)) && y !== null) go(y, at ? `${at}.${k}` : k);
      }
    }
    on.delete(v);
  };
  go(x, '');
  return out.join('\n') + '\n';
}

function fnv(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}

const { levels, incidents } = buildCatalog(folder('levels'), folder('incidents'));
const SKIP = ['level', 'incident', 'opts'];

type Job = { kind: 'catalog' | 'call' | 'horde' | 'shift' | 'list'; id?: string; seed?: number; ticks?: number; dump?: number; deep?: number; fast?: boolean; lines?: boolean; officers?: number; time?: string; out: string };
const jobs = JSON.parse(readFileSync(process.argv[2]!, 'utf8')) as Job[];
for (const j of jobs) {
  const t0 = performance.now();
  if (j.kind === 'list') { writeFileSync(j.out, JSON.stringify({ calls: incidents.map((i) => i.id), levels: Object.keys(levels) })); continue; }
  if (j.kind === 'catalog') {
    mkdirSync(j.out, { recursive: true });
    for (const [k, l] of Object.entries(levels)) writeFileSync(`${j.out}/level.${k}`, dump(l));
    for (const i of incidents) writeFileSync(`${j.out}/call.${i.id}`, dump(i));
    continue;
  }
  const lines: string[] = [];
  try {
    const seed = j.seed!;
    const bots = Array.from({ length: j.officers ?? 1 }, (_, i) => chaosBot(seed + i * 7919));
    const time = j.time ? { time: j.time as 'day' } : {};
    let world: () => World;
    let next: () => void;
    let done: () => boolean;
    if (j.kind !== 'shift') {
      const own = incidents.find((i) => i.id === j.id)!;
      const inc = j.kind === 'horde' ? hordeIncident(own) : own;
      const w = createWorld(levels[inc.level]!, inc, { seed, ...time, ...(j.kind === 'horde' ? { driverMode: 'comply', horde: true } : { driverMode: 'random', twists: 'random' }) });
      for (let i = 1; i < bots.length; i++) addOfficer(w);
      world = () => w;
      next = () => stepAll(w, bots.map((b, i) => b(w, i)));
      done = () => isFinished(w);
    } else {
      const sh = createShift(levels[j.id!] as Level, { seed, ...time, incidents: incidents.filter((i) => !i.tutorial && !i.case), names: bots.map((_, i) => `Officer ${i}`), length: 600, driverMode: 'random', twists: 'random' });
      world = () => shiftWorld(sh);
      next = () => stepShift(sh, bots.map((b, i) => b(shiftWorld(sh), i)));
      done = () => sh.ended;
    }
    const nextLines = createVoiceWarmer();
    // The lines whose recordings are read in ahead (audio/predict.ts).
    const ahead = (w: World): string => {
      if (!j.lines) return '';
      asked.length = 0;
      nextLines(w);
      return ` ${asked.length} ${fnv(asked.map((l) => `${l}\n`).join(''))}`;
    };
    const put = (n: number) => {
      const w = world();
      if (j.dump === n) writeFileSync(`${j.out}.dump`, dump(w, SKIP));
      // Now and then (and from `deep` on at every tick) everything there is, not only what the state hash sees.
      const all = n % 30 === 0 || n >= (j.deep ?? Infinity) ? fnv(dump(w, [...SKIP, 'frames'])) : '-';
      lines.push(`${n} ${stateHash(w)} ${w.rng.state()} ${w.events.length} ${all}${ahead(w)}`);
    };
    if (j.fast) {
      // Only the rules: no hashes, nothing written down. The first play warms up, the last one counts.
      const each: number[] = [];
      while (each.length < j.ticks! && !done()) { const a = performance.now(); next(); each.push(performance.now() - a); }
      const all = each.reduce((a, b) => a + b, 0);
      const sorted = [...each].sort((a, b) => a - b);
      writeFileSync(j.out, JSON.stringify({ ticks: each.length, mean: all / each.length, p99: sorted[Math.floor(each.length * 0.99)], most: sorted.at(-1), kb: 0 }));
      continue;
    }
    put(0);
    for (let n = 1; n <= j.ticks! && !done(); n++) { next(); put(n); }
    const w = world();
    const rec = toRecording(w);
    writeFileSync(`${j.out}.end`, dump({ world: { ...w, level: 0, incident: 0, opts: 0 }, review: computeReview(rec), ...(j.kind === 'call' && w.mission.ended ? { plan: buildPlan(rec, computeReview(rec), 'Intro.') } : {}) }));
  } catch (e) {
    lines.push(`crash ${(e as Error).stack}`);
  }
  writeFileSync(j.out, lines.join('\n') + '\n');
  writeFileSync(`${j.out}.ms`, String(performance.now() - t0));
}
