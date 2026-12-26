import type { SimEvent } from '@ci/shared';

/**
 * Where everybody's eyes are, moment to moment. The sim says who somebody is with (the person talking,
 * or something a scene wants looked at); this adds what people do with their eyes meanwhile: glance at
 * the one they are talking about, look up when they are talked about, check how the others take it,
 * and look towards a bang. Only drawn, never fed back: worked out from the clock and the lines, so a
 * replay looks the same as the call did.
 */
export type Person = {
  x: number;
  z: number;
  /** How high their eyes are. */
  y: number;
  side: 'officer' | 'suspect' | 'other';
  sex?: 'm' | 'f';
  /** Dead or out cold: may be looked at, looks at nobody. */
  out?: boolean;
  /** Pointing a gun. */
  armed?: boolean;
  /** Which way an officer's gun points. */
  aim?: number;
};
export type Look = {
  x: number;
  z: number;
  y?: number;
  /** How far the head goes along with the eyes: 1 turns to face them, less is a glance. */
  head: number;
  /** The person it is, if it is one. */
  who?: string;
  /** Worth breaking off anything for. */
  now?: boolean;
};
type Talk = {
  key: string;
  from: number;
  until: number;
  text: string;
  names: { at: number; who: Name }[];
  /** Whoever spoke before them, and when that ended: who they are answering. */
  to?: { key: string; until: number };
};
type Name = 'm' | 'f' | 'any' | 'officer';

/** Who `who` is on the page: s0 the suspect, s1 the next, c:id a bystander, o0 an officer. */
export const speakerKey = (e: SimEvent): string | undefined => {
  if (e.type === 'ask' || e.type === 'cmd') return `o${e.oi ?? 0}`;
  if (e.type === 'yell') return `f${e.man}`;
  if (e.type !== 'speak' && e.type !== 'cutOff') return;
  return e.who === 'officer'
    ? `o${e.oi ?? 0}`
    : e.who === 'driver'
      ? `s${e.si ?? 0}`
      : e.who === 'civilian'
        ? `c:${e.civ ?? ''}`
        : e.who === 'medic'
          ? 'm'
          : undefined;
};

const NAMES: [RegExp, Name][] = [
  [/\b(he|him|his|he's|he'd|this guy|that guy|this man|that man|this idiot)\b/gi, 'm'],
  [/\b(she|her|hers|she's|she'd|this woman|that woman|this lady|that lady)\b/gi, 'f'],
  [/\b(they|them|these two|those two|you two)\b/gi, 'any'],
  [/\bofficers?\b/gi, 'officer'],
];
/** The words of a line that somebody present may be meant by, and when each is said (0 to 1). */
export function namesIn(text: string): { at: number; who: Name }[] {
  const all = NAMES.flatMap(([re, who]) =>
    [...text.matchAll(re)].map((m) => ({ at: m.index / Math.max(1, text.length), who })),
  );
  return all.sort((a, b) => a.at - b.at);
}

