/**
 * Every line the game can say, for the voice clips. Usage:
 *   npm run voices            list the lines in content/voices/lines.json and content/voices/LINES.md
 *   npm run voices -- --index write packages/client/public/voice/index.json from the clips on disk
 *   npm run voices -- --check the release check: list lines with no clip, fail if there are any
 *   npm run voices -- --part 0/4 ... --part 3/4, then --merge 4: the same listing split over four runs
 *
 * Clips live in packages/client/public/voice/:
 *   ai/<voice>/<key>.mp3     made by the AI voice program (tools/make-voices.sh)
 *   mine/<voice>/<key>.mp3   your own recording of the same line; it always wins over the AI one
 * A line with neither is spoken by the browser's voice, as before.
 *
 * Lines are found two ways: the line tables (suspect, bystanders, orders, each call's dispatch and
 * script), and by playing every call many times with a bot that gives random orders and listening
 * to what gets said (that catches replies written inside the game's code).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCatalog, lineKey, VOICE_IDS, type Incident, type VoiceId } from '../packages/shared/src/index';
import {
  COMMAND_TEXT,
  createShift,
  DOZER_LINES,
  FILL_LINES,
  GRAB_GIVE_UP,
  GRAB_LINES,
  TASE_SCREAMS,
  RADIO_AD_LINES,
  FIRST_SHIFT_LINE,
  FIXED_RADIO,
  FLAT_RADIO,
  runnerFor,
  SPIKE_DONE,
  SPIKE_MISSED,
  SPIKE_REQUEST,
  SPIKE_UNANSWERED,
  spikePoints,
  startPursuit,
  stepAll,
  createWorld,
  emptyInput,
  step,
  stepShift,
  type PlayerInput,
  type World,
} from '../packages/sim/src/index';
import { loadContent } from '../packages/server/src/content';
import { LINES } from '../packages/sim/src/driver/lines';
import { CIV_LINES } from '../packages/sim/src/civilians/lines';
import { COMMON } from '../packages/sim/src/dialogue/story';
import { PERSONALITIES } from '../packages/sim/src/driver/personality';

type Line = { voice: VoiceId; key: string; text: string };
const VOICE_DIR = 'packages/client/public/voice';

const lines = new Map<string, Line>();
const add = (voice: VoiceId, text: string) => {
  const t = text.trim();
  // Lines with no words, or mostly upper case shouts of a line we already have, share a clip.
  if (!/[a-z]/i.test(t)) return;
  const key = lineKey(t);
  const id = `${voice}/${key}`;
  const old = lines.get(id);
  // Keep the mixed-case spelling: it reads better to the voice program than ALL CAPS.
  if (!old || (old.text === old.text.toUpperCase() && t !== t.toUpperCase()))
    lines.set(id, { voice, key, text: t });
};
const strings = (v: unknown): string[] =>
  typeof v === 'string'
    ? [v]
    : Array.isArray(v)
      ? v.flatMap(strings)
      : v && typeof v === 'object'
        ? Object.values(v).flatMap(strings)
        : [];

/** `--part i/n`: this run plays only every n-th call and shift (so n runs can share the machine). */
const partArg = /^(\d+)\/(\d+)$/.exec(process.argv[process.argv.indexOf('--part') + 1] ?? '');
const PART = partArg ? { i: Number(partArg[1]), n: Number(partArg[2]) } : { i: 0, n: 1 };
let job = 0;
/** True for the jobs this part plays (every job when the run is not split). */
const mine = () => job++ % PART.n === PART.i;

