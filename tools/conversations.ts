/**
 * The conversation recorder: `npm run conversations -- --out <dir>`.
 * Plays ten set calls with a bot that only talks, with no screen, and writes each conversation as a
 * timed script: who spoke, when the game said it, when it would be heard, for how long, what
 * overlapped and what was never heard. A summary counts the overlaps, the lines dropped and the
 * silent gaps over 3 seconds, so the dialogue work has a "before" and an "after".
 *
 * The sim decides when each line starts and how long it lasts (who has the floor), so the script is
 * read straight off its events: a line that waited its turn shows when it was asked for and when it
 * was heard, and a line someone cut in on shows where it stopped.
 *
 *   --out DIR   where to write (default: conversations/)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { lineKey, type SimEvent, type VoiceId } from '@ci/shared';
import { createWorld, emptyInput, isAsk, quickLines, step, type DriverMode, type World } from '@ci/sim';
import { estimateCaptionSeconds } from '../packages/client/src/audio/captionTime';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const outDir = args.includes('--out') ? args[args.indexOf('--out') + 1]! : 'conversations';
const VOICE_DIR = 'packages/client/public/voice';
const clips = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;
/** Whether a line has a recorded clip (without one the browser voice reads it, at an estimated length). */
function hasClip(text: string, voice: VoiceId): boolean {
  const file = clips[`${voice}/${lineKey(text)}`];
  return !!file && existsSync(`${VOICE_DIR}/${file}`);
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
  /** A line the player pressed a key for (an order or a question), not one the game added. */
  pressed: boolean;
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

type Played = {
  call: Call;
  lines: Line[];
  waiting: number;
  letGo: number;
  place: string;
  reacts: { t: number; who: string; text: string }[];
  /** Interruptions: the officer asking over an answer, and the person cutting into his line. */
  cutIns: { officer: number; person: number };
  /** What the person did about the officer saying nothing (step 5). */
  silences: { moves: number; overshares: number; prompts: number };
  pauses: number[];
};
function play(call: Call): Played {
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

  // The sim says when each line starts and how long it lasts (the floor, packages/sim/src/dialogue/
  // floor.ts); the sound side plays exactly that. So the script is read straight off the events.
  const lines: Line[] = [];
  const now: { talk: Line | null; radio: Line | null } = { talk: null, radio: null };
  let seen = 0;
  const hear = () => {
    for (; seen < w.events.length; seen++) {
      const e = w.events[seen]!;
      if (e.type === 'cutOff') {
        const l = now[e.radio ? 'radio' : 'talk'];
        if (l && l.endedAt! > e.t) {
          l.endedAt = e.t;
          l.cut = true;
        }
        continue;
      }
      const s = spoken(w, e);
      if (!s || (e.type !== 'radio' && e.type !== 'cmd' && e.type !== 'ask' && e.type !== 'speak')) continue;
      const dur = e.dur ?? estimateCaptionSeconds(s.text);
      const line: Line = {
        t: e.t - (e.wait ?? 0),
        who: s.who,
        voice: s.voice,
        text: s.text,
        clip: hasClip(s.text, s.voice),
        seconds: dur,
        heardAt: e.t,
        endedAt: e.t + dur,
        cut: false,
        pressed: e.type === 'cmd' || e.type === 'ask',
        dropped: '',
      };
      lines.push(line);
      now[s.voice === 'dispatch' || e.type === 'radio' ? 'radio' : 'talk'] = line;
    }
  };

  // The driver out of the car and the officer a step away, facing him: ready to talk.
  w.driver.exitAt = 0;
  const run = (seconds: number, input: () => object = () => ({})) => {
    for (let i = 0; i < Math.round(seconds * 30); i++) {
      step(w, { ...emptyInput(w), ...face(), ...input() });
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
  // Let whatever is still waiting its turn be said, and stop there.
  for (let i = 0; i < 600 && (w.floor.waiting.length || w.t < w.floor.freeAt.talk); i++) run(1 / 30);
  const waiting = w.floor.waiting.length;
  const letGo = w.floor.dropped;
  const reacts = w.events.flatMap((e) => (e.type === 'react' ? [{ t: e.t, who: e.who, text: e.text }] : []));
  const pauses: number[] = [];
  w.events.forEach((q, i) => {
    if (q.type !== 'ask' || q.dur === undefined) return;
    const a = w.events.slice(i + 1).find((e) => e.type === 'speak' || e.type === 'ask' || e.type === 'cmd');
    if (a?.type === 'speak' && a.who === 'driver') pauses.push(a.t - (q.t + q.dur));
  });
  return {
    call,
    lines,
    waiting,
    letGo,
    reacts,
    silences: {
      moves: w.events.filter((e) => e.type === 'silence' && e.kind === 'move').length,
      overshares: w.events.filter((e) => e.type === 'silence' && e.overshare).length,
      prompts: w.events.filter((e) => e.type === 'silence' && e.kind === 'prompt').length,
    },
    cutIns: {
      officer: w.events.filter((e) => e.type === 'interrupt' && e.by === 'officer').length,
      person: w.events.filter((e) => e.type === 'interrupt' && e.by === 'driver').length,
    },
    pauses,
    place: `${incident.title ?? incident.id} · seed ${call.seed}`,
  };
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
    else if (l.heardAt - l.t > 0.3) {
      // An answer waits for its question to finish: that is a turn, not a delay. What a player
      // feels is how long their own key press takes to be heard.
      if (l.pressed && l.heardAt - l.t > 3) {
        c.late++;
        c.worstLate = Math.max(c.worstLate, l.heardAt - l.t);
      }
      note(l, `waited ${(l.heardAt - l.t).toFixed(1)} s for its turn`);
    }
    if (l.cut) note(l, 'cut off (someone cut in)');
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
const rhythm: string[] = [];
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
const total: Record<string, number> = {};
for (const call of CALLS) {
  const r = play(call);
  const c = count(r.lines);
  // Lines the sim let go because their moment had passed, and any still waiting at the end.
  c.dropped += r.letGo + r.waiting;
  const out = [
    `# ${call.id}`,
    '',
    `${r.place} · the bot talks ${call.pace.name}${call.temper ? ` · person is ${call.temper}` : ''}`,
    '',
    '| wanted | heard | length | who | line | notes |',
    '|---:|---:|---:|---|---|---|',
    ...r.lines.map(
      (l) =>
        `| ${fmt(l.t)} | ${fmt(l.heardAt)} | ${l.seconds.toFixed(1)}${l.clip ? '' : '~'} | ${l.who} | ${l.text.replace(/\|/g, '/')} | ${(c.notes.get(l) ?? []).join('; ')} |`,
    ),
    '',
    'Times are call seconds. "wanted" is when the game or the player asked for the line, "heard" is when it starts.',
    `Never heard counts lines the game let go because their moment had passed (${r.letGo}) and lines still waiting at the end (${r.waiting}); they are not in the table.`,
    'A length marked ~ is an estimate: the line has no recorded clip and would be read by the browser voice.',
    '',
    ...(r.reacts.length
      ? [
          `Short reactions (said under someone else's line, or into silence; they hold nothing up): ${r.reacts.map((x) => `${x.t.toFixed(1)} ${x.who === 'officer' ? 'OFFICER' : 'SUSPECT'} "${x.text}"`).join(' · ')}`,
          '',
        ]
      : []),
    ...(r.pauses.length
      ? [
          `Pause before an answer: ${Math.min(...r.pauses).toFixed(2)} to ${Math.max(...r.pauses).toFixed(2)} s (average ${avg(r.pauses).toFixed(2)} s over ${r.pauses.length} answers)`,
          '',
        ]
      : []),
    `Lines ${c.lines} · no clip ${c.noClip} · let go or still waiting ${c.dropped} · cut in on ${c.cut} · talking over each other ${c.overlaps} · radio over talk ${c.radioOver} · key presses heard over 3 s later ${c.late} (worst ${c.worstLate.toFixed(1)} s) · silences over 3 s ${c.gaps} (longest ${c.longestGap.toFixed(1)} s)`,
    '',
  ];
  writeFileSync(`${outDir}/${call.id}.md`, out.join('\n'));
  // The heard lines with their times, for tools/conversation-video.ts.
  if (args.includes('--json'))
    writeFileSync(
      `${outDir}/${call.id}.json`,
      JSON.stringify(
        r.lines
          .filter((l) => l.heardAt !== null)
          .map(({ who, voice, text, heardAt, endedAt }) => ({ who, voice, text, heardAt, endedAt })),
      ),
    );
  const { notes: _n, ...nums } = c;
  for (const [k, v] of Object.entries(nums))
    total[k] =
      k.startsWith('worst') || k.startsWith('longest') ? Math.max(total[k] ?? 0, v) : (total[k] ?? 0) + v;
  rows.push(
    `| ${call.id} | ${c.lines} | ${c.noClip} | ${c.dropped} | ${c.cut} | ${c.overlaps} | ${c.radioOver} | ${c.late} | ${c.worstLate.toFixed(1)} | ${c.gaps} | ${c.longestGap.toFixed(1)} |`,
  );
  rhythm.push(
    `| ${call.id} | ${call.temper ?? ''} | ${r.pauses.length ? `${Math.min(...r.pauses).toFixed(2)} to ${Math.max(...r.pauses).toFixed(2)}` : '-'} | ${r.pauses.length ? avg(r.pauses).toFixed(2) : '-'} | ${r.reacts.filter((x) => x.who === 'driver').length} | ${r.reacts.filter((x) => x.who === 'officer').length} | ${r.cutIns.officer} | ${r.cutIns.person} | ${r.silences.moves} (${r.silences.overshares}) | ${r.silences.prompts} |`,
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
    '"Let go" are passing remarks that found no gap within a few seconds, and lines that were waiting when an order was shouted. "Cut in on" are lines stopped mid-word by an order or by the player pressing again. Both are the rules working, not accidents. "Talking over" is two people at the scene speaking at once, which should never happen.',
    '',
    '| call | lines heard | no clip | let go or still waiting | cut in on | talking over | radio over talk | key press heard over 3 s later | worst (s) | silences over 3 s | longest (s) |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rows,
    `| **all ten** | ${t.lines} | ${t.noClip} | ${t.dropped} | ${t.cut} | ${t.overlaps} | ${t.radioOver} | ${t.late} | ${t.worstLate!.toFixed(1)} | ${t.gaps} | ${t.longestGap!.toFixed(1)} |`,
    '',
    '## Rhythm',
    '',
    'The pause is the quiet between the end of a question and the start of its answer. Reactions are the short words dropped in under a line ("Uh huh.") or into silence after a long answer ("Okay."); they never hold a line up. Asking over an answer stops it mid-word (the bot here presses on a timer, so it does this far more than a person would); hostile and drunk people sometimes cut into a long line of the officer\'s.',
    '',
    '| call | mood | pause before an answer (s) | average (s) | suspect reactions | officer acknowledgements | officer asked over an answer | person cut into the officer | answered a silence (liar overshared) | asked what happens now |',
    '|---|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...rhythm,
    '',
  ].join('\n'),
);
writeFileSync(`${outDir}/summary.json`, JSON.stringify(total, null, 2));