/** A steady number from 0 to 1 for one person and one stretch of time. */
const chance = (seed: number, n: number) => {
  let h = Math.imul(seed + 1, 0x9e3779b1) ^ Math.imul(n + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Too far away to be with somebody. */
const NEAR = 9;
/** As far as heads and eyes follow anybody (life.ts), and as far as a shot turns heads. */
const REACH = 14;
const HEARD = 40;
/** How long a glance at the person being talked about lasts, and how far apart two of them are. */
const GLANCE = 0.8;
const APART = 1.9;
const BANG = 1.5;
const HOLD = 0.4;
/** After the last word: how long people stay with whoever said it. */
const STAY = 2.5;
/** An answer comes within this long of what it answers. */
const ANSWERS = 8;
/** With nothing being said: how often they look at the officer, and at each other (the rest of the time, about them). */
const AT_OFFICER = 0.45;
const AT_OTHERS = 0.4;
/** How near an officer's gun has to point to hold their eyes while somebody else talks. */
const AT_ME = 0.4;

export function createAttention() {
  let people = new Map<string, Person>();
  let talk: Talk | undefined;
  /** Shooting: when it began (heads turn once, not at every shot), the last shot, and where from since when. */
  let bang: { t: number; last: number; x: number; z: number; moved: number } | undefined;
  /** The latest moment asked about: a jump back means the replay was wound back. */
  let clock = 0;
  /** Which officer each person is with, so they don't flick between two standing side by side. */
  const withOfficer = new Map<string, string>();
  const withGun = new Map<string, string>();

  const far = (a: Person, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
  const at = (p: Person, head: number): Look => {
    let who: string | undefined;
    for (const [k, x] of people) if (x === p) who = k;
    return { x: p.x, z: p.z, y: p.y, head, ...(who ? { who } : {}) };
  };
  /** What each person is looking at and since when: no look is shorter than it takes to see it. */
  const held = new Map<string, { look: Look; since: number }>();
  function nearest(key: string, ok: (p: Person, k: string) => boolean): string | undefined {
    const me = people.get(key)!;
    let best: string | undefined;
    let d = NEAR;
    for (const [k, p] of people) {
      if (k === key || p.out || !ok(p, k)) continue;
      const m = far(me, p);
      if (m < d) [best, d] = [k, m];
    }
    return best;
  }
  function officerFor(key: string): string | undefined {
    const me = people.get(key)!;
    // Whoever is talking to them, else whoever is nearest, with a metre's grace for the one they had.
    const had = withOfficer.get(key);
    let best: string | undefined;
    let d = REACH;
    for (const [k, p] of people) {
      if (p.side !== 'officer' || p.out || k === key) continue;
      const m = far(me, p) - (k === had ? 1 : 0);
      if (m < d) [best, d] = [k, m];
    }
    if (best) withOfficer.set(key, best);
    return best;
  }
  /** The drawn gun they watch: the nearest, with a metre's grace for the one they had. */
  function gunFor(key: string): string | undefined {
    const me = people.get(key)!;
    const threat = (p: Person) => !!p.armed && !p.out && p.side !== me.side;
    let gun = nearest(key, threat);
    const had = withGun.get(key);
    const was = had && people.get(had);
    if (gun && was && threat(was) && far(me, was) < far(me, people.get(gun)!) + 1) gun = had;
    if (gun) withGun.set(key, gun);
    else withGun.delete(key);
    return gun;
  }
  /** Towards the shooting: a far shot becomes a spot the same way, near enough for a neck to turn to. */
  function towards(me: Person, to: { x: number; z: number }): Look {
    const k = Math.min(1, NEAR / Math.max(0.01, far(me, to)));
    return { x: me.x + (to.x - me.x) * k, z: me.z + (to.z - me.z) * k, head: 1, now: true };
  }
  /** After winding back, what they were at later says nothing about now. */
  function wound(t: number) {
    if (t < clock - 0.5) {
      withOfficer.clear();
      withGun.clear();
      held.clear();
    }
    clock = t;
  }
  /** No look is shorter than it takes to see it, unless something worth breaking off for turns up. */
  function hold(key: string, t: number, look: Look | null): Look | null {
    const was = held.get(key);
    const same = was && look && was.look.who === look.who && (look.who || was.look.x === look.x);
    if (was && look && !same && !look.now && t >= was.since && t < was.since + HOLD) {
      const p = was.look.who && people.get(was.look.who);
      if (p && !p.out) return at(p, was.look.head);
    }
    if (!look) held.delete(key);
    else if (!same || t < was.since) held.set(key, { look, since: t });
    return look;
  }
  /** Who a word means, when `key` says it. */
  function meant(key: string, who: Name): string | undefined {
    // They walked off (or were taken away) with the line still in the air.
    if (!people.has(key)) return;
    if (who === 'officer') return officerFor(key);
    return nearest(key, (p) => p.side !== 'officer' && (who === 'any' || p.sex === who));
  }
  /** The person `line`'s speaker is glancing at now, for a word he has just said. */
  function pointedAt(line: Talk, t: number, hold: number): string | undefined {
    const len = line.until - line.from;
    let last = -9;
    for (const n of line.names) {
      const when = line.from + n.at * len;
      if (when - last < APART) continue;
      last = when;
      // The eyes get there just before the word does.
      if (t >= when - 0.12 && t < when + hold) return meant(line.key, n.who);
    }
    return;
  }

  /** Near enough to somebody else's line, and their head has had time to come round. */
  function canHear(me: Person, line: Talk, t: number): boolean {
    const p = people.get(line.key);
    return !!p && !p.out && t >= line.from && far(me, p) < REACH;
  }
  /** An officer's gun, pointed well past `me`. */
  const elsewhere = (gun: Person, me: Person): boolean => {
    if (gun.side !== 'officer' || gun.aim === undefined) return false;
    const a = Math.atan2(me.x - gun.x, me.z - gun.z) - gun.aim;
    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > AT_ME;
  };
  /** Nothing is being said: a while at the officer, a while at somebody else, a while at nothing much. */
  function about(key: string, t: number, seed: number, officer: string | undefined): Look | null {
    const me = people.get(key)!;
    const every = 2.6 + 1.4 * chance(seed, 2);
    const n = Math.floor(t / every + chance(seed, 4));
    const dice = chance(seed, n + 11);
    const you = officer ? people.get(officer) : undefined;
    const others = [...people].filter(
      ([k, x]) => k !== key && x.side !== 'officer' && !x.out && far(me, x) < 7,
    );
    if (you && dice < AT_OFFICER) return at(you, 1);
    const pick = others[Math.floor(chance(seed, n + 29) * others.length)];
    if (pick && dice < AT_OFFICER + AT_OTHERS) return at(pick[1], 0.8);
    if (!you) return pick ? at(pick[1], 0.8) : null;
    // Alone with the officer, most of the time it is still the officer.
    if (!pick && dice < 0.7) return at(you, 1);
    // Off to one side of them, at eye height.
    const way =
      Math.atan2(you.x - me.x, you.z - me.z) +
      ((dice * 1000) % 1 < 0.5 ? -1 : 1) * (0.5 + 0.5 * chance(seed, n + 47));
    return { x: me.x + Math.sin(way) * 5, z: me.z + Math.cos(way) * 5, y: me.y - 0.25, head: 0.7 };
  }
  function choose(
    key: string,
    t: number,
    seed: number,
    given?: Look | { x: number; z: number } | null,
    attends = false,
  ) {
    const me = people.get(key);
    if (given === null || !me || me.out) return null;
    if (given && !attends) {
      // Something a scene wants looked at. If it is a person, their eyes.
      for (const p of people.values())
        if (p !== me && far(p, given) < 0.35) return { ...at(p, 1), now: true };
      return { x: given.x, z: given.z, head: 1, now: true };
    }
    // Everybody looks round at a bang, not all at once.
    const late = 0.14 + 0.2 * chance(seed, 1);
    if (bang && t > bang.t + late && t < bang.last + BANG && far(me, bang) > 0.8 && far(me, bang) < HEARD)
      return towards(me, bang);

    let main: string | undefined;
    if (given) main = nearest(key, (p) => far(p, given) < 0.6);
    const line = talk && t >= talk.from - 0.15 && t < talk.until + STAY ? talk : undefined;
    // With two officers there: the one who is talking.
    const boss = line && people.get(line.key);
    if (!main && boss?.side === 'officer' && far(me, boss) < REACH) withOfficer.set(key, (main = line!.key));
    // Somebody else is talking: at them, and the one talking at whoever they answer. Never just at the officer.
    if (!main && line && line.key !== key) main = canHear(me, line, t - late) ? line.key : undefined;
    if (!main && line?.key === key && line.to && line.from - line.to.until < ANSWERS) {
      const p = people.get(line.to.key);
      if (p && !p.out && p.side !== 'officer' && far(me, p) < NEAR) main = line.to.key;
    }
    const listens = !!main;
    main ??= officerFor(key);
    const gun = gunFor(key);
    // Nobody takes their eyes off a gun that is out, but an officer's that points at somebody else can wait.
    if (gun && !(listens && line && t < line.until && elsewhere(people.get(gun)!, me)))
      return { ...at(people.get(gun)!, 1), now: true };
    const to = main ? people.get(main) : undefined;
    const glanceAt = (k: string | undefined, head = 0.55) =>
      k && k !== key && k !== main && people.has(k) ? at(people.get(k)!, head) : undefined;
    const stay = to ? at(to, 1) : null;

    if (line?.key === key) {
      // Talking: at whoever they talk about on the word, and once in a long line at how it is going down.
      if (t > line.until + 0.9 && !listens) return about(key, t, seed, main);
      const g = glanceAt(t < line.until ? pointedAt(line, t, GLANCE) : undefined, 0.7);
      if (g) return g;
      const len = line.until - line.from;
      const p = t - line.from - len * (0.55 + 0.2 * chance(seed, Math.round(line.from * 10)));
      if (len > 3.2 && p > 0 && p < 0.6)
        return glanceAt(nearest(key, (x, k) => k !== main && x.side !== 'officer')) ?? stay;
      return stay;
    }
    if (line) {
      // Talked about: up go the eyes, to the one who said it.
      if (pointedAt(line, t - late, 1.3) === key) return at(people.get(line.key) ?? to ?? me, 1);
      // Somebody else is being talked about: a look to see how they take it.
      const them = glanceAt(pointedAt(line, t - late - 0.25, 0.9));
      if (them && chance(seed, Math.round(line.from * 10) + 3) < 0.7) return them;
    }
    if (!line) return about(key, t, seed, main);
    // Now and then, a look round at the others.
    const every = 3.6 + 1.6 * chance(seed, 2);
    const n = Math.floor(t / every + chance(seed, 4));
    const p = (t / every + chance(seed, 4) - n) * every;
    if (p < 0.7 && chance(seed, n + 11) < 0.75) {
      const others = [...people].filter(([k, x]) => k !== key && k !== main && !x.out && far(me, x) < 7);
      const pick = others[Math.floor(chance(seed, n + 29) * others.length)];
      if (pick) return at(pick[1], 0.55);
    }
    return stay;
  }

  return {
    clear() {
      talk = bang = undefined;
      withOfficer.clear();
      withGun.clear();
      held.clear();
      clock = 0;
    },
    note(e: SimEvent) {
      const from = e.type === 'shot' ? e.from : e.type === 'hordeShot' ? people.get(`c:${e.id}`) : undefined;
      if (from) {
        const { x, z } = from;
        if (!bang || e.t < bang.last || e.t > bang.last + BANG)
          bang = { t: e.t, last: e.t, x, z, moved: e.t };
        else {
          bang.last = e.t;
          // Two people shooting at each other: heads go from one to the other, not at every shot.
          if (e.t > bang.moved + 1) Object.assign(bang, { x, z, moved: e.t });
        }
      }
      const key = speakerKey(e);
      if (!key) return;
      if (e.type === 'cutOff') {
        // The sim doesn't say which suspect was cut off; only one of them talks at a time.
        if (talk && (talk.key === key || (e.who === 'driver' && talk.key[0] === 's')))
          talk.until = Math.min(talk.until, e.t);
      } else if (e.type === 'speak' || e.type === 'ask' || e.type === 'cmd' || e.type === 'yell') {
        // `t` is when it is really said; `wait` is how long it had waited by then.
        const from = e.t;
        const until = from + (e.dur ?? Math.max(0.8, (e.type === 'yell' ? 12 : e.text.length) * 0.06));
        const text = e.type === 'yell' ? (e.words ?? '') : e.text;
        const to = talk && talk.key !== key ? { key: talk.key, until: talk.until } : talk?.to;
        talk = { key, from, until, text, names: namesIn(text), ...(to ? { to } : {}) };
      }
    },
    /** Everybody there, once a picture, before anybody is asked where they look. */
    see(all: Map<string, Person>) {
      people = all;
    },
    /**
     * Where `key` looks at `t`. `given`: what the sim has them looking at (left out: the officer; null:
     * nothing). `attends`: it is only who they are listening to, so they may glance away from it.
     */
    look(
      key: string,
      t: number,
      seed: number,
      given?: { x: number; z: number } | null,
      attends = false,
    ): Look | null {
      wound(t);
      return hold(key, t, choose(key, t, seed, given, attends));
    },
    /** Whoever else is talking near `key`, for somebody busy watching something (a firefighter, the fire). */
    hears(key: string, t: number, seed: number): Look | null {
      const me = people.get(key);
      if (!me || me.out || !talk || talk.key === key || t >= talk.until + 0.6) return null;
      return canHear(me, talk, t - 0.14 - 0.2 * chance(seed, 1)) ? at(people.get(talk.key)!, 1) : null;
    },
    /** Somebody walking by: a look at whoever is talking or shouting, then back to where they are going. */
    passing(key: string, t: number, seed: number): Look | null {
      const me = people.get(key);
      wound(t);
      if (!me || me.out) return null;
      const loud = bang && t > bang.t + 0.2 && t < bang.last + 4 ? bang : undefined;
      if (loud && far(me, loud) < HEARD) return hold(key, t, towards(me, loud));
      const line = talk && t >= talk.from + 0.3 && t < talk.until + 0.5 ? people.get(talk.key) : undefined;
      if (line && line !== me && far(me, line) < 8) return hold(key, t, at(line, 0.8));
      const near = officerFor(key);
      if (!near || far(me, people.get(near)!) > 5) return hold(key, t, null);
      return hold(key, t, (t / 2.6 + chance(seed, 5)) % 1 < 0.6 ? at(people.get(near)!, 0.7) : null);
    },
  };
}
export type Attention = ReturnType<typeof createAttention>;
