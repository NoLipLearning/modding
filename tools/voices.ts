import { additions } from './dialogue-catalog';
/**
 * Every line the game can say, for the voice clips. Usage:
 *   npm run voices            list the lines in content/voices/lines.json and content/voices/LINES.md
 *   VOICES_NO_BOT=1 npm run voices -- --jobs 1   only the written lines (1.5 minutes): misses replies made up while playing
 *   npm run voices -- --index write packages/client/public/voice/index.json from the clips on disk
 *   npm run voices -- --check the release check: list lines with no clip, fail if there are any
 *   npm run voices -- --part 0/4 ... --part 3/4, then --merge 4: the same listing split over four runs
 *   npm run voices -- --status  how many lines have a clip, by speaker (safe to run while a voice run goes)
 *   npm run voices -- --jobs 1  play the calls in one process (by default it uses several at once)
 *
 * Playing the calls is slow, so each finished call is saved in .voices-cache/lines/ as it goes. Stop
 * the run any time (Ctrl+C) and start it again: it skips what is done. The saved work is thrown away
 * by itself when the game's code or content changes. A progress line is printed after every call.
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
import { spawn, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import {
  buildCatalog,
  fillText,
  lineKey,
  VOICE_IDS,
  type Incident,
  type VoiceId,
} from '../packages/shared/src/index';
import {
  COMMAND_TEXT,
  createShift,
  DOZER_LINES,
  FILL_LINES,
  FIRE_RADIO,
  FIRE_YELLS,
  SMOKE_LINES,
  GRAB_GIVE_UP,
  GRAB_LINES,
  TASE_SCREAMS,
  YELP_LINES,
  DOG_DOWN_RADIO,
  DOG_HURT_RADIO,
  DOG_LEAVE_RADIO,
  DOG_RUN_OVER_RADIO,
  DOG_SHOT_BOOS,
  DONUT_LINE,
  PARKING_LINES,
  STAND_UP_LINE,
  MESS_LINES,
  TOWN_HALL_LINE,
  RADIO_AD_LINES,
  QUIPS,
  SIGHTS,
  RESIDENTS,
  STREET_LINES,
  WORK_LINES,
  COP_LINES,
  FIRST_SHIFT_LINE,
  FIXED_RADIO,
  FLAT_RADIO,
  runnerFor,
  SPIKE_DONE,
  HOME_LINE,
  GAS_FIRE_LINE,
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
import { FRIEND_LINE } from '../packages/sim/src/driver/wildcards';
import {
  COMMON,
  questionsFor,
  rollStory,
  storyText,
  type StoryFact,
} from '../packages/sim/src/dialogue/story';
import { continuations, fullTopics, prompts, topics } from '../packages/sim/src/dialogue/checkin';
import { HEARD_LINES } from '../packages/sim/src/dialogue/heardOf';
import { PERSONALITIES } from '../packages/sim/src/driver/personality';
import { findsLine } from '../packages/sim/src/search';
import { BANTER_LINES, CREW_LINES } from '../packages/sim/src/banter';
import afterCall from '../content/dialogue/afterCall.json' with { type: 'json' };
import { TOWN_SECRETS } from '../packages/shared/src/secrets';
import { TRIES } from '../packages/sim/src/pursuitTries';
import { ACTIONS, DEFAULT_KEYS, keyLabel, type Action } from '../packages/client/src/keys';
import { spokenInCode } from './spoken';

/** `slots`: who says it, for a line out of a call's scene ("bar-fight/otherMan"); the cast sheet reads it. */
type Line = { voice: VoiceId; key: string; text: string; slots?: string[] };
const VOICE_DIR = 'packages/client/public/voice';

