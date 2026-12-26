import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, type SimEvent } from '@ci/shared';
import { createWorld, emptyInput, step } from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { shotgunRing } from '../src/hud/crosshair';
import { createPelletStreaks } from '../src/render/pelletStreaks';
import { H } from '../src/render/renderer';

/** Dec 26, report 563: "is there spread on the shotgun". There was, and nothing on the screen said so. */
const armed = () => {
  const w = createWorld(loadLevel(levelJson), IncidentSchema.parse(incidentJson), {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
  });
  w.officer.longGun = { id: 'shotgun', mag: 6, spare: 12, loadAt: 0 };
  w.officer.weapon = 4;
  return w;
};
type Shot = Extract<SimEvent, { type: 'shot' }>;
const pull = (seedWait = 0): Shot => {
  const w = armed();
  for (let i = 0; i < 30 + seedWait; i++) step(w, { ...emptyInput(w), aim: true });
  step(w, { ...emptyInput(w), aim: true, fire: true });
  return w.events.find((e): e is Shot => e.type === 'shot')!;
};

describe('the shotgun shows its spread', () => {
  test('the ring on the screen is as wide as the pellets go', () => {
    const w = armed();
    const lens = { fov: 70, fx: 0 };
    const ring = shotgunRing(w, lens);
    let widest = 0;
    for (let n = 0; n < 12; n++) {
      const e = pull(n);
      const dirs = [e.dir, ...e.pellets!.map((p) => p.dir)];
      expect(dirs).toHaveLength(8);
      const mid = dirs
        .reduce<THREE.Vector3>((s, d) => s.add(new THREE.Vector3(d.x, d.y, d.z)), new THREE.Vector3())
        .normalize();
      for (const d of dirs) {
        const off = mid.angleTo(new THREE.Vector3(d.x, d.y, d.z));
        widest = Math.max(widest, (Math.tan(off) / Math.tan((lens.fov * Math.PI) / 360) / 2) * H);
      }
    }
    // (The middle is worked out from eight pellets, so it is a little off.)
    expect(widest).toBeGreaterThan(ring * 0.8);
    expect(widest).toBeLessThan(ring * 1.6);
    w.officer.longGun = { ...w.officer.longGun!, id: 'rifle' };
    expect(shotgunRing(w, lens)).toBe(0);
  });

  test('every pellet is drawn on its way, and the pool is empty again after it', () => {
    const s = createPelletStreaks(new THREE.Scene());
    for (let n = 0; n < 40; n++) {
      s.shot(pull());
      expect(s.count()).toBe(8);
      for (let i = 0; i < 40; i++) s.update(1 / 60);
      expect(s.count()).toBe(0);
    }
  });
});
