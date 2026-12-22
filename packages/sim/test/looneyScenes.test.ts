import { describe, expect, it } from 'vitest';
import { sceneExits, type Incident, type SceneScript } from '@ci/shared';
import {
  createShift,
  createWorld,
  emptyInput,
  endMission,
  pendingCall,
  sceneChoices,
  scenePlaying,
  shiftWorld,
  step,
  stepShift,
  type World,
} from '../src/index';
import { CATALOG } from './content';

/** The passers-by who bring a conversation, and the scene some people in cuffs share. */
const PEOPLE = ['conspiracyUncle', 'nosyNeighbor', 'tourist', 'detector', 'podcaster'];
const call = (id: string): Incident => CATALOG.incidents.find((i) => i.id === id)!;
const sceneOf = (inc: Incident, id: string) => inc.scenes!.find((s) => s.id === id)!;

/** A call where this passer-by has turned up, with only their scene. */
function meet(who: string, seed = 1, time: 'day' | 'night' = 'night'): World {
  const bar = call('bar-fight');
  const inc: Incident = {
    ...bar,
    civilians: bar.civilians!.map((c) => {
      if (c.id !== who) return c;
      const { chance: _c, ...always } = c;
      return always;
    }),
    scenes: [sceneOf(bar, who)],
  };
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply', time });
  stand(w, who);
  return w;
}
function stand(w: World, who: string, off = 1.5): void {
  const c = w.civilians.find((x) => x.id === who)!;
  expect(c, who).toBeTruthy();
  w.officer.pos = { x: c.pos.x + off, y: c.pos.y, z: c.pos.z };
}
const tick = (w: World, o = {}) => step(w, { ...emptyInput(w), yaw: w.officer.yaw, ...o });
const how = (w: World) => w.scene!.done[0]?.how;
const lines = (w: World, civ: string) =>
  w.events.flatMap((e) => (e.type === 'speak' && e.civ === civ ? [e.text] : []));

/** Every choice at the scene's one fork, and silence (-1). */
const picks = (s: SceneScript) => [-1, ...s.nodes.find((n) => n.fork)!.fork!.choices.map((_, i) => i)];