function listLines(): void {
  // The game's own loader: it fills in the calls that are built on top of another call.
  const incidents: Incident[] = loadContent().catalog.incidents;
  const levels = new Map(
    Object.entries(
      buildCatalog(
        readdirSync('content/levels')
          .filter((f) => f.endsWith('.json'))
          .map((f) => JSON.parse(readFileSync(join('content/levels', f), 'utf8')) as unknown),
        [],
      ).levels,
    ),
  );

  // 1. The tables.
  strings(LINES).forEach((t) => add('driver', t));
  strings(CIV_LINES).forEach((t) => add('civilian', t));
  for (const t of Object.values(COMMAND_TEXT)) add('officer', t);
  // The short reactions dropped in under someone else's line (dialogue step 3).
  for (const [who, lines] of Object.entries(COMMON.reactions))
    lines.forEach((t) => add(who === 'officer' ? 'officer' : 'driver', t));
  // Interruptions (step 4) and silence (step 5): lines the bot below is unlikely to trigger.
  for (const group of [COMMON.interruptions, COMMON.buttIn, COMMON.silence, COMMON.prompts])
    Object.values(group).forEach((lines) => lines.forEach((t) => add('driver', t)));
  // What people bring up themselves, their questions and replies, and the officer's quick answers (step 6).
  strings(COMMON.alreadyAsked).forEach((t) => add('driver', t));
  strings(COMMON.oneAtATime).forEach((t) => add('driver', t));
  Object.values(COMMON.comments).forEach((byMood) => strings(byMood).forEach((t) => add('driver', t)));
  for (const p of PERSONALITIES) {
    p.unasked?.forEach((t) => add('driver', t));
    for (const q of p.questionsBack ?? []) {
      add('driver', q.ask);
      for (const a of q.answers) {
        add('officer', a.say);
        if (a.reply) add('driver', a.reply);
      }
    }
  }
  for (const inc of incidents) {
    inc.dispatch.filter((d) => !d.text.includes('{address}')).forEach((d) => add('dispatch', d.text));
    inc.civilians?.forEach((c) => c.say?.forEach((t) => add('civilian', t)));
    strings(inc.lines).forEach((t) => add('driver', t));
    if (inc.intro) add('narrator', inc.intro);
  }
  // Calling out each room as you clear it.
  for (const lv of levels.values())
    for (const r of lv.interior?.rooms ?? []) if (r.clearable !== false) add('officer', `${r.name} clear!`);

  // 2. Play every call with a bot and keep what gets said.
  const ids = Object.keys(COMMAND_TEXT);
  const listen = (w: World, from: number) => {
    for (const e of w.events.slice(from)) {
      if (e.type === 'radio') add('dispatch', e.text);
      else if (e.type === 'cmd') add('officer', e.text);
      else if (e.type === 'speak')
        add(
          e.who === 'driver'
            ? 'driver'
            : e.who === 'civilian'
              ? 'civilian'
              : e.who === 'dispatch'
                ? 'dispatch'
                : e.who === 'medic'
                  ? 'medic'
                  : 'officer',
          e.text,
        );
    }
    return w.events.length;
  };
  for (const inc of incidents) {
    const level = levels.get(inc.level);
    if (!level || !mine()) continue;
    if (PART.n > 1) console.error(`part ${PART.i}: ${inc.id}`);
    for (const driverMode of ['comply', 'fight', 'flee', 'asHappened'] as const)
      for (let seed = 1; seed <= 6; seed++) {
        const w = createWorld(level, inc, { seed, driverMode, twists: seed % 2 ? 'random' : 'none' });
        let seen = 0;
        let r = seed * 7919;
        const rnd = () => (r = (Math.imul(r, 1103515245) + 12345) >>> 0) / 4294967296;
        for (let tick = 0; tick < 30 * 150 && !w.ended; tick++) {
          const o = w.officer;
          const d = w.driver;
          // Stay a few steps from the suspect, facing them.
          const dx = d.pos.x - o.pos.x;
          const dz = d.pos.z - o.pos.z;
          const input: PlayerInput = { ...emptyInput(w), yaw: Math.atan2(-dx, -dz), pitch: -0.05 };
          if (tick % 45 === 0) input.command = ids[Math.floor(rnd() * ids.length)] as PlayerInput['command'];
          if (Math.hypot(dx, dz) > 3.5) input.move = { x: 0, z: 1 };
          if (tick % 300 === 150) input.interact = true;
          step(w, input);
          seen = listen(w, seen);
        }
      }
  }

  // 3. A few patrol shifts: offers, acknowledgements and handoffs on the radio.
  // Sgt. Dozer's first-shift lines play in the dispatch voice over the radio.
  for (const t of [FIRST_SHIFT_LINE, ...DOZER_LINES, ...FILL_LINES]) add('dispatch', t);
  // Said while tased, and going back for a dropped gun: rare enough that the bot can miss them.
  for (const t of [...TASE_SCREAMS, ...GRAB_LINES, GRAB_GIVE_UP]) add('driver', t);
  // The car radio's ads (plan S6), read by the narrator.
  for (const t of RADIO_AD_LINES) add('narrator', t);
  // Fleet services on flat tyres (spike strips).
  for (const t of [FLAT_RADIO, FIXED_RADIO]) add('dispatch', t);
  const map = levels.get('neighborhood');
  if (map) {
    const callable = incidents.filter((i) => i.site);
    // The pursuit: the request for spikes, the units calling the chase, and how it ended.
    for (const t of [SPIKE_DONE, SPIKE_MISSED, SPIKE_UNANSWERED]) add('dispatch', t);
    for (const point of spikePoints(map))
      for (let seed = 1; seed <= 8; seed++) {
        if (!mine()) continue;
        add(
          'dispatch',
          SPIKE_REQUEST.replace('{name}', 'Unit 12')
            .replace('{what}', runnerFor(seed).what)
            .replace('{where}', point.name),
        );
        const w = createShift(map, { seed, incidents: callable }).patrol;
        w.cars = w.cars.filter((c) => !c.ai);
        startPursuit(w, { point: point.id, seed });
        for (let tick = 0; tick < 30 * 120 && w.pursuit?.phase !== 'over'; tick++)
          stepAll(w, [emptyInput(w)]);
        for (const e of w.events) if (e.type === 'radio' && e.from) add('civilian', e.text);
      }
    for (let seed = 1; seed <= 4; seed++) {
      if (!mine()) continue;
      const shift = createShift(map, { seed, incidents: callable, length: 900 });
      for (let tick = 0; tick < 30 * 900 && !shift.ended; tick++) {
        const inp = emptyInput(shift.patrol);
        if (seed % 2 && tick % 600 === 300) inp.answer = true;
        stepShift(shift, [inp]);
      }
      for (const l of shift.radio)
        if (l.who !== 'notice') add(l.who === 'dispatch' ? 'dispatch' : 'officer', l.text);
    }
  }

  mkdirSync('content/voices', { recursive: true });
  if (PART.n > 1) {
    // A split run writes its share; `--merge n` puts the shares together into lines.json.
    writeFileSync(`content/voices/lines.part-${PART.i}.json`, JSON.stringify([...lines.values()]));
    console.log(`part ${PART.i}/${PART.n}: ${lines.size} lines → content/voices/lines.part-${PART.i}.json`);
    return;
  }
  writeLines([...lines.values()]);
}

