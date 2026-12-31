import { loadLevel, IncidentSchema } from '@ci/shared';
import { createWorld, emptyInput, step } from '@ci/sim';
import * as THREE from 'three';
import { expect, test, vi } from 'vitest';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import levelJson from '../../../content/levels/route9.json';

/** Hundreds of single mugs cost 2 ms in every picture: until one is touched, the rooms are one model, and never both at once. */
test('what nobody touches is drawn as one model', async () => {
  let there = new Float32Array(7);
  const quiet = () => {};
  vi.stubGlobal('hosts', {
    limp: {
      Room: quiet, Again: quiet, Step: quiet, Cars: quiet,
      Thing: (id: number, about: Float32Array) => {
        const now = new Float32Array(14 + id * 7);
        now.set(there);
        now.set([about[0]!, about[1]!, about[2]!, 0, 0, 0, 1], 7 + id * 7);
        there = now;
      },
      Things: (to: Float32Array) => to.set(there),
    },
  }); // prettier-ignore
  const { bodies } = await import('../bridge/limp');
  const { elsewhere } = await import('../../client/src/render/elsewhere');
  const w = createWorld(
    loadLevel(levelJson),
    { ...IncidentSchema.parse(incidentJson), scenes: undefined },
    { seed: 2, driverMode: 'comply' },
  );
  bodies(() => w);
  const root = new THREE.Group();
  const mat = new THREE.MeshToonMaterial();
  for (const x of [1, 3, 90]) {
    const p = {
      kind: 'furniture',
      furniture: 'table',
      center: { x, y: 0.4, z: 1 },
      half: { x: 1, y: 0.4, z: 0.5 },
    } as never;
    elsewhere.piece!(p, root)!.add(mat, new THREE.BoxGeometry(1, 0.1, 1), x, 0.8, 1);
    elsewhere.onTop!(p, root)!.add(mat, new THREE.BoxGeometry(0.1, 0.1, 0.1), x, 0.9, 1);
  }
  await Promise.resolve();
  const drawn = () => root.children.filter((g) => g.visible && g.children.length).length;
  const eye = new THREE.PerspectiveCamera();
  const picture = () => {
    step(w, emptyInput(w));
    elsewhere.picture!(w.frames.at(-1)!, eye);
  };
  for (let i = 0; i < 5; i++) picture();
  expect(drawn()).toBe(2);
  // Somebody is run over, and a mug on the first table falls down.
  const o = w.officer;
  w.events.push({ t: w.t + 1 / 30, type: 'carHit', who: 'suspect:0', car: 'x', kind: 'hit', speed: 9, at: { ...o.pos }, dir: { x: 0, z: 1 } } as never); // prettier-ignore
  there[7 + 7 + 1]! -= 0.5;
  elsewhere.heard!({ limp: `${w.incident.id} ${w.seed}`, seat: -1, t: w.t, at: [] });
  for (let i = 0; i < 3; i++) picture();
  // The two tables close by and their mugs stand for themselves now; the far one is still one model.
  expect(drawn()).toBe(5);
  vi.unstubAllGlobals();
});