const lines = new Map<string, Line>();
/** The lines found by the job being played right now (saved to the cache when it finishes). */
let sink: Map<string, Line> | null = null;
const add = (voice: VoiceId, text: string, slot?: string) => {
  const t = text.trim();
  // Lines with no words, or mostly upper case shouts of a line we already have, share a clip.
  if (!/[a-z]/i.test(t)) return;
  const key = lineKey(t);
  const id = `${voice}/${key}`;
  const old = lines.get(id);
  // Keep the mixed-case spelling: it reads better to the voice program than ALL CAPS.
  if (!old || (old.text === old.text.toUpperCase() && t !== t.toUpperCase()))
    lines.set(id, { voice, key, text: t, ...(old?.slots ? { slots: old.slots } : {}) });
  const line = lines.get(id)!;
  if (slot && !line.slots?.includes(slot)) line.slots = [...(line.slots ?? []), slot].sort();
  if (sink) {
    const o = sink.get(id);
    if (!o || (o.text === o.text.toUpperCase() && t !== t.toUpperCase()))
      sink.set(id, { voice, key, text: t });
  }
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

/**
 * A fingerprint of the game's code and content: saved calls are only reused while it stays the same,
 * so a code change never leaves old lines in the list.
 */
function fingerprint(): string {
  try {
    const sh = (c: string) =>
      execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 });
    return createHash('sha1')
      .update(sh('git rev-parse HEAD'))
      .update(sh('git diff HEAD -- packages content/incidents content/levels tools/voices.ts'))
      .update(sh('git ls-files --others --exclude-standard -- packages content/incidents content/levels'))
      .digest('hex')
      .slice(0, 12);
  } catch {
    return 'no-git';
  }
}

const QUEUE: { id: string; run: () => void }[] = [];
/** Queues one slow job (one call, one chase or one shift) if this part plays it. */
const queue = (id: string, run: () => void) => {
  if (process.env.VOICES_NO_BOT) return;
  if (mine()) QUEUE.push({ id: id.replace(/[^\w.-]+/g, '_'), run });
};
const fmtMin = (ms: number) =>
  ms < 90_000 ? `~${Math.max(1, Math.round(ms / 1000))} s` : `~${Math.round(ms / 60_000)} min`;

/** Plays the queued jobs, reusing saved ones and saving each new one as soon as it finishes. */
function runQueue(): void {
  const dir = join('.voices-cache', 'lines', fingerprint());
  mkdirSync(dir, { recursive: true });
  const report = process.argv.includes('--progress-pipe');
  let ran = 0;
  let ranMs = 0;
  QUEUE.forEach((j, i) => {
    const file = join(dir, `${j.id}.json`);
    let cached = false;
    if (existsSync(file)) {
      try {
        for (const l of JSON.parse(readFileSync(file, 'utf8')) as Line[]) add(l.voice, l.text);
        cached = true;
      } catch {
        /* a half-written file from a stopped run: play it again */
      }
    }
    if (!cached) {
      const t0 = Date.now();
      sink = new Map();
      j.run();
      writeFileSync(`${file}.tmp`, JSON.stringify([...sink.values()]));
      // Written whole then renamed, so a stop mid-write never leaves a broken save.
      renameSync(`${file}.tmp`, file);
      sink = null;
      ran++;
      ranMs += Date.now() - t0;
    }
    const left = QUEUE.length - i - 1;
    if (report)
      console.log(`@@progress ${i + 1} ${QUEUE.length} ${cached ? 0 : 1} ${ranMs / Math.max(ran, 1)}`);
    else {
      const msg = `${i + 1}/${QUEUE.length} calls${cached ? ' (saved earlier)' : ''}, ${lines.size.toLocaleString('en-US')} lines${ran ? `, ${fmtMin((ranMs / ran) * left)} left` : ''}`;
      console.error(msg);
      noteProgress(`Listing lines: ${msg}`);
    }
  });
}

const PROGRESS = join('.voices-cache', 'progress.txt');
/** Leaves the latest progress line where `--status` can read it from another window. */
function noteProgress(msg: string): void {
  try {
    mkdirSync('.voices-cache', { recursive: true });
    writeFileSync(PROGRESS, `${msg}\n`);
  } catch {
    /* progress is only a nicety */
  }
}

