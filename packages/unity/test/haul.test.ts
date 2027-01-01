import { IncidentSchema, loadLevel } from '@ci/shared';
import { addOfficer, createWorld, emptyInput, isHeld, stepAll, type World } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import incidentJson from '../../../content/incidents/bar-fight.json';
import { holds } from '../../client/src/render/holds';
import { createHumanView } from '../../client/src/render/humanView';
import { frameAt } from '../../client/src/video/frames';
import type { HaulHost } from '../bridge/haul';

const levels = import.meta.glob('../../../content/levels/*.json', { eager: true, import: 'default' });
const incident = IncidentSchema.parse(incidentJson);
const level = loadLevel(levels[`../../../content/levels/${incident.level}.json`] as never);

const clean = () => {
  for (const k of Object.keys(holds) as (keyof typeof holds)[]) delete holds[k];
};
afterAll(() => {
  vi.unstubAllGlobals();
  clean();
});
beforeEach(() => {
  vi.resetModules();
  clean();
});

/** Two officers each haul a man out by the real rules, watched at `pictures` a second. */
async function watched(men: string[], pictures: number, swap = false) {
  const asked: string[] = [];
  const grip: HaulHost = {
    HaulClear() {},
    Haul(...a) {
      const to = a.pop() as Float32Array;
      asked.push(['haul', ...a].join(' '));
      to.fill(0);
      to[0] = to[11] = a[2] ? 1 : 0;
      to[1] = (a[5] as number) < 0 ? -1 : 1;
    },
  };
  vi.stubGlobal('hosts', { grip });
  const { haul, hauling } = await import('../bridge/haul');
  const { holds: h } = await import('../../client/src/render/holds');
  let w: World = createWorld(level, incident, { seed: 1, driverMode: 'comply' });
  addOfficer(w, 'P1');
  haul(() => w);
  const scene = new THREE.Scene();
  const views = men.map((_, i) => createHumanView('driver', scene, i));
  const at = (id: string) => (id === 'driver' ? w.driver : w.civilians.find((c) => c.id === id)!);
  const was = new Set<string>();
  let next = 0;
  let shown = 0;
  for (let n = 0; n < 150; n++) {
    men.forEach((id, oi) => {
      const [p, o] = [at(id).pos, w.officers[oi]!];
      if (!isHeld(w, id)) Object.assign(o.pos, { x: p.x + 0.9, z: p.z });
      else was.add(id);
      o.yaw = Math.atan2(o.pos.x - p.x, o.pos.z - p.z);
    });
    stepAll(
      w,
      w.officers.map((_, oi) => ({ ...emptyInput(w, oi), interact: n > 30 && n % 10 === 0 })),
    );
    if (swap && n === 60) w = { ...w };
    const { frames } = w;
    if (frames.length < 2) continue;
    const [a, b] = [frames.at(-2)!.t, frames.at(-1)!.t];
    for (next = Math.max(next, a); next <= b + 1e-9; next += 1 / pictures) {
      const f = frameAt(frames, next)!;
      men.forEach((id, i) => {
        const { pos, yaw } = at(id);
        views[i]!.root.position.set(pos.x, 0, pos.z);
        views[i]!.root.rotation.set(0, yaw, 0);
        if (id === 'driver') h.body!(0, views[i]!, f, true, false);
        else h.bystander!(id, views[i]!, f, true);
      });
      for (const x of hauling()) if (x.out[0]) shown++;
    }
  }
  return { asked, was, shown, w };
}

test.each([[['driver', 'birthdayBoy']], [['otherMan', 'fisherman']], [['roadWorker', 'driver']]])(
  '%s are hauled off the same for everybody who watches',
  async (men) => {
    const one = await watched(men, 30);
    expect(one.was.size).toBeGreaterThan(0);
    expect(one.shown).toBeGreaterThan(5);
    for (const other of [await watched(men, 60), await watched(men, 125), await watched(men, 60, true)])
      expect(other.asked).toEqual(one.asked);
  },
);
