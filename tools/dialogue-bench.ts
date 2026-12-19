/** Headless, deterministic timing lab. Advance the real dialogue scheduler without physics or audio. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { loadLevel, IncidentSchema, lineKey } from '../packages/shared/src/index';
import { createWorld, conversationTopic, lineText, DT, micLineEnabled } from '../packages/sim/src/index';
import { topics } from '../packages/sim/src/dialogue/checkin';
import { talkInput } from '../packages/sim/src/dialogue/talk';
import { updateFloor } from '../packages/sim/src/dialogue/floor';
import { interpret } from '../packages/client/src/mic/intent';
import { contextualAction } from '../packages/client/src/mic/conversation';
import route from '../content/levels/route9.json' with { type: 'json' };
import traffic from '../content/incidents/traffic-stop.json' with { type: 'json' };
import lengths from '../content/dialogue/lineLengths.json' with { type: 'json' };
const n = Number(process.argv[2] ?? 10000),
  folder = process.argv[3] ?? 'dialogue-results';
if (!Number.isSafeInteger(n) || n < 1 || n > 100000) throw Error('Choose 1 to 100000 conversations');
const level = loadLevel(route),
  incident = IncidentSchema.parse(traffic);
const roles = Object.keys(topics).filter((k) => !k.startsWith('case-'));
const timers = lengths.seconds as Record<string, number>;
const runs = ['quick-mic', 'quick-key', 'story-mic', 'story-key'] as const;
const row = ['seed,personality,topic,mode,turn,action,answer,start_s,pause_s,duration_s,selection_ms,timing'];
const metrics = () => ({
  duration: [] as number[],
  firstThree: [] as number[],
  release: [] as number[],
  beat: [] as number[],
  cpu: [] as number[],
  reply: [] as number[],
  duplicates: 0,
  overlaps: 0,
  missing: 0,
  estimates: 0,
});
const results = runs.map(metrics);
const seen = new Set<string>();
const began = performance.now();
for (let i = 0; i < n; i++) {
  const group = i % 4,
    mode = runs[group]!,
    m = results[group]!,
    seed = 1 + Math.floor(i / 4);
  const personality = roles[(seed - 1) % roles.length]!;
  const w = createWorld(level, incident, { seed, personality, driverMode: 'comply' });
  w.t = 10;
  w.tick = 300;
  w.driver.state = 'hands_up';
  w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1.4 };
  const mic = mode.endsWith('mic'),
    story = mode.startsWith('story');
  const topic = conversationTopic(w)!;
  seen.add(topic.label);
  const seq = [
    story ? 'story' : 'open',
    Math.floor((seed - 1) / 18) % 3 ? 'detail' : 'listen',
    (['heard', 'help', 'worry', 'truth', 'need', 'reset'] as const)[Math.floor((seed - 1) / 18) % 6]!,
    'name',
    'going',
  ] as const;
  let prev = w.t;
  const local = new Set<string>();
  for (const [j, turn] of seq.entries()) {
    const id = j < 3 ? 'check:' + turn : turn,
      action = `ask:${id}` as const;
    const words =
      turn === 'name'
        ? "What's your name?"
        : turn === 'going'
          ? 'Where are you heading?'
          : lineText(w, action);
    const offset = w.events.length;
    const t = performance.now();
    let hit = mic ? contextualAction(w, words) : action;
    if (mic && !hit) {
      const v = interpret(words, (a) => a !== 'answer' && micLineEnabled(w, a), 0);
      if (v.kind === 'match') hit = v.action;
    }
    if (hit !== action) {
      m.missing++;
      break;
    }
    if (mic) w.floor.spokenAsk = id;
    talkInput(w, id);
    delete w.floor.spokenAsk;
    const ms = performance.now() - t;
    const until = w.t + 30;
    while (
      (w.floor.now.talk || w.floor.waiting.some((q) => q.lane === 'talk') || w.t < w.floor.freeAt.talk) &&
      w.t < until
    ) {
      w.tick++;
      w.t = w.tick * DT;
      updateFloor(w);
    }
    const pair = w.events.slice(offset).filter((e) => e.type === 'ask' || e.type === 'speak');
    const [a, b] = pair;
    if (
      pair.length !== 2 ||
      a?.type !== 'ask' ||
      b?.type !== 'speak' ||
      !a.dur ||
      !b.dur ||
      (j < 3 && !b.checkin) ||
      !!a.spoken !== mic
    ) {
      m.missing++;
      break;
    }
    const beat = b.t - a.t - a.dur;
    if (beat < -0.00001 || a.t < prev - 0.00001) m.overlaps++;
    if (local.has(b.text)) m.duplicates++;
    local.add(b.text);
    const k = lineKey(b.text),
      timing = timers['driver/' + k] ? 'clip' : 'estimated';
    if (timing === 'estimated') m.estimates++;
    if (mic) m.release.push(b.t - a.t);
    m.cpu.push(ms);
    m.beat.push(beat);
    m.reply.push(b.dur);
    row.push(
      [
        seed,
        personality,
        topic.label,
        mode,
        j + 1,
        id,
        k,
        (b.t - 10).toFixed(3),
        beat.toFixed(3),
        b.dur.toFixed(3),
        ms.toFixed(5),
        timing,
      ].join(','),
    );
    prev = b.t + b.dur;
    if (j === 2) m.firstThree.push(prev - 10);
    if (j === 4) m.duration.push(prev - 10);
  }
}
function stats(v: number[]) {
  v.sort((a, b) => a - b);
  const p = (f: number) => Number((v[Math.max(0, Math.ceil(v.length * f) - 1)] ?? 0).toFixed(5));
  return { n: v.length, p50: p(0.5), p95: p(0.95), max: p(1) };
}
const summary = {
  requested: n,
  topics: seen.size,
  wallSeconds: (performance.now() - began) / 1000,
  scope:
    'Controlled traffic-stop dialogue only. Speech decoding, player speaking/thinking, graphics, networks and audio output excluded. Five exchanges per run. The first three are check-ins with six possible closing prompts, then name and destination. Last NPC word ends the timer. CPU measures transcript matching and scheduling.',
  modes: results.map((m, i) => ({
    mode: runs[i],
    firstThreeSeconds: stats(m.firstThree),
    transcriptToReplySeconds: m.release.length ? stats(m.release) : null,
    seconds: stats(m.duration),
    pauseSeconds: stats(m.beat),
    replySeconds: stats(m.reply),
    selectionMs: stats(m.cpu),
    overlaps: m.overlaps,
    duplicateReplies: m.duplicates,
    missing: m.missing,
    estimatedReplies: m.estimates,
  })),
};
mkdirSync(folder, { recursive: true });
writeFileSync(join(folder, 'turns.csv'), row.join('\n') + '\n');
writeFileSync(join(folder, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
if (results.some((m) => m.overlaps || m.duplicates || m.missing)) process.exitCode = 1;