/** `--status`: how many of the game's lines have a clip, from the files on disk right now. */
function showStatus(): void {
  if (!existsSync('content/voices/lines.json'))
    return void console.log('No line list yet: run `npm run voices`.');
  const list = JSON.parse(readFileSync('content/voices/lines.json', 'utf8')) as Line[];
  const has = (l: Line) =>
    (['mine', 'vox', 'ai'] as const).some((k) => {
      const dir = join(VOICE_DIR, k, l.voice);
      return ['mp3', 'wav', 'ogg', 'm4a'].some((ext) => existsSync(join(dir, `${l.key}.${ext}`)));
    });
  // While a run is still finding lines, lines.json is the old list: new lines aren't counted yet.
  const running = existsSync(PROGRESS) && (Date.now() - statSync(PROGRESS).mtimeMs) / 60_000 < 10;
  const runMsg = running ? readFileSync(PROGRESS, 'utf8').trim() : '';
  if (running && runMsg.startsWith('Listing lines:') && !runMsg.includes('done')) {
    console.log(`Still finding lines (${runMsg.replace('Listing lines: ', '')}).`);
    console.log('The counts below are from the OLD line list, so new lines are not counted yet.');
    console.log('The real missing count shows once finding lines is done.\n');
  }
  const missing = list.filter((l) => !has(l));
  const n = (x: number) => x.toLocaleString('en-US');
  const pct = list.length ? Math.floor(((list.length - missing.length) / list.length) * 100) : 100;
  console.log(
    `${n(list.length - missing.length)} of ${n(list.length)} lines voiced (${pct}%), ${n(missing.length)} missing${running && runMsg.startsWith('Listing lines:') && !runMsg.includes('done') ? ' so far' : ''}.`,
  );
  for (const v of VOICE_IDS) {
    const of = list.filter((l) => l.voice === v);
    if (!of.length) continue;
    const miss = missing.filter((l) => l.voice === v).length;
    console.log(
      `  ${v.padEnd(9)} ${n(of.length - miss).padStart(6)} of ${n(of.length).padEnd(6)}${miss ? `  ${n(miss)} missing` : ''}`,
    );
  }
  if (existsSync(PROGRESS)) {
    const age = (Date.now() - statSync(PROGRESS).mtimeMs) / 60_000;
    const last = readFileSync(PROGRESS, 'utf8').trim();
    if (age < 10) console.log(`Running now: ${last}`);
    else console.log(`Last run said (${Math.round(age)} min ago): ${last}`);
  }
  console.log(
    `The line list was made ${new Date(statSync('content/voices/lines.json').mtimeMs).toLocaleString()}.`,
  );
}