/** Puts the shares of a split run together (`--merge n`). */
function mergeParts(n: number): void {
  const all = new Map<string, Line>();
  for (let i = 0; i < n; i++) {
    const f = `content/voices/lines.part-${i}.json`;
    for (const l of JSON.parse(readFileSync(f, 'utf8')) as Line[]) all.set(`${l.voice}/${l.key}`, l);
    unlinkSync(f);
  }
  writeLines([...all.values()]);
}

function writeLines(lines: Line[]): void {
  const list = [...lines].sort((a, b) => a.voice.localeCompare(b.voice) || a.key.localeCompare(b.key));
  writeFileSync('content/voices/lines.json', `${JSON.stringify(list, null, 1)}\n`);
  const md = [
    '# Voice lines',
    '',
    'Every line the game can say, by who says it. To use your own voice for a line, record it and save it as',
    '`packages/client/public/voice/mine/<who>/<file>.mp3` (or .wav), using the file name below. Then run',
    '`npm run voices -- --index`. Your recording replaces the AI voice for that line only.',
    '',
    ...VOICE_IDS.flatMap((v) => {
      const of = list.filter((l) => l.voice === v);
      return of.length
        ? [
            `## ${v} (${of.length})`,
            '',
            '| File | Line |',
            '|---|---|',
            ...of.map((l) => `| ${l.key} | ${l.text.replace(/\|/g, '/')} |`),
            '',
          ]
        : [];
    }),
  ];
  writeFileSync('content/voices/LINES.md', md.join('\n'));
  const by = VOICE_IDS.map((v) => `${v} ${list.filter((l) => l.voice === v).length}`).join(', ');
  console.log(`${list.length} lines (${by}) → content/voices/lines.json and LINES.md`);
}

/** Lists the clips on disk so the game knows which lines have a recording. */
function writeIndex(): void {
  const scan = (kind: 'ai' | 'mine') => {
    const out: Record<string, string> = {};
    for (const v of VOICE_IDS) {
      const dir = join(VOICE_DIR, kind, v);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir)) {
        const m = /^(.+)\.(mp3|wav|ogg|m4a)$/i.exec(f);
        if (m) out[`${v}/${m[1]}`] = `${kind}/${v}/${f}`;
      }
    }
    return out;
  };
  const ai = scan('ai');
  const mine = scan('mine');
  mkdirSync(VOICE_DIR, { recursive: true });
  writeFileSync(join(VOICE_DIR, 'index.json'), `${JSON.stringify({ clips: { ...ai, ...mine } }, null, 1)}\n`);
  console.log(
    `voice/index.json: ${Object.keys(ai).length} AI clips, ${Object.keys(mine).length} of your own`,
  );
}

/**
 * The release check (plan W8): every line the game can say has a clip. Prints the missing ones and
 * fails when there are any. Run after `npm run voices` (which refreshes lines.json).
 */
function checkClips(): void {
  const lines = JSON.parse(readFileSync('content/voices/lines.json', 'utf8')) as {
    voice: string;
    key: string;
    text: string;
  }[];
  const idx = join(VOICE_DIR, 'index.json');
  const clips = existsSync(idx)
    ? (JSON.parse(readFileSync(idx, 'utf8')) as { clips: Record<string, string> }).clips
    : {};
  const missing = lines.filter((l) => !clips[`${l.voice}/${l.key}`]);
  console.log(
    `${lines.length - missing.length} of ${lines.length} lines have a clip; ${missing.length} missing.`,
  );
  for (const m of missing.slice(0, 40)) console.log(`  ${m.voice}/${m.key}: ${m.text}`);
  if (missing.length > 40) console.log(`  ...and ${missing.length - 40} more`);
  if (missing.length) process.exitCode = 1;
}

if (process.argv.includes('--index')) writeIndex();
else if (process.argv.includes('--merge'))
  mergeParts(Number(process.argv[process.argv.indexOf('--merge') + 1]));
else if (process.argv.includes('--check')) checkClips();
else listLines();
