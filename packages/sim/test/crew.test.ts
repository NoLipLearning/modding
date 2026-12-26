import { describe, expect, test } from 'vitest';
import { IncidentSchema } from '@ci/shared';
import {
  addOfficer,
  callLooks,
  createWorld,
  emptyInput,
  inPictureOrder,
  sceneChoices,
  stepAll,
  useHint,
  type World,
} from '../src/index';
import { isHeld } from '../src/driver/pull';
import { walkable } from '../src/nav';
import { placeOf } from '../src/stage';
import { CATALOG } from './content';

/** The bar fight with one to four officers (Eric, Dec 26: "test the bar fight first", "always able to play solo"). */
const BAR = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
function bar(officers: number, seed = 1): World {
  const w = createWorld(CATALOG.levels[BAR.level]!, BAR, { seed, driverMode: 'comply' });
  for (let i = 1; i < officers; i++) addOfficer(w, `P${i}`);
  return w;
}
const civ = (w: World, id: string) => w.civilians.find((c) => c.id === id)!;
const said = (w: World) => w.events.flatMap((e) => (e.type === 'speak' ? [e.text] : []));
const put = (w: World, oi: number, p: { x: number; y: number; z: number }, dx = 0, dz = 0) => {
  w.officers[oi]!.pos = { x: p.x + dx, y: p.y, z: p.z + dz };
};
type Do = (w: World, i: number) => void;
/** Officer 1 answers what is in front of him; the others are put where `each` wants them. */
function play(w: World, secs: number, each: Do = () => {}, use: number[] = [], want: string[] = []): void {
  for (let i = 0; i < secs * 30 && !w.mission.ended; i++) {
    each(w, i);
    const inputs = w.officers.map((_o, oi) => {
      const was = w.officer;
      w.officer = w.officers[oi]!;
      const open = i % 20 === oi * 4 ? sceneChoices(w) : [];
      w.officer = was;
      const pick = open.find((c) => want.includes(c.choice.label)) ?? open[0];
      return {
        ...emptyInput(w, oi),
        interact: use.includes(oi) && i % 10 === 0,
        ...(pick ? { ask: pick.id } : {}),
      };
    });
    stepAll(w, inputs);
  }
}
/** Up to the end of the fight, with officer 1 next to the one who started it, and everybody else on one of the others. */
function calm(officers: number, seed = 1): World {
  const w = bar(officers, seed);
  const men = ['driver', 'birthdayBoy', 'otherMan', 'fisherman'].slice(0, officers);
  for (let s = 0; s < 60 && (w.t < 4 || w.driver.brawl); s++)
    play(
      w,
      1,
      (x) =>
        men.forEach((id, k) => {
          if (isHeld(x, id)) return;
          put(x, k, id === 'driver' ? x.driver.pos : civ(x, id).pos, 1.1, 0);
          x.officers[k]!.yaw = Math.PI / 2;
        }),
      officers > 1 && w.driver.brawl ? men.map((_m, k) => k) : [],
    );
  expect(w.driver.brawl).toBeFalsy();
  for (let k = 0; k < officers; k++) put(w, k, w.driver.pos, 1.3, 0.8 * k);
  return w;
}