/** `npm run voices` with no --part: plays the calls in several processes at once, then merges. */
async function runParallel(n: number): Promise<void> {
  console.error(
    `Playing every call in ${n} processes at once. Progress is saved; Ctrl+C and rerun to resume.`,
  );
  const state = Array.from({ length: n }, () => ({ done: 0, total: 0, avg: 0 }));
  const t0 = Date.now();
  let lastPrint = 0;
  const codes = await Promise.all(
    state.map(
      (st, i) =>
        new Promise<number>((res) => {
          const child = spawn(
            process.execPath,
            ['--import', 'tsx', 'tools/voices.ts', '--part', `${i}/${n}`, '--progress-pipe'],
            { stdio: ['ignore', 'pipe', 'inherit'] },
          );
          createInterface({ input: child.stdout }).on('line', (l) => {
            const m = /^@@progress (\d+) (\d+) (\d) ([\d.]+)/.exec(l);
            if (!m) return void (/^part \d+\//.test(l) || console.log(l));
            st.done = Number(m[1]);
            st.total = Number(m[2]);
            if (m[3] === '1') st.avg = Number(m[4]);
            const done = state.reduce((a, s) => a + s.done, 0);
            const total = state.reduce((a, s) => a + s.total, 0);
            const leftMs = Math.max(...state.map((s) => (s.total - s.done) * s.avg));
            const now = Date.now();
            if (now - lastPrint < 2000 && done < total) return;
            lastPrint = now;
            const msg = `${done}/${total || '?'} calls played, ${fmtMin(now - t0)} so far${leftMs ? `, ${fmtMin(leftMs)} left` : ''}`;
            console.error(msg);
            noteProgress(`Listing lines: ${msg}`);
          });
          child.on('exit', (code) => res(code ?? 1));
        }),
    ),
  );
  if (codes.some((c) => c !== 0)) {
    console.error('A part stopped early. Run it again: finished calls are saved and will be skipped.');
    process.exit(1);
  }
  mergeParts(n);
}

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
  for (const row of additions()) add(row.role === 'officer' ? 'officer' : 'driver', row.text);
  Object.values(prompts).forEach((t) => add('officer', t));
  add('officer', 'Tell me the whole story.');
  for (const topic of [
    ...Object.values(topics).flat(),
    ...Object.values(fullTopics).flat(),
    ...continuations,
  ]) {
    for (const text of [topic.question, topic.afterDetail, topic.afterListen]) add('officer', text);
    for (const t of [topic.open, topic.detail, topic.listen, topic.help, topic.heard, topic.close])
      add('driver', t);
  }
  strings(LINES).forEach((t) => add('driver', t));
  strings(CIV_LINES).forEach((t) => add('civilian', t));
  add('civilian', FRIEND_LINE);
  for (const t of Object.values(COMMAND_TEXT)) add('officer', t);
  // The short reactions dropped in under someone else's line (dialogue step 3).
  for (const [who, lines] of Object.entries(COMMON.reactions))
    lines.forEach((t) => add(who === 'officer' ? 'officer' : 'driver', t));
  // Interruptions (step 4) and silence (step 5): lines the bot below is unlikely to trigger.
  for (const group of [COMMON.interruptions, COMMON.buttIn, COMMON.silence, COMMON.prompts])
    Object.values(group).forEach((lines) => lines.forEach((t) => add('driver', t)));
  // What people bring up themselves, their questions and replies, and the officer's quick answers (step 6).
  strings(COMMON.alreadyAsked).forEach((t) => add('driver', t));
  strings([COMMON.cuffed, COMMON.cuffing, COMMON.waiting]).forEach((t) => add('driver', t));
  HEARD_LINES.driver.forEach((t) => add('driver', t));
  HEARD_LINES.officer.forEach((t) => add('officer', t));
  strings(COMMON.oneAtATime).forEach((t) => add('driver', t));
  strings(COMMON.lines).forEach((t) => add('driver', t));
  Object.values(COMMON.comments).forEach((byMood) => strings(byMood).forEach((t) => add('driver', t)));
  // Small talk, thanks, sorry and insults by mic: no bot ever talks that way.
  strings(COMMON.chat.officer).forEach((t) => add('officer', t));
  strings(COMMON.chat.reply).forEach((t) => add('driver', t));
  for (const p of PERSONALITIES) {
    strings(p.lines).forEach((t) => add('driver', t));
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

  const licenseAnswer = (result: string): void => {
    add('dispatch', `Unit 12, that license returns: ${result}`);
    add('officer', `Laptop's back. ${result}`);
  };
  licenseAnswer('Valid. No wants, no warrants.');

  // 1b. Every suspect story, worked out directly instead of hoping the bot asks the right thing.
  // Each call's story rolls a cast (who the suspect really is) and fills in its blanks, so the same
  // question has many answers. The bot below only hears the few it happens to ask; this asks them all,
  // for every cast and many rolls, with every truth and every lie, plus the officer's call-outs, the
  // confessions and what each witness says.
  for (const inc of incidents) {
    const def = inc.story;
    const level = levels.get(inc.level);
    if (!def || !level) continue;
    const casts = def.cast?.length ? def.cast.map((c) => c.id) : [undefined];
    for (const record of casts)
      for (const driverMode of ['comply', 'fight', 'flee'] as const) {
        const names = new Set<string>();
        let w = createWorld(level, inc, { seed: 1, driverMode });
        for (let seed = 1; seed <= 300; seed++) {
          // Past the first rolls only the story is rolled again, and only a name not heard yet is asked.
          if (seed <= 24) w = createWorld(level, inc, { seed, driverMode, ...(record ? { record } : {}) });
          else {
            w.seed = seed;
            w.driver.story = rollStory(w, w.driver, 0);
          }
          const story = w.driver.story;
          if (!story) continue;
          const name = `${story.vars.first} ${story.vars.last}`;
          if (seed > 24 && names.has(name)) continue;
          names.add(name);
          // The radio and the orders that say his name, his car or his reason.
          const filled = (who: VoiceId, t: string): void => {
            const said = storyText(story, t);
            if (t.includes('{') && !said.includes('{')) add(who, said);
          };
          for (const t of Object.values(COMMAND_TEXT)) filled('officer', t);
          for (const l of inc.dispatch) filled('dispatch', l.text);
          for (const t of strings((inc as { radioText?: unknown }).radioText)) filled('dispatch', t);
          // The license check's answer, by radio or off the laptop (stop.ts updateStop).
          const result = story.vars.runResult;
          if (result && !result.includes('{')) licenseAnswer(result);
          const variants = (f: StoryFact): StoryFact[] => {
            const fd = def.facts.find((x) => x.id === f.id);
            const lies = (fd?.lie ?? []).map((l) => fillText(l, story.vars, true));
            return [f.truth, ...lies].map((claim, i) => ({ ...f, claim, lying: i > 0 }));
          };
          for (const q of questionsFor(w)) {
            add('officer', storyText(story, q.text));
            const f = q.fact ? story.facts.find((x) => x.id === q.fact) : undefined;
            for (const fv of f ? variants(f) : [undefined])
              // A lie is told in the lying words, the truth in the honest ones; with no fact, either.
              for (const l of fv ? (fv.lying && q.lie ? q.lie : q.truth) : [...q.truth, ...(q.lie ?? [])])
                add('driver', storyText(story, l, fv));
          }
          for (const f of story.facts) {
            const fd = def.facts.find((x) => x.id === f.id);
            // Only something they lied about gets called out or owned up to.
            for (const fv of variants(f).filter((v) => v.lying)) {
              add(
                'officer',
                storyText(story, fd?.callout ?? "That's not what this says. It says {truth}.", fv),
              );
              for (const l of fd?.confess ?? ["Fine. It's {truth}. Happy?"])
                add('driver', storyText(story, l, fv));
            }
          }
          for (const lines of Object.values(def.witnesses ?? {}))
            for (const l of lines) add('civilian', storyText(story, l));
        }
      }
  }

  // 1c. Lines written straight into the calls' files: officer order wording and scripted `say` steps.
  const walkSay = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(walkSay);
    if (!v || typeof v !== 'object') return;
    const o = v as Record<string, unknown>;
    const s = o.say as { who?: string; text?: string } | undefined;
    if (s && typeof s === 'object' && typeof s.text === 'string' && !s.text.includes('{'))
      add(s.who === 'dispatch' ? 'dispatch' : s.who === 'driver' ? 'driver' : 'officer', s.text);
    Object.values(o).forEach(walkSay);
  };
  for (const inc of incidents) {
    walkSay(inc);
    const x = inc as {
      roles?: Record<string, { escapeRadio?: string }>;
      radioText?: Record<string, string>;
      triggers?: { do?: unknown }[];
    };
    const radio = [
      ...Object.values(x.roles ?? {}).map((r) => r.escapeRadio ?? ''),
      ...Object.values(x.radioText ?? {}),
      ...(x.triggers ?? []).flatMap((t) =>
        (Array.isArray(t.do) ? t.do : [t.do]).map((d) => (d as { radio?: string } | undefined)?.radio ?? ''),
      ),
    ];
    for (const t of radio) if (t && !t.includes('{')) add('dispatch', t);
    for (const t of strings((inc as { commandText?: unknown }).commandText))
      if (!t.includes('{')) add('officer', t);
  }
  // 1e. The conversations written for each call (docs/scenes.md), every branch, with who says each line.
  for (const inc of incidents) {
    if (!inc.scenes?.length && !inc.pain) continue;
    const role = (who: string): [VoiceId, string?] =>
      who === 'officer'
        ? ['officer']
        : who === 'dispatch'
          ? ['dispatch']
          : who === 'driver' || /^extra\d$/.test(who)
            ? ['driver', `${inc.id}/${who}`]
            : ['civilian', `${inc.id}/${who}`];
    // A scene or a yelp for one kind of traffic-stop driver is that driver's own ("traffic-stop/driver#nervous").
    const typed = (when: unknown): string | undefined =>
      strings(when)
        .find((c) => c.startsWith('type:'))
        ?.slice(5);
    const vars: Record<string, string>[] = [];
    const level = levels.get(inc.level);
    if (inc.story && level)
      for (const record of inc.story.cast?.map((c) => c.id) ?? [undefined])
        for (let seed = 1; seed <= 24; seed++) {
          const w = createWorld(level, inc, { seed, driverMode: 'comply', ...(record ? { record } : {}) });
          if (w.driver.story) vars.push(w.driver.story.vars);
        }
    const said = (who: string, words: unknown, type?: string): void => {
      const [voice, body] = role(who);
      const slot = who === 'driver' && type ? `${body}#${type}` : body;
      for (const t of strings(words))
        if (!t.includes('{')) add(voice, t, slot);
        else
          for (const t2 of new Set(vars.map((v) => fillText(t, v))))
            if (!t2.includes('{')) add(voice, t2, slot);
    };
    for (const s of inc.scenes ?? []) {
      const type = typed(s.if);
      for (const n of s.nodes) {
        for (const st of n.steps) if ('say' in st) said(st.who, st.say, type);
        for (const c of n.fork?.choices ?? []) if (c.say) said('officer', c.say);
      }
      const who = s.with ?? 'driver';
      if (s.away) said(who, s.away.lines, type);
      if (s.close) said(who, s.close.lines, type);
      if (s.broken) said(who, Object.values(s.broken), type);
    }
    for (const x of inc.crew?.sneaks ?? []) {
      x.caught.forEach((t) => add('civilian', t));
      if (x.gone) said(x.gone.who, x.gone.text);
    }
    for (const st of [...(inc.trip?.throw ?? []), ...(inc.trip?.after ?? [])])
      if (st.say) said(st.say.who, st.say.text);
    // What they yell when force is used on them.
    for (const [who, by] of Object.entries(inc.pain ?? {}))
      said(who.startsWith('type:') ? 'driver' : who, Object.values(by), typed(who));
  }
  // 1f. Every line written into the rules' code, read out of the code itself (tools/spoken.ts).
  for (const l of spokenInCode()) add(l.voice, l.text);
  for (const t of Object.values(TRIES)) if (t.radio) add(t.from ? 'civilian' : 'dispatch', t.radio);
  // Dispatch on the part of town you are sent to, and Unit 14 on what the van drove into.
  for (const lv of levels.values()) {
    for (const d of Object.values(lv.districts ?? {})) d.radio.forEach((t) => add('dispatch', t));
    for (const c of lv.crashTargets ?? []) if (c.line) add('civilian', c.line.replace('{name}', c.name));
  }
  // The Sergeant's lessons on the ride-along, with the keys the game starts with.
  const keyWord = (name: string): string =>
    name === 'move'
      ? (['forward', 'left', 'back', 'right'] as const).map((a) => keyLabel(DEFAULT_KEYS[a])).join('')
      : ACTIONS.some(([a]) => a === name)
        ? keyLabel(DEFAULT_KEYS[name as Action])
        : `{${name}}`;
  for (const inc of incidents)
    for (const s of inc.tutorial ?? [])
      add(
        'dispatch',
        s.say.replace(/\{(\w+)\}/g, (_, n: string) => keyWord(n)),
      );
  // 1d. Fixed lines in the game's code that only come up now and then.
  for (const kinds of [[], ['gun'], ['knife'], ['drugs'], ['knife', 'drugs']] as const)
    add('officer', findsLine(kinds.map((kind) => ({ kind, text: '' }))));
  for (const t of QUIPS) add('civilian', t); // partner Dale talks in the civilian voice on the radio
  // The fire department, each line one of them's own.
  for (const y of FIRE_YELLS) add('civilian', y.text, `fire/${y.man}`);
  // Said in the smoke by whoever is standing in it.
  for (const t of SMOKE_LINES) {
    add('driver', t);
    add('civilian', t);
  }
  for (const t of Object.values(FIRE_RADIO)) add('dispatch', t);
  for (const s of SIGHTS)
    for (const [who, t] of s.lines)
      if (who !== 'notice')
        add(
          who === 'dispatch' || who === 'sergeant' ? 'dispatch' : who === 'officer' ? 'officer' : 'civilian',
          t,
        );

  // The street (streetTalk.ts), each in the voice of the character that walker is, and Unit 14's remarks.
  for (const [who, cues] of Object.entries(STREET_LINES))
    for (const t of Object.values(cues).flat()) add('civilian', t, `walkon/${who}`);
  for (const [who, cues] of Object.entries(WORK_LINES))
    for (const t of Object.values(cues)) add('civilian', t, `walkon/${who}`);
  // The people in the courthouse and the jail (residents.ts), the same way.
  for (const r of Object.values(RESIDENTS))
    for (const t of Object.values(r.lines ?? {}).flat()) add('civilian', t, `walkon/${r.voice}`);
  for (const t of Object.values(COP_LINES).flat()) add('civilian', t, 'unit14');

  // Quiet-stretch dispatch chatter, and the town secrets (said as play.ts voiceSecret cleans them up).
  for (const t of [...BANTER_LINES, ...CREW_LINES]) add('dispatch', t);
  // After-call radio (shift.ts radioFollowup): dispatch's line, then partner Dale's answer.
  for (const [d, dale] of Object.values(afterCall)) {
    add('dispatch', d!);
    add('civilian', dale!);
  }
  for (const s of TOWN_SECRETS)
    for (const t of s.lines ?? [])
      add(
        s.who === 'YOU' ? 'officer' : 'civilian',
        t
          .replace(/\*[^*]*\*/g, ' ')
          .replace(/\.{3}/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      );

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
    if (!level) continue;
    queue(`call-${inc.id}`, () => {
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
            if (tick % 45 === 0)
              input.command = ids[Math.floor(rnd() * ids.length)] as PlayerInput['command'];
            if (Math.hypot(dx, dz) > 3.5) input.move = { x: 0, z: 1 };
            if (tick % 300 === 150) input.interact = true;
            step(w, input);
            seen = listen(w, seen);
          }
        }
    });
  }

  // 3. A few patrol shifts: offers, acknowledgements and handoffs on the radio.
  // Sgt. Dozer's first-shift lines play in the dispatch voice over the radio.
  for (const t of [FIRST_SHIFT_LINE, ...DOZER_LINES, ...FILL_LINES]) add('dispatch', t);
  // Said while tased, and going back for a dropped gun: rare enough that the bot can miss them.
  for (const t of [...TASE_SCREAMS, ...GRAB_LINES, GRAB_GIVE_UP]) add('driver', t);
  // Yelps and screams only come out when force is used, so the bot can't be trusted to hit them all.
  for (const t of YELP_LINES) add('driver', t);
  // The police dog getting shot or run over: up to the player, so the bot rarely does it.
  for (const t of [...DOG_DOWN_RADIO, ...DOG_HURT_RADIO, DOG_RUN_OVER_RADIO, DOG_LEAVE_RADIO])
    add('dispatch', t);
  for (const t of DOG_SHOT_BOOS) add('civilian', t);
  // The small jokes around town: a crash into the town hall, the dog's donut, how you parked.
  for (const t of [TOWN_HALL_LINE, DONUT_LINE, ...Object.values(MESS_LINES)]) add('dispatch', t);
  for (const t of [...Object.values(PARKING_LINES).flat(), STAND_UP_LINE]) add('medic', t);
  // The car radio's ads (plan S6), read by the narrator.
  for (const t of RADIO_AD_LINES) add('narrator', t);
  // Fleet services on flat tyres (spike strips).
  for (const t of [FLAT_RADIO, FIXED_RADIO]) add('dispatch', t);
  const map = levels.get('neighborhood');
  if (map) {
    const callable = incidents.filter((i) => i.site);
    // The pursuit: the request for spikes, the units calling the chase, and how it ended.
    for (const t of [SPIKE_DONE, SPIKE_MISSED, SPIKE_UNANSWERED, HOME_LINE, GAS_FIRE_LINE])
      add('dispatch', t);
    for (const point of spikePoints(map))
      for (let seed = 1; seed <= 8; seed++)
        queue(`chase-${point.id}-${seed}`, () => {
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
        });
    for (let seed = 1; seed <= 4; seed++)
      queue(`shift-${seed}`, () => {
        const shift = createShift(map, { seed, incidents: callable, length: 900 });
        for (let tick = 0; tick < 30 * 900 && !shift.ended; tick++) {
          const inp = emptyInput(shift.patrol);
          if (seed % 2 && tick % 600 === 300) inp.answer = true;
          stepShift(shift, [inp]);
        }
        for (const l of shift.radio)
          if (l.who !== 'notice')
            // The same voices the client's shift radio uses (audio/shiftRadio.ts).
            add(
              l.who === 'dispatch' || l.who === 'sergeant'
                ? 'dispatch'
                : l.who === 'partner' || l.who === 'local'
                  ? 'civilian'
                  : 'officer',
              l.text,
            );
      });
  }
  runQueue();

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
  noteProgress(`Listing lines: done, ${list.length} lines found. Making clips is next.`);
}

/** Lists the clips on disk so the game knows which lines have a recording. */
function writeIndex(): void {
  const scan = (kind: 'ai' | 'vox' | 'mine') => {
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
  // VoxCPM2 takes (Eric's pick, Dec 19): they win over Kokoro for every speaker but dispatch.
  const vox = scan('vox');
  const mine = scan('mine');
  mkdirSync(VOICE_DIR, { recursive: true });
  writeFileSync(
    join(VOICE_DIR, 'index.json'),
    `${JSON.stringify({ clips: { ...ai, ...vox, ...mine } }, null, 1)}\n`,
  );
  console.log(
    `voice/index.json: ${Object.keys(ai).length} Kokoro clips, ${Object.keys(vox).length} VoxCPM, ${Object.keys(mine).length} of your own`,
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
else if (process.argv.includes('--status')) showStatus();
else {
  const jobsArg = Number(process.argv[process.argv.indexOf('--jobs') + 1]);
  const n =
    process.argv.includes('--jobs') && jobsArg > 0 ? jobsArg : Math.min(6, Math.max(1, cpus().length - 1));
  if (partArg || n <= 1) listLines();
  else void runParallel(n);
}
