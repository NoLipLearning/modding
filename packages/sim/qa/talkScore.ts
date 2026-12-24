/**
 * The dialogue score: plays a call with a bot that only talks and counts what a player would
 * notice. Sim only (no clips, no files), so it is quick enough for `npm run qa`.
 * `tools/conversations.ts` writes the long, readable version of the same thing.
 */
import { MOST_OVER, PACED } from '../src/dialogue/pace';
import type { SimEvent } from '@ci/shared';
import { createWorld, emptyInput, isAsk, quickLines, step, type DriverMode, type World } from '../src/index';
import { LINES } from '../src/driver/lines';
import { CATALOG } from '../test/content';

export type TalkCall = { incident: string; seed: number; mode: DriverMode; temper?: string };
export type TalkScore = {
  /** Scene lines heard (not radio). */
  lines: number;
  /** Two people at the scene speaking at once, past the little a paced call allows. Must stay 0. */
  talkOver: number;
  /** The game starting a scene line under dispatch, or dispatch starting over a person. */
  radioOver: number;
  /** A person's line that runs longer than 6 seconds (10 in a scene: there a rambler is written that way, and an order still cuts in). */
  longLines: number;
  /** The slowest a key press took to be heard, in seconds, for a player who waits for answers. */
  worstPress: number;
  /** Angry roadside lines out of a calm or nervous person. */
  wrongMood: number;
  /** A sentence that starts with a small letter. */
  grammar: string[];
  /** The longest quiet stretch with the officer standing in front of the person. */
  longestQuiet: number;
  said: string[];
};

type Heard = {
  t: number;
  end: number;
  radio: boolean;
  pressed: boolean;
  who: string;
  text: string;
  wait: number;
};

export function talkScore(call: TalkCall, seconds = 60): TalkScore {
  const incident = CATALOG.incidents.find((i) => i.id === call.incident)!;
  const level = CATALOG.levels[incident.level]!;
  const w: World = createWorld(level, incident, {
    seed: call.seed,
    driverMode: call.mode,
    ...(call.temper ? { temper: call.temper as never } : {}),
  });
  w.officer.hp = 1e6;
  w.driver.exitAt = 0;
  const face = () => {
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: 0 };
  };
  const tick = (input: object = {}) => step(w, { ...emptyInput(w), ...face(), ...input });
  for (let i = 0; i < 120; i++) tick();
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: w.officer.pos.y, z: w.driver.pos.z + 0.4 };
  const from = w.t;
  // A patient player: speaks again a second after the scene goes quiet.
  let quietSince = w.t;
  while (w.t - from < seconds && !w.mission.ended) {
    const f = w.floor;
    const busy = (f.now.talk && f.now.talk.until > w.t) || f.waiting.some((x) => x.lane === 'talk');
    if (busy) quietSince = w.t;
    if (w.t - quietSince >= 1) {
      const id = quickLines(w)[0];
      quietSince = w.t;
      if (id) {
        tick(isAsk(id) ? { ask: id.slice(4) } : { command: id });
        continue;
      }
    }
    tick();
  }
  for (let i = 0; i < 300 && (w.floor.waiting.length || w.t < w.floor.freeAt.talk); i++) tick();

  const heard: Heard[] = [];
  const last: { talk: Heard | null; radio: Heard | null } = { talk: null, radio: null };
  for (const e of w.events as SimEvent[]) {
    if (e.type === 'cutOff') {
      const l = last[e.radio ? 'radio' : 'talk'];
      if (l && l.end > e.t) l.end = e.t;
      continue;
    }
    if (e.type !== 'radio' && e.type !== 'cmd' && e.type !== 'ask' && e.type !== 'speak') continue;
    const radio = e.type === 'radio' || (e.type === 'speak' && e.who === 'dispatch');
    const h: Heard = {
      t: e.t,
      end: e.t + (e.dur ?? 2.5),
      radio,
      pressed: e.type === 'cmd' || e.type === 'ask',
      who: e.type === 'speak' ? e.who : e.type === 'radio' ? 'dispatch' : 'officer',
      text: e.text,
      wait: e.wait ?? 0,
    };
    heard.push(h);
    last[radio ? 'radio' : 'talk'] = h;
  }
  const scene = heard.filter((h) => !h.radio);
  const written = new Set(
    (w.incident.scenes ?? []).flatMap((s) =>
      s.nodes.flatMap((n) => n.steps.flatMap((x) => ('say' in x ? [x.say].flat() : []))),
    ),
  );
  const angry = new Set<string>(LINES.agit);
  const mild = call.temper === 'calm' || call.temper === 'nervous';
  const s: TalkScore = {
    lines: scene.length,
    talkOver: 0,
    radioOver: 0,
    longLines: scene.filter((h) => h.who !== 'officer' && h.end - h.t > (written.has(h.text) ? 10 : 6))
      .length,
    worstPress: Math.max(0, ...scene.filter((h) => h.pressed).map((h) => h.wait)),
    wrongMood: mild ? scene.filter((h) => h.who === 'driver' && angry.has(h.text)).length : 0,
    grammar: scene
      .filter((h) => /[a-z]{2}[.!?] [a-z]/.test(h.text) && !/\.\.\. [a-z]/.test(h.text))
      .map((h) => h.text),
    longestQuiet: 0,
    said: scene.map((h) => `${h.who}: ${h.text}`),
  };
  heard.forEach((a, i) => {
    for (const b of heard.slice(i + 1)) {
      if (b.t >= a.end - 0.05) break;
      // On the calls with human timing people may step on the end of a line, but never drown it (dialogue/pace.ts).
      const lapped = !a.radio && PACED.includes(call.incident) && a.end - b.t <= MOST_OVER + 0.1;
      if (a.radio === b.radio) s.talkOver += lapped ? 0 : 1;
      else if (!b.pressed && !(a.who === 'officer' && !a.radio)) s.radioOver++;
    }
  });
  let end = from;
  for (const h of scene) {
    if (h.t < from) continue;
    s.longestQuiet = Math.max(s.longestQuiet, h.t - end);
    end = Math.max(end, h.end);
  }
  return s;
}
