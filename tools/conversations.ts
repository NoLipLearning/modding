/**
 * The conversation recorder: `npm run conversations -- --out <dir>`.
 * Plays ten set calls with a bot that only talks, with no screen, and writes each conversation as a
 * timed script: who spoke, when the game said it, when it would be heard, for how long, what
 * overlapped and what was never heard. A summary counts the overlaps, the lines dropped and the
 * silent gaps over 3 seconds, so the dialogue work has a "before" and an "after".
 *
 * What is heard is worked out by the game's own speech queue (packages/client/src/audio/speechQueue)
 * on the sim's clock, with each recorded clip's real length (ffprobe) and the caption estimate for
 * lines that have no clip.
 *
 *   --out DIR   where to write (default: conversations/)
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { lineKey, type SimEvent, type VoiceId } from '@ci/shared';
import { createWorld, emptyInput, isAsk, quickLines, step, type DriverMode, type World } from '@ci/sim';
import { estimateCaptionSeconds } from '../packages/client/src/audio/captionTime';
import { SpeechQueue, STALE_AFTER, type Job } from '../packages/client/src/audio/speechQueue';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1]! : 'conversations';
const VOICE_DIR = 'packages/client/public/voice';
const clips = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;
const lengths = new Map<string, number>();
/** A recorded clip's length in seconds, or null when the line has no clip. */
function clipSeconds(text: string, voice: VoiceId): number | null {
  const file = clips[`${voice}/${lineKey(text)}`];
  if (!file || !existsSync(`${VOICE_DIR}/${file}`)) return null;
  let s = lengths.get(file);
  if (s === undefined) {
    const probe = [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      `${VOICE_DIR}/${file}`,
    ];
    s = Number(execFileSync('ffprobe', probe, { encoding: 'utf8' }));
    lengths.set(file, s);
  }
  return s;
}

/** How fast the bot talks: seconds between its lines. */
type Pace = { name: string; every: number };
const STEADY: Pace = { name: 'steady (a line every 3.5 s)', every: 3.5 };
const FAST: Pace = { name: 'fast (a line every 1.2 s)', every: 1.2 };
const SLOW: Pace = { name: 'slow (a line every 8 s)', every: 8 };
type Call = { id: string; incident: string; seed: number; mode: DriverMode; temper?: string; pace: Pace };
const CALLS: Call[] = [
  {
    id: '01-stop-calm-steady',
    incident: 'traffic-stop',
    seed: 11,
    mode: 'comply',
    temper: 'calm',
    pace: STEADY,
  },
  {
    id: '02-stop-nervous-steady',
    incident: 'traffic-stop',
    seed: 12,
    mode: 'comply',
    temper: 'nervous',
    pace: STEADY,
  },
  {
    id: '03-stop-drunk-steady',
    incident: 'traffic-stop',
    seed: 13,
    mode: 'comply',
    temper: 'drunk',
    pace: STEADY,
  },
  {
    id: '04-stop-hostile-steady',
    incident: 'traffic-stop',
    seed: 14,
    mode: 'comply',
    temper: 'hostile',
    pace: STEADY,
  },
  { id: '05-stop-calm-fast', incident: 'traffic-stop', seed: 11, mode: 'comply', temper: 'calm', pace: FAST },
  {
    id: '06-stop-hostile-fast',
    incident: 'traffic-stop',
    seed: 14,
    mode: 'comply',
    temper: 'hostile',
    pace: FAST,
  },
  {
    id: '07-stop-nervous-slow',
    incident: 'traffic-stop',
    seed: 12,
    mode: 'comply',
    temper: 'nervous',
    pace: SLOW,
  },
  { id: '08-noise-complaint-steady', incident: 'noise-complaint', seed: 21, mode: 'comply', pace: STEADY },
  { id: '09-drunk-disorderly-steady', incident: 'drunk-disorderly', seed: 22, mode: 'comply', pace: STEADY },
  { id: '10-welfare-check-fast', incident: 'welfare-check', seed: 23, mode: 'comply', pace: FAST },
];
const TALK_SECONDS = 90;

type Line = {
  /** When the game said it (call seconds). */
  t: number;
  who: string;
  voice: VoiceId;
  text: string;
  /** Recorded clip, or the browser voice (length estimated). */
  clip: boolean;
  seconds: number;
  /** When it would start being heard; null when it never is. */
  heardAt: number | null;
  endedAt: number | null;
  cut: boolean;
  dropped: '' | 'waited too long' | 'replaced by a newer line';
};