describe('a call for a crew', () => {
  test('strangers come with the third and the fourth officer, never without them', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const ids = [1, 2, 3, 4].map((n) => bar(n, seed).civilians.map((c) => c.id));
      expect(ids[1]).toEqual(ids[0]);
      expect(ids[2]).toContain('lawyer');
      expect(ids[3]!.length).toBe(ids[2]!.length + 1);
      expect(new Set(ids[3]).size).toBe(ids[3]!.length);
      // The same ones on every machine.
      expect(bar(4, seed).civilians.map((c) => c.id)).toEqual(ids[3]);
    }
  });

  test('everybody is drawn with their own looks, whoever turns up', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = bar(4, seed);
      const looks = callLooks(BAR, seed).civilians;
      const line = inPictureOrder(BAR.civilians, looks, w.civilians);
      w.civilians.forEach((c, i) => {
        expect(line.defs[i]!.id).toBe(c.id);
        expect(line.looks[i]).toBe(looks[BAR.civilians!.findIndex((d) => d.id === c.id)]);
      });
      expect(line.defs.length).toBe(BAR.civilians!.length);
    }
  });

  test('what can be found lies on open floor, not inside the furniture', () => {
    const w = bar(1);
    for (const f of BAR.crew!.finds!) {
      const at = placeOf(w, f.piece)!;
      expect(walkable(w.level, at, at), f.id).toBe(true);
    }
  });

  test('a call file that names somebody who is not there is refused', () => {
    const bad = { ...BAR, crew: { ...BAR.crew, strangers: ['nobody'] } };
    expect(IncidentSchema.safeParse(bad).success).toBe(false);
  });

  test('one officer alone can pick up the phone and the tooth and ask about them', () => {
    const w = calm(1);
    for (const id of ['lostPhone', 'tooth']) {
      put(w, 0, placeOf(w, id)!, 0.5);
      expect(useHint(w)).toContain('Pick up');
      play(w, 1, () => {}, [0]);
      expect(w.mission.flags).toContain(id);
      expect(useHint(w) ?? '').not.toContain('Pick up');
    }
    expect(w.events.filter((e) => e.type === 'found')).toHaveLength(2);
    // Each is asked about with the man it is about, once he has told his side.
    play(w, 240, (x) => {
      const nose = x.mission.flags.includes('heardHis') && x.mission.flags.includes('phoneAsked');
      put(x, 0, nose ? civ(x, 'otherMan').pos : x.driver.pos, 1.3);
    });
    expect(w.mission.flags).toEqual(expect.arrayContaining(['phoneAsked', 'toothAsked']));
    expect(w.mission.flags).not.toContain('sneaking');
  });

  test("with three, people walk out with the bar's things and an officer in the way sends them back", () => {
    const w = calm(3);
    const start = { ...civ(w, 'fisherman').pos };
    play(w, 60, (x) => {
      put(x, 0, x.driver.pos, 1.3);
      put(x, 1, x.driver.pos, 1.3, 0.8);
      const now = x.crew?.now;
      const p = now && civ(x, now.who);
      if (
        p &&
        p.state === 'walk' &&
        now.caught === undefined &&
        Math.hypot(p.pos.x - now.from.x, p.pos.z - now.from.z) > 1.2
      )
        put(x, 2, p.pos, 0.9);
      else if (!now) put(x, 2, { x: -14, y: 0, z: -33 });
    });
    expect(w.mission.flags).toContain('caughtOne');
    expect(w.mission.flags).not.toContain('gotAway');
    const lines = w.incident.crew!.sneaks!.flatMap((s) => s.caught);
    expect(said(w).filter((t) => lines.includes(t)).length).toBeGreaterThan(0);
    expect(Math.hypot(start.x - civ(w, 'fisherman').pos.x, start.z - civ(w, 'fisherman').pos.z)).toBeLessThan(
      4,
    );
  });

  test('nobody at the door: he is gone, and the bartender says so', () => {
    const w = calm(3);
    play(w, 100, (x) => {
      // All three in the far corner with the woman who wants to go.
      for (let k = 0; k < 3; k++) put(x, k, civ(x, 'patron2').pos, -0.8, 0.6 * k);
    });
    expect(w.mission.flags).toContain('gotAway');
    const gone = w.incident.crew!.sneaks!.map((s) => s.gone!.text);
    expect(said(w).some((t) => gone.includes(t))).toBe(true);
  });

  test('one gets the video while the other hears him out, and the crew has both', () => {
    const w = calm(2);
    play(w, 200, (x) => {
      const split = x.mission.flags.includes('apart');
      put(x, 0, x.driver.pos, 1.3);
      put(x, 1, split ? civ(x, 'patron').pos : x.driver.pos, 1.2, split ? 0 : 0.8);
    });
    expect(w.mission.flags).toEqual(expect.arrayContaining(['heardHis', 'video']));
  });
});
