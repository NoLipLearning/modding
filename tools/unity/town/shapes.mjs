/* global URL */
// The basic shapes, three.js' own against ours: node tools/unity/town/shapes.mjs
import { execFileSync } from 'node:child_process';
import { URL } from 'node:url';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
const V = (x, y) => new T.Vector2(x, y);
const star = new T.Shape([V(0, 0), V(2, 0.2), V(1.5, 1.5), V(0.2, 1)]);
star.holes.push(new T.Path().absarc(1, 0.7, 0.3, 0, Math.PI * 2, false));
const bend = new T.Shape().moveTo(0, 0).lineTo(1, 0).quadraticCurveTo(1.5, 0.5, 1, 1).bezierCurveTo(0.8, 1.4, 0.3, 1.4, 0, 1);
bend.closePath();
const oval = new T.Shape();
oval.absellipse(0, 0, 0.86, 1, Math.PI, 0, true);
const wire = new T.CatmullRomCurve3([[0, 0, 0], [1, 0.4, 0], [1.2, 1, 0.8], [0, 2, 1]].map((p) => new T.Vector3(...p)));
const ring = new T.CatmullRomCurve3(wire.points, true);
const all = [
  new T.BoxGeometry(1, 2, 3), new T.BoxGeometry(1, 2, 3, 2, 3, 4), new T.PlaneGeometry(2, 3, 3, 2),
  new T.CylinderGeometry(0.5, 1, 2, 7), new T.CylinderGeometry(0.5, 1, 2, 9, 3, true, 0.3, 2), new T.ConeGeometry(1, 2, 6, 2),
  new T.SphereGeometry(1, 9, 7), new T.SphereGeometry(2, 8, 5, 0.1, 3, 0.2, 1), new T.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  new T.TorusGeometry(1, 0.2, 6, 12), new T.TorusGeometry(1, 0.2, 6, 12, Math.PI), new T.CircleGeometry(1, 9), new T.CircleGeometry(2, 9, 0.2, 2),
  new T.RingGeometry(0.4, 1, 9, 2), new T.LatheGeometry([V(0, 0), V(1, 0.2), V(0.6, 1), V(0, 1.2)], 8), new T.CapsuleGeometry(0.3, 1, 4, 8),
  new T.IcosahedronGeometry(1), new T.IcosahedronGeometry(1.5, 2), new T.DodecahedronGeometry(1), new T.DodecahedronGeometry(1, 1),
  new T.TetrahedronGeometry(1), new T.OctahedronGeometry(1, 1), new T.TubeGeometry(wire, 12, 0.1, 6), new T.TubeGeometry(ring, 12, 0.1, 6, true),
  new T.ShapeGeometry(star), new T.ShapeGeometry(bend, 5), new T.ShapeGeometry(oval, 8),
  new T.ExtrudeGeometry(star, { depth: 0.3, bevelEnabled: false }), new T.ExtrudeGeometry(bend, { depth: 1, bevelThickness: 0.1, bevelSize: 0.05, bevelSegments: 2, curveSegments: 6 }),
  new T.BoxGeometry(1, 2, 3).toNonIndexed().rotateX(0.4).rotateY(1).scale(1, 2, 0.5).translate(1, 2, 3),
  new RoundedBoxGeometry(1, 2, 3, 1, 0.2), new RoundedBoxGeometry(0.4, 0.3, 0.2, 3, 0.5),
];
const numbers = (g) => [...(g.index?.array ?? []), ...['position', 'normal', 'uv'].flatMap((k) => [...g.attributes[k].array])];
const mine = execFileSync('dotnet', ['run', '--project', new URL('.', import.meta.url).pathname, 'shapes'], { maxBuffer: 1 << 28 }).toString().trim().split('\n');
let bad = 0;
all.forEach((g, i) => {
  const a = numbers(g), b = (mine[i] ?? '').split(' ').map(Number);
  let worst = a.length === b.length ? 0 : Infinity;
  if (!worst) a.forEach((v, k) => (worst = Math.max(worst, Math.abs(v - b[k]))));
  if (!(worst < 1e-6)) { bad++; console.log('WRONG', i, g.type, a.length, b.length, worst, a.findIndex((v, k) => Math.abs(v - b[k]) > 1e-6)); }
});
console.log(`${all.length - bad} of ${all.length} shapes are the same`);
process.exit(bad ? 1 : 0);