/** The voice, speaker label and urgency the game gives an event (see play.ts onEvent), or null if it is not spoken. */
function spoken(
  w: World,
  e: SimEvent,
): { who: string; voice: VoiceId; urgent: boolean; text: string } | null {
  if (e.type === 'radio')
    return e.from
      ? { who: e.from, voice: 'civilian', urgent: false, text: e.text }
      : {
          who: 'DISPATCH',
          voice: 'dispatch',
          urgent: /shots? fired|officer down/i.test(e.text),
          text: e.text,
        };
  if (e.type === 'cmd')
    return { who: 'OFFICER', voice: 'officer', urgent: e.text === e.text.toUpperCase(), text: e.text };
  if (e.type === 'ask') return { who: 'OFFICER', voice: 'officer', urgent: false, text: e.text };
  if (e.type !== 'speak') return null;
  const voice: VoiceId =
    e.who === 'driver' ? 'driver' : e.who === 'civilian' ? 'civilian' : e.who === 'medic' ? 'medic' : e.who;
  const who =
    e.who === 'driver' ? (w.incident.roles.driver.label ?? 'SUSPECT').toUpperCase() : e.who.toUpperCase();
  return { who, voice: voice === 'dispatch' ? 'dispatch' : voice, urgent: false, text: e.text };
}

async function play(call: Call): Promise<{ call: Call; lines: Line[]; place: string }> {
  const { catalog } = loadContent();
  const incident = catalog.incidents.find((i) => i.id === call.incident);
  if (!incident) throw new Error(`no incident ${call.incident}`);
  const level = catalog.levels[incident.level]!;
  const w = createWorld(level, incident, {
    seed: call.seed,
    driverMode: call.mode,
    ...(call.temper ? { temper: call.temper as never } : {}),
  });
  w.officer.hp = 1e6;

  // The game's speech queue, on the sim's clock.
  let now = 0;
  const timers: { at: number; fn: () => void }[] = [];
  const queue = new SpeechQueue({ now: () => now, after: (s, fn) => void timers.push({ at: now + s, fn }) });
  const tick = (t: number) => {
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      if (!timers.length || timers[0]!.at > t) break;
      const next = timers.shift()!;
      now = next.at;
      next.fn();
    }
    now = t;
  };
  const lines: Line[] = [];
  let seen = 0;
  const hear = () => {
    for (; seen < w.events.length; seen++) {
      const e = w.events[seen]!;
      const s = spoken(w, e);
      if (!s) continue;
      const real = clipSeconds(s.text, s.voice);
      const line: Line = {
        t: e.t,
        who: s.who,
        voice: s.voice,
        text: s.text,
        clip: real !== null,
        seconds: real ?? estimateCaptionSeconds(s.text),
        heardAt: null,
        endedAt: null,
        cut: false,
        dropped: '',
      };
      lines.push(line);
      const job: Job = {
        channel: s.voice === 'dispatch' ? 'radio' : 'voice',
        // The browser voice has one queue of its own (see speech.ts).
        ...(real === null ? { lane: 'tts' } : {}),
        who: s.voice,
        text: s.text,
        urgent: s.urgent,
        play: () => ((line.heardAt = now), { seconds: line.seconds, ended: null }),
        stop: () => void (line.cut = true),
        done: () => void (line.endedAt = now),
      };
      // A speaker's newer line takes the place of their line still waiting (see SpeechQueue.enqueue).
      if (job.channel === 'voice')
        for (const old of lines)
          if (old !== line && old.voice === line.voice && old.heardAt === null && !old.dropped)
            old.dropped = now - old.t > STALE_AFTER ? 'waited too long' : 'replaced by a newer line';
      void queue.enqueue(job);
    }
  };

  // The driver out of the car and the officer a step away, facing him: ready to talk.
  w.driver.exitAt = 0;
  const run = (seconds: number, input: () => object = () => ({})) => {
    for (let i = 0; i < Math.round(seconds * 30); i++) {
      step(w, { ...emptyInput(w), ...face(), ...input() });
      tick(w.t);
      hear();
    }
  };
  const face = () => {
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: 0 };
  };
  run(4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: w.officer.pos.y, z: w.driver.pos.z + 0.4 };
  const from = w.t;
  let nextAt = w.t + 1;
  while (w.t - from < TALK_SECONDS && !w.mission.ended) {
    if (w.t >= nextAt) {
      nextAt = w.t + call.pace.every;
      const id = quickLines(w)[0];
      if (id) {
        run(1 / 30, () => (isAsk(id) ? { ask: id.slice(4) } : { command: id }));
        continue;
      }
    }
    run(1 / 30);
  }
  // Let whatever is still queued play out, and the queue report what it dropped.
  for (let i = 0; i < 20 * 30; i++) tick(now + 1 / 30);
  await new Promise((r) => setImmediate(r));
  return { call, lines, place: `${incident.title ?? incident.id} · seed ${call.seed}` };
}

