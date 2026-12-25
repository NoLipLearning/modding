import type { SimEvent } from '@ci/shared';
import { createWorld, emptyInput, fireWho, HANDLER, isAsk, medicWho, quickLines, step } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { speakerKey } from '../src/render/gaze';
import { createWorldViews } from '../src/views';

/**
 * Eric, Dec 24: "make sure the eyes look at other npcs who are talking and dont just follow player the
 * whole time". Whole calls, drawn as the game draws them, and which way every head really points.
 */
beforeAll(() => {
  const ctx = new Proxy(
    {},
    { get: () => () => ({ addColorStop() {}, data: [], width: 1 }), set: () => true },
  );
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx }),
  });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no models here')));
});
afterAll(() => vi.unstubAllGlobals());

/** Pictures in which a free head pointed nearer the one talking, or nearer the officer; and the same for silence. */
type Seen = { speaker: number; officer: number; quietOfficer: number; quiet: number };
const calls = new Map<string, Record<string, Seen>>();
const call = (id: string) => {
  if (!calls.has(id)) calls.set(id, watchCall(id, 3, 60));
  return calls.get(id)!;
};
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

function watchCall(id: string, seed: number, seconds: number): Record<string, Seen> {
  const incident = CATALOG.incidents.find((i) => i.id === id)!;
  const level = CATALOG.levels[incident.level]!;
  const w = createWorld(level, incident, { seed, driverMode: 'comply' });
  const views = createWorldViews(level, 1);
  views.setCivilians(incident.civilians);
  views.setExtras(w.extras.map(() => undefined));
  views.setSpeechScene(id, seed);
  w.officer.hp = 1e6;
  const seen: Record<string, Seen> = {};
  let events = 0;
  let quietSince = 0;
  let line: { key: string; from: number; until: number } | undefined;
  const dir = new THREE.Vector3();
  for (let n = 0; n < seconds * 30 && !w.mission.ended; n++) {
    const f = w.floor;
    if ((f.now.talk && f.now.talk.until > w.t) || f.waiting.some((x) => x.lane === 'talk')) quietSince = w.t;
    const say = w.t - quietSince >= 3 ? quickLines(w)[0] : undefined;
    if (say) quietSince = w.t;
    step(w, {
      ...emptyInput(w),
      yaw: Math.atan2(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z),
      pitch: 0,
      ...(say ? (isAsk(say) ? { ask: say.slice(4) } : { command: say }) : {}),
    });
    for (; events < w.events.length; events++) {
      const e = w.events[events] as SimEvent;
      views.officerAct(e);
      const key = e.type === 'yell' ? `f${e.man}` : speakerKey(e);
      if (!key) continue;
      if (e.type === 'cutOff') line = undefined;
      else line = { key, from: e.t, until: e.t + ('dur' in e && e.dur ? e.dur : 1.5) };
    }
    const frame = w.frames.at(-1)!;
    views.applyFrame(frame);
    // Everybody there, by the names the lines use.
    const all: {
      key: string;
      x: number;
      z: number;
      free: boolean;
      id: Parameters<typeof views.bodyHit>[0];
    }[] = [];
    const civ = (id: string) => ({ kind: 'civilian', id }) as never;
    [frame.driver, ...(frame.extras ?? [])].forEach((d, i) =>
      all.push({
        key: `s${i}`,
        ...d.pos,
        free: !d.ragdoll && !d.gunOut && !d.knifeOut && !d.phoneOut && !d.inCar && d.pose[0]! > 0.6 && (d.gaze === undefined || !!d.attends), // prettier-ignore
        id: { kind: 'driver', si: i } as never,
      }),
    );
    frame.civilians?.forEach((c, i) => {
      const id = incident.civilians![i]!.id;
      if (!c.gone) all.push({ key: `c:${id}`, ...c.pos, free: !c.body && !c.phone && c.pose[0]! > 0.6 && (c.gaze === undefined || !!c.attends), id: civ(id) }); // prettier-ignore
    });
    frame.ems?.medics.forEach((m, i) => all.push({ key: i ? `m${i}` : 'm', ...m.pos, free: !m.body && !m.down && Math.abs(m.pose[6]!) < 0.3, id: civ(medicWho(i)) })); // prettier-ignore
    if (frame.k9) all.push({ key: 'h', ...frame.k9.handler.pos, free: !frame.k9.handler.down, id: civ(HANDLER) }); // prettier-ignore
    frame.fireCrew?.men.forEach((m) => all.push({ key: `f${m.i}`, x: m.x, z: m.z, free: m.act === 'stand', id: civ(fireWho(m.i)) })); // prettier-ignore
    const o = frame.officer.pos;
    const talking = line && w.t > line.from + 1.1 && w.t < line.until ? line : undefined;
    const by = talking && all.find((p) => p.key === talking.key);
    const quiet = !line || w.t > line.until + 3.5;
    for (const p of all) {
      const neck = p.free && views.bodyHit(p.id)?.pivots.neck;
      if (!neck) continue;
      const s = (seen[p.key] ??= { speaker: 0, officer: 0, quietOfficer: 0, quiet: 0 });
      neck.updateWorldMatrix(true, false);
      dir.set(0, 0, 1).transformDirection(neck.matrixWorld);
      const head = Math.atan2(dir.x, dir.z);
      const off = (q: { x: number; z: number }) => Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - head));
      if (quiet) {
        s.quiet++;
        if (off(o) < 0.35) s.quietOfficer++;
      }
      if (!by || by === p || Math.hypot(by.x - p.x, by.z - p.z) > 9 || Math.hypot(o.x - p.x, o.z - p.z) > 14) continue; // prettier-ignore
      // The two in nearly the same direction: nothing to tell apart.
      if (Math.abs(wrap(Math.atan2(by.x - p.x, by.z - p.z) - Math.atan2(o.x - p.x, o.z - p.z))) < 0.7)
        continue;
      if (off(by) < off(o)) s.speaker++;
      else s.officer++;
    }
  }
  return seen;
}

describe('eyes in a whole call', () => {
  // The sister and the neighbours stood with their backs to whoever was talking and watched the officer.
  it.each([
    ['checkout-time', 'c:sister'],
    ['motel-noise', 'c:neighbor'],
    ['motel-noise', 'c:mom'],
    ['pump-dispute', 'c:coworker'],
  ])('%s: %s looks at whoever is talking', (id, who) => {
    const s = call(id)[who]!;
    expect(s.speaker + s.officer).toBeGreaterThan(60);
    expect(s.speaker / (s.speaker + s.officer)).toBeGreaterThan(0.75);
  });

  it('do not stay on the officer when nobody is talking', () => {
    const all = ['checkout-time', 'motel-noise', 'pump-dispute'].flatMap((id) => Object.values(call(id)));
    const quiet = all.reduce((n, s) => n + s.quiet, 0);
    expect(quiet).toBeGreaterThan(200);
    expect(all.reduce((n, s) => n + s.quietOfficer, 0) / quiet).toBeLessThan(0.65);
  });
});
