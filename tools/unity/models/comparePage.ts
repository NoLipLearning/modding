/** What compare.mjs runs in Unity's JavaScript engine: every vehicle through the real bridge, beside the browser's own. */
import type * as THREE from 'three';
import { ambulanceParts, backDoor, cabDoor } from '../../../packages/client/src/render/ambulanceShape';
import { GURNEY_PARTS } from '../../../packages/client/src/render/ambulance';
import { shapesOf, type Axle, type Shapes } from '../../../packages/client/src/render/carKit';
import { carGeometry, type CarType } from '../../../packages/client/src/render/carShapes';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';
import { engineParts } from '../../../packages/client/src/render/fireEngineShape';
import { vehicles } from '../../../packages/unity/bridge/vehicles';

const g = globalThis as unknown as { hosts?: { vehicles?: unknown; Names?: () => string }; said?: string };
vehicles();
const theirs = elsewhere.vehicle;
elsewhere.vehicle = undefined;
const said: string[] = [];
let shapes = 0;
let corners = 0;
let wrong = 0;
const most = [0, 0, 0];
const tell = (s: string) => {
  wrong++;
  said.push(s);
};
const names = (s: Shapes) => [...Object.keys(s.parts), ...s.axles.map((a) => `axle ${a.key}`)].join();
const left = new Set(g.hosts?.vehicles ? (g.hosts.Names?.() ?? '').split('\n') : []);

function check(name: string, parts: Record<string, THREE.BufferGeometry>, axles: Axle[] = []): void {
  const t = theirs?.(name);
  if (!t) return tell(`${name}: not in C#`);
  left.delete(name);
  if (names({ parts, axles }) !== names(t))
    tell(`${name}: other parts\n  TypeScript ${names({ parts, axles })}\n  C#         ${names(t)}`);
  axles.forEach((a, i) => {
    if (!(Math.abs(t.axles[i]!.r - a.r) + Math.abs(t.axles[i]!.z - a.z) < 1e-6))
      tell(`${name}: axle ${a.key}`);
  });
  for (const [key, geo] of Object.entries(parts)) {
    if (!t.parts[key]) continue;
    shapes++;
    corners += geo.getAttribute('position').count;
    ['position', 'normal', 'uv'].forEach((what, w) => {
      const { array: a, itemSize } = geo.getAttribute(what);
      const b = t.parts[key]!.getAttribute(what).array;
      if (a.length !== b.length)
        return tell(`${name}/${key}: ${b.length / itemSize} corners, not ${a.length / itemSize}`);
      let off = 0;
      let first = -1;
      for (let i = 0; i < a.length; i++) {
        const d = Math.abs(a[i]! - b[i]!);
        if (!(d <= 1e-5) && first < 0) first = i;
        off = Math.max(off, d);
      }
      most[w] = Math.max(most[w]!, off);
      if (first >= 0)
        tell(`${name}/${key}: ${what} off by ${off}, first at corner ${Math.floor(first / itemSize)}`);
    });
  }
}
const all = (name: string, s: Shapes) => check(name, s.parts, s.axles);

for (const type of ['sedan', 'hatch', 'pickup', 'workTruck', 'patrolSuv'] satisfies CarType[])
  for (const police of [false, true]) {
    const name = `${type}${police ? ' police' : ''}`;
    const c = carGeometry(type, police);
    check(`car ${name}`, c.body, c.axles);
    check(`door ${name}`, c.door);
    if (c.rearDoor && !police) check('rear door patrolSuv', c.rearDoor);
  }
all('ambulance', shapesOf('', ambulanceParts));
for (const s of [1, -1] as const) {
  all(
    `ambulance back ${s}`,
    shapesOf('', (k) => backDoor(k, s)),
  );
  all(
    `ambulance cab ${s}`,
    shapesOf('', (k) => cabDoor(k, s)),
  );
}
all('fire engine', shapesOf('', engineParts));
for (const [name, draw] of Object.entries(GURNEY_PARTS)) all(`gurney ${name}`, shapesOf('', draw));
for (const name of left) tell(`${name}: only in C#`);
said.push(`${shapes} shapes, ${corners} corners; the most any is off: place ${most[0]}, normal ${most[1]}, picture ${most[2]}`); // prettier-ignore
said.push(wrong ? `${wrong} wrong` : 'All the same.');
g.said = said.join('\n');