type Counts = {
  lines: number;
  noClip: number;
  dropped: number;
  cut: number;
  overlaps: number;
  radioOver: number;
  late: number;
  worstLate: number;
  gaps: number;
  longestGap: number;
};
function count(lines: Line[]): Counts & { notes: Map<Line, string[]> } {
  const notes = new Map<Line, string[]>();
  const note = (l: Line, s: string) => void notes.set(l, [...(notes.get(l) ?? []), s]);
  const heard = lines.filter((l) => l.heardAt !== null).sort((a, b) => a.heardAt! - b.heardAt!);
  const c: Counts = {
    lines: lines.length,
    noClip: lines.filter((l) => !l.clip).length,
    dropped: lines.filter((l) => l.heardAt === null).length,
    cut: lines.filter((l) => l.cut).length,
    overlaps: 0,
    radioOver: 0,
    late: 0,
    worstLate: 0,
    gaps: 0,
    longestGap: 0,
  };
  for (const l of lines) {
    if (l.heardAt === null) note(l, `NEVER HEARD (${l.dropped || 'waited too long'})`);
    else if (l.heardAt - l.t > 1) {
      c.late++;
      c.worstLate = Math.max(c.worstLate, l.heardAt - l.t);
      note(l, `heard ${(l.heardAt - l.t).toFixed(1)} s after the game said it`);
    }
    if (l.cut) note(l, 'cut off');
  }
  heard.forEach((a, i) => {
    for (const b of heard.slice(i + 1)) {
      if (b.heardAt! >= a.endedAt! - 0.05) break;
      const radio = (a.voice === 'dispatch') !== (b.voice === 'dispatch');
      if (radio) c.radioOver++;
      else c.overlaps++;
      note(b, `${radio ? 'radio and talk at once' : 'TALKS OVER'}: "${a.text.slice(0, 40)}"`);
    }
    const next = heard[i + 1];
    const end = Math.max(...heard.slice(0, i + 1).map((x) => x.endedAt!));
    if (next && next.heardAt! - end > 3) {
      c.gaps++;
      c.longestGap = Math.max(c.longestGap, next.heardAt! - end);
      note(next, `after ${(next.heardAt! - end).toFixed(1)} s of silence`);
    }
  });
  return { ...c, notes };
}

mkdirSync(outDir, { recursive: true });
const fmt = (n: number | null) => (n === null ? '   -  ' : n.toFixed(1).padStart(6));
const rows: string[] = [];
const total: Record<string, number> = {};
for (const call of CALLS) {
  const r = await play(call);
  const c = count(r.lines);
  const out = [
    `# ${call.id}`,
    '',
    `${r.place} · the bot talks ${call.pace.name}${call.temper ? ` · person is ${call.temper}` : ''}`,
    '',
    '| said | heard | length | who | line | notes |',
    '|---:|---:|---:|---|---|---|',
    ...r.lines.map(
      (l) =>
        `| ${fmt(l.t)} | ${fmt(l.heardAt)} | ${l.seconds.toFixed(1)}${l.clip ? '' : '~'} | ${l.who} | ${l.text.replace(/\|/g, '/')} | ${(c.notes.get(l) ?? []).join('; ')} |`,
    ),
    '',
    'Times are call seconds. "said" is when the game made the line, "heard" is when its sound would start.',
    'A length marked ~ is an estimate: the line has no recorded clip and would be read by the browser voice.',
    '',
    `Lines ${c.lines} · no clip ${c.noClip} · never heard ${c.dropped} · cut off ${c.cut} · talking over each other ${c.overlaps} · radio over talk ${c.radioOver} · heard over 1 s late ${c.late} (worst ${c.worstLate.toFixed(1)} s) · silences over 3 s ${c.gaps} (longest ${c.longestGap.toFixed(1)} s)`,
    '',
  ];
  writeFileSync(`${outDir}/${call.id}.md`, out.join('\n'));
  const { notes: _n, ...nums } = c;
  for (const [k, v] of Object.entries(nums))
    total[k] =
      k.startsWith('worst') || k.startsWith('longest') ? Math.max(total[k] ?? 0, v) : (total[k] ?? 0) + v;
  rows.push(
    `| ${call.id} | ${c.lines} | ${c.noClip} | ${c.dropped} | ${c.cut} | ${c.overlaps} | ${c.radioOver} | ${c.late} | ${c.worstLate.toFixed(1)} | ${c.gaps} | ${c.longestGap.toFixed(1)} |`,
  );
  console.log(
    `${call.id}: ${c.lines} lines, ${c.dropped} never heard, ${c.overlaps} overlaps, ${c.gaps} long silences`,
  );
}
const t = total;
writeFileSync(
  `${outDir}/summary.md`,
  [
    '# Conversations: the counts',
    '',
    `Ten set calls, ${TALK_SECONDS} seconds of talking each. The bot always says the first line the quick list offers.`,
    '',
    '| call | lines | no clip | never heard | cut off | talking over | radio over talk | over 1 s late | worst late (s) | silences over 3 s | longest (s) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rows,
    `| **all ten** | ${t.lines} | ${t.noClip} | ${t.dropped} | ${t.cut} | ${t.overlaps} | ${t.radioOver} | ${t.late} | ${t.worstLate!.toFixed(1)} | ${t.gaps} | ${t.longestGap!.toFixed(1)} |`,
    '',
  ].join('\n'),
);
writeFileSync(`${outDir}/summary.json`, JSON.stringify(total, null, 2));
