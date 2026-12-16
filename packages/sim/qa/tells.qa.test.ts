import { describe, expect, test } from 'vitest';
import { IncidentSchema, buildCatalog, loadLevel, type SimEvent } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import stopJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, emptyInput, step, isFinished, type World } from '../src/index';
import { hordeCivilians } from '../src/horde';
import { mainSuspect } from '../src/suspects';
import { contentFolder } from '../test/content';

/**
 * Plan 16 N3: danger tells. Every hit, shot or stab by a person is preceded by a `tell` event from the
 * same person, 0.5 to 1.0 s earlier (a tick of slack on each side), so the officer always gets a warning.
 */
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const MIN = 0.45;
const MAX = 1.05;

type Attack = { t: number; what: string; who: 'driver' | 'civilian'; civ?: string; si?: number };

/** Every attack in the events, as who did it. */
function attacks(events: readonly SimEvent[]): Attack[] {
  const out: Attack[] = [];
  for (const e of events) {
    if (e.type === 'shot' && e.by === 'driver') out.push({ t: e.t, what: 'shot', who: 'driver', si: e.si });
    else if (e.type === 'stab') out.push({ t: e.t, what: 'stab', who: 'driver', si: e.si });
    else if (e.type === 'punch' && e.by === 'driver' && e.phase === 'land')
      out.push(
        e.from
          ? { t: e.t, what: 'punch', who: 'civilian', civ: e.from }
          : { t: e.t, what: 'punch', who: 'driver', si: e.si },
      );
    else if (e.type === 'hordeShot') out.push({ t: e.t, what: 'hordeShot', who: 'civilian', civ: e.id });
  }
  return out;
}

/** The attacks with no tell 0.5 to 1.0 s before them. */
function untold(events: readonly SimEvent[], seed: number, label: string): string[] {
  const tells = events.filter((e): e is Extract<SimEvent, { type: 'tell' }> => e.type === 'tell');
  const bad: string[] = [];
  for (const a of attacks(events)) {
    const ok = tells.some(
      (t) =>
        t.who === a.who &&
        (a.who === 'driver' ? (t.si ?? 0) === (a.si ?? 0) : t.civ === a.civ) &&
        a.t - t.t >= MIN &&
        a.t - t.t <= MAX,
    );
    if (!ok) bad.push(`${label} seed ${seed}: ${a.what} at ${a.t.toFixed(2)} s had no tell ${MIN} to ${MAX} s before`);
  }
  return bad;
}

const ROUTE9 = loadLevel(route9Json);
const STOP = IncidentSchema.parse(stopJson);

describe('danger tells', () => {
  test('about 30 hostile calls and stops: every shot, stab and landed fist has a tell 0.5 to 1.0 s before', () => {
    const bad: string[] = [];
    let attacked = 0;
    let told = 0;
    // Twelve traffic stops that turn ugly (armed, knife or fists, by the seed), then calls known to turn violent.
    const fast = [
      'slumped-driver',
      'person-in-crisis',
      'drunk-disorderly',
      'pump-dispute',
      'evidence-return',
      'grill-incident',
      'unit-13',
      'gas-station-armed',
      'domestic-3b',
      'barricaded-man',
      'bar-fight',
      'alley-prowler',
      'shoplifter',
      'noise-complaint',
      'hedge-feud',
      'end-of-the-pier',
      'bake-sale',
      'welfare-check',
    ];
    for (let n = 0; n < 30; n++) {
      const stop = n < 12;
      const incident = stop ? STOP : catalog.incidents.find((i) => i.id === fast[n - 12])!;
      const level = stop ? ROUTE9 : catalog.levels[incident.level]!;
      const seed = 4100 + n;
      const w: World = createWorld(level, incident, { seed, driverMode: 'fight', twists: 'random' });
      if (stop) {
        w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
        w.driver.exitAt = 0;
      }
      let beat = false;
      // A sitting duck: the officer cannot die and stays a few steps from the suspect, so he keeps trying.
      for (let i = 0; i < 30 * (stop ? 14 : 8) && !isFinished(w); i++) {
        w.officer.hp = 1e9;
        const s = mainSuspect(w);
        const o = w.officer;
        if (!stop && i % 30 === 0) {
          const dx = o.pos.x - s.pos.x;
          const dz = o.pos.z - s.pos.z;
          const h = Math.hypot(dx, dz) || 1;
          if (h > 3) o.pos = { x: s.pos.x + (dx / h) * 1.6, y: s.pos.y, z: s.pos.z + (dz / h) * 1.6 };
        }
        // Every other stop, he reaches for a weapon as soon as he is out of the car.
        if (stop && !beat && n % 2 === 0 && w.driver.state === 'standing') {
          w.driver.beatAt = w.t;
          beat = true;
        }
        step(w, { ...emptyInput(w), yaw: Math.atan2(-(s.pos.x - o.pos.x), -(s.pos.z - o.pos.z)) });
      }
      const a = attacks(w.events);
      attacked += a.length;
      told += w.events.filter((e) => e.type === 'tell').length;
      bad.push(...untold(w.events, seed, incident.id));
    }
    // The run must have actually seen fighting, or it proves nothing.
    expect(attacked).toBeGreaterThan(20);
    expect(bad).toEqual([]);
  }, 60_000);

  test('a horde round: every rioter blow and shot has a tell 0.5 to 1.0 s before', () => {
    const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w: World = createWorld(catalog.levels[incident.level]!, incident, {
      seed: 7,
      driverMode: 'comply',
      horde: true,
    });
    for (let i = 0; i < 30 * 40; i++) {
      w.officer.hp = 1e9;
      step(w, emptyInput(w));
    }
    expect(attacks(w.events).length).toBeGreaterThan(3);
    expect(untold(w.events, 7, 'horde')).toEqual([]);
  }, 60_000);
});