describe('looney conversations', () => {
  for (const who of PEOPLE)
    it(`${who}: every choice plays to the end, whichever way it opens`, () => {
      const s = sceneOf(call('bar-fight'), who);
      const heard = new Set<string>();
      for (const seed of [1, 2, 3, 4])
        for (const p of picks(s)) {
          const w = meet(who, seed);
          for (let i = 0; i < 30 * 150 && !how(w); i++) {
            stand(w, who);
            const open = sceneChoices(w);
            tick(w, p >= 0 && open.length ? { ask: open[p]!.id } : {});
          }
          expect(how(w), `${who} seed ${seed} choice ${p}`).toBe('over');
          lines(w, who).forEach((t) => heard.add(t));
        }
      const all = s.nodes.flatMap((n) =>
        n.steps.flatMap((st) => ('say' in st && st.who === who ? [st.say].flat() : [])),
      );
      expect(all.filter((t) => !heard.has(t))).toEqual([]);
      expect(sceneExits(s.nodes[0]!).length).toBeGreaterThan(0);
    });

  for (const who of PEOPLE)
    it(`${who}: a drawn gun stops it, and walking off gets an answer`, () => {
      const s = sceneOf(call('bar-fight'), who);
      const start = () => {
        const w = meet(who);
        for (let i = 0; i < 30 * 20 && !scenePlaying(w); i++) {
          stand(w, who);
          tick(w);
        }
        expect(scenePlaying(w)).toBe(true);
        return w;
      };
      const w = start();
      for (let i = 0; i < 30 * 8; i++) tick(w, { weapon: 1 });
      expect(how(w)).toBe('broken');
      expect(lines(w, who)).toContain(s.broken!.gun![0]);
      const v = start();
      for (let i = 0; i < 30 * 8; i++) {
        stand(v, who, 10.5);
        tick(v);
      }
      expect(lines(v, who)).toContain(s.away!.lines[0]);
      expect(how(v)).toBeUndefined();
    });

  it('the tourist only asks about the moon at night', () => {
    const w = meet('tourist', 1, 'day');
    for (let i = 0; i < 30 * 15; i++) {
      stand(w, 'tourist');
      tick(w);
    }
    expect(scenePlaying(w) || !!how(w)).toBe(false);
  });

  it('nobody brings one to a call about someone in real trouble', () => {
    for (const id of ['person-in-crisis', 'welfare-check', 'slumped-driver'])
      for (const s of call(id).scenes ?? []) expect([...PEOPLE, 'cell'], id).not.toContain(s.id);
    // Nor to an armed standoff.
    for (const id of ['barricaded-man', 'gas-station-armed', 'domestic-3b'])
      for (const s of call(id).scenes ?? []) expect(PEOPLE, id).not.toContain(s.id);
    // The funny calls built on the crisis call keep their passers-by.
    for (const id of ['end-of-the-pier', 'park-streaker'])
      expect(call(id).scenes!.map((s) => s.id)).toContain('conspiracyUncle');
  });

  describe('the cell', () => {
    const CELL = ['shoplifter', 'alley-prowler', 'drunk-disorderly', 'bar-fight'];
    /** The main suspect in cuffs, next to the officer. */
    const cuffed = (id: string, o: { played?: string[]; shot?: boolean; type?: string } = {}) => {
      const base = call(id);
      const inc = { ...base, scenes: base.scenes!.filter((s) => s.id === 'cell') };
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed: 3,
        driverMode: 'comply',
        ...(o.played ? { scenesPlayed: o.played } : {}),
        ...(o.type ? { personality: o.type } : {}),
      });
      w.driver.state = 'cuffed';
      w.driver.slump = undefined as never;
      if (o.shot) w.events.push({ t: 0, type: 'shot', by: 'officer' } as never);
      return w;
    };
    const go = (w: World, seconds: number, pick = 0) => {
      for (let i = 0; i < 30 * seconds && !how(w); i++) {
        w.officer.pos = { x: w.driver.pos.x + 1.2, y: w.driver.pos.y, z: w.driver.pos.z };
        const open = sceneChoices(w);
        tick(w, open.length && pick >= 0 ? { ask: open[pick]!.id } : {});
      }
      return w;
    };
    for (const id of CELL)
      it(`${id}: he asks, and every answer plays to the end`, () => {
        const s = sceneOf(call(id), 'cell');
        for (const p of s.nodes.some((n) => n.fork) ? picks(s) : [0])
          expect(how(go(cuffed(id), 90, p)), `choice ${p}`).toBe('over');
      });
    it('the chief driver has it, and no other driver does', () => {
      expect(how(go(cuffed('traffic-stop', { type: 'chief' }), 60))).toBe('over');
      expect(how(go(cuffed('traffic-stop', { type: 'stoner' }), 15))).toBeUndefined();
    });
    it('is not said after a shooting, or twice in a shift', () => {
      expect(how(go(cuffed('shoplifter', { shot: true }), 15))).toBeUndefined();
      expect(how(go(cuffed('shoplifter', { played: ['cell'] }), 15))).toBeUndefined();
    });
    it('a shift remembers it from one call to the next', () => {
      const s = createShift(CATALOG.levels.neighborhood!, {
        seed: 4,
        incidents: [call('bar-fight'), call('shoplifter'), call('alley-prowler')],
        length: 900,
        time: 'night',
      });
      const idle = () => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
      const arrive = () => {
        for (let i = 0; i < 30 * 200 && !pendingCall(s); i++) stepShift(s, idle());
        const c = pendingCall(s)!;
        stepShift(
          s,
          idle().map((x) => ({ ...x, answer: true })),
        );
        s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
        stepShift(s, idle());
        expect(c.state).toBe('onScene');
        return shiftWorld(s);
      };
      const w = arrive();
      const cell = w.incident.scenes!.findIndex((x) => x.id === 'cell');
      w.scene!.done.push({ i: cell, how: 'over' });
      endMission(w, 0, 'Test over.');
      for (let i = 0; i < 30; i++) stepShift(s, idle());
      expect(s.scenesPlayed).toEqual(['cell']);
      expect(arrive().opts.scenesPlayed).toEqual(['cell']);
    });
  });
});
