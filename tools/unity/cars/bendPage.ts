/** See bend.mjs: the ambulance and the fire engine hit in front, behind and in the side, bent by dents.ts and by C#. */
import '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import { AMBULANCE_HALF, ENGINE_HALF } from '@ci/sim';
import { crumpled, crumples } from '../../../packages/unity/bridge/crumple';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';
import { buildAmbulance } from '../../../packages/client/src/render/ambulance';
import { dentCar } from '../../../packages/client/src/render/dents';
import { buildFireEngine } from '../../../packages/client/src/render/fireEngine';

declare const now: () => number;
declare const rest: (ms: number) => void;
crumples();
const sharp = elsewhere.dent;

const shapes = (o: THREE.Object3D) => {
  const out: THREE.BufferGeometry[] = [];
  o.traverse((x) => (x as THREE.Mesh).isMesh && out.push((x as THREE.Mesh).geometry));
  return out;
};
/** The furthest any number of the two shapes is apart, or what is wrong. */
function apart(a: THREE.BufferGeometry, b: THREE.BufferGeometry): Record<string, number> | string {
  const names = Object.keys(a.attributes).sort();
  if (names.join() !== Object.keys(b.attributes).sort().join()) return 'other lists';
  if (a.index?.count !== b.index?.count) return 'other triangles';
  const most: Record<string, number> = {};
  for (const n of names) {
    const [p, q] = [a.getAttribute(n), b.getAttribute(n)];
    if (p.count !== q.count) return `${p.count} corners, ${q.count} in C#`;
    for (let i = 0; i < p.count; i++)
      for (let c = 0; c < p.itemSize; c++)
        most[n] = Math.max(most[n] ?? 0, Math.abs(p.getComponent(i, c) - q.getComponent(i, c)));
  }
  return most;
}

(globalThis as { look?: () => string }).look = () => {
  let said = '';
  const kinds = [
    ['ambulance', buildAmbulance, AMBULANCE_HALF],
    ['fire engine', buildFireEngine, ENGINE_HALF],
  ] as const;
  for (const [name, make, half] of kinds) {
    const crashes = [
      [{ x: 0.2, z: half.z, deep: 0.7 }],
      [{ x: -0.4, z: -half.z, deep: 0.5 }],
      [{ x: half.x, z: -0.6, deep: 0.8 }],
      [{ x: -half.x, z: 0.9, deep: 0.4 }, { x: 0.5, z: half.z, deep: 1 }], // prettier-ignore
    ];
    const [ts, start, end]: number[][] = [[], [], []];
    const most: Record<string, number> = {};
    let [corners, bad] = [0, ''];
    // Three times over: an engine that has just begun is slow.
    for (let round = 0; round < 3; round++) {
      const [a, b] = [make(new THREE.Group()).group, make(new THREE.Group()).group];
      for (const hits of crashes) {
        const time = (to: number[], what: () => void) => {
          const from = now();
          what();
          to.push(now() - from);
        };
        const before = shapes(a);
        elsewhere.dent = undefined;
        time(ts, () => dentCar(a, hits, half));
        // In C#: what the picture waits for, at the crash and four pictures later.
        elsewhere.dent = sharp;
        time(start, () => dentCar(b, hits, half));
        rest(67);
        time(end, () => crumpled(true));
        const [p, q] = [shapes(a), shapes(b)];
        if (p.every((g, i) => g === before[i])) bad = 'nothing was bent';
        p.forEach((g, i) => {
          if ((g === before[i]) !== (q[i] === shapesOf.get(b)?.[i]) && shapesOf.has(b))
            bad = 'other shapes bent';
          const d = apart(g, q[i]!);
          if (typeof d === 'string') bad = d;
          else for (const n in d) most[n] = Math.max(most[n] ?? 0, d[n]!);
          corners = Math.max(corners, g.getAttribute('position').count);
        });
        shapesOf.set(b, q);
      }
    }
    if (!bad && !(most.position! < 1e-5 && most.normal! < 1e-3)) bad = 'too far apart';
    const ms = (l: number[]) => l.map((x) => x.toFixed(1)).join(' ');
    said += `${name}: ${bad ? `DIFFERENT: ${bad}` : 'the same'} (${JSON.stringify(most)}), ${corners} corners at most\n`;
    said += `  dents.ts                    ${ms(ts)} ms\n  Crumple.cs, at the crash    ${ms(start)} ms\n`;
    said += `  Crumple.cs, putting it on   ${ms(end)} ms\n`;
  }
  return said;
};
const shapesOf = new Map<THREE.Object3D, THREE.BufferGeometry[]>();
