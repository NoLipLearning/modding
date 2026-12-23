import * as THREE from 'three';
import { dogMotion, type Want } from '../render/k9Motion';
import { k9Patch, readDog } from '../render/dogView';
import { toonUnique } from '../render/style';
import { bakePup } from './k9Bake';
import { pupStage } from './k9Stage';
/** Films the young shepherd: `window.frame(i)` draws frame i at 60 a second (frames must be asked for in order). */
const q = new URLSearchParams(location.search),
  FPS = 60;
const { R, S, cam } = pupStage(document.body, innerWidth, innerHeight, 1);
const made = bakePup(+(q.get('res') ?? 0.0105));
(window as unknown as { baked: () => string }).baked = () => {
  let s = '';
  for (const b of made) s += String.fromCharCode(b);
  return btoa(s);
};
const model = readDog(made.buffer as ArrayBuffer);
console.log(JSON.stringify(model.head.parts), made.length);
const dog = dogMotion(model.head.joints, model.head.size);
const coat = toonUnique({ raw: true, smooth: true, vertexColors: true });
const line = new THREE.MeshBasicMaterial({ color: 0x141a2e, side: THREE.BackSide });
line.onBeforeCompile = (m) => {
  m.vertexShader = m.vertexShader.replace(
    '#include <project_vertex>',
    `vec3 lineN = objectNormal;
#ifdef USE_SKINNING
lineN = (skinMatrix * vec4(objectNormal, 0.)).xyz;
#endif
#include <project_vertex>
mvPosition.xyz += normalize(normalMatrix * lineN) * 0.0024; gl_Position = projectionMatrix * mvPosition;`,
  );
};
const patch = new THREE.MeshLambertMaterial({ map: k9Patch() });
model.geos.forEach((g, i) => {
  for (const m of i ? [patch] : [coat, line]) {
    const o = new THREE.SkinnedMesh(g, m);
    o.castShadow = m === coat;
    o.frustumCulled = false;
    dog.body.add(o);
    o.bind(dog.skeleton, new THREE.Matrix4());
  }
});
S.add(dog.root);
const mat = new THREE.MeshBasicMaterial({ color: 0x8fb53d });
for (let i = -6; i < 90; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 8).rotateX(-Math.PI / 2), mat);
  m.position.set(i * 0.5, 0.001, 0);
  S.add(m);
}
const key = S.children.find(
    (o) => (o as THREE.DirectionalLight).isDirectionalLight,
  ) as THREE.DirectionalLight,
  off = key.position.clone();
S.add(key.target);
type Beat = [number, Want, number?];
const beats: Beat[] = [
  [0, { move: 'stand', look: -0.55, happy: 0.4 }],
  [0.9, { move: 'stand', look: 0.35, happy: 0.4 }],
  [1.7, { move: 'walk' }],
  [4.7, { move: 'trot', happy: 0.3 }],
  [7.3, { move: 'run', happy: 0.1 }],
  [10.3, { move: 'trot', happy: 0.3 }],
  [11.5, { move: 'walk' }],
  [12.6, { move: 'walk', sniff: true, happy: 0.6 }, -0.38],
  [15.2, { move: 'stand', sniff: true, happy: 0.8 }, -0.38],
  [16.1, { move: 'stand', happy: 0.7, lookUp: 0.3 }],
  [16.8, { move: 'stand', sit: true, happy: 0.6, look: 0.1 }],
  [18.6, { move: 'stand', sit: true, tilt: 1, happy: 0.4 }],
  [20, { move: 'stand', sit: true, tilt: -0.9, happy: 0.5 }],
  [21.3, { move: 'stand', happy: 1 }],
  [22.2, { move: 'stand', bow: true, happy: 1 }],
  [24, { move: 'stand', happy: 0.9, lookUp: 0.3 }],
  [25, { move: 'stand', happy: 0.9 }],
];
let n = -1,
  yaw = Math.PI / 2,
  x = 0,
  z = 0,
  cx = 0,
  cz = 0;
const still = q.get('act') ? (JSON.parse(q.get('act')!) as Want) : null;
const advance = () => {
  n++;
  const t = n / FPS,
    b = beats.filter((e) => e[0] <= t).at(-1)!;
  const turn = still ? 0 : (b[2] ?? 0);
  yaw += (turn * dog.motion.speed * 2.4) / FPS;
  const d = dog.step(1 / FPS, still ?? { ...b[1], turn });
  x += Math.sin(yaw) * d;
  z += Math.cos(yaw) * d;
  const k = 1 - Math.exp(-7 / FPS);
  cx += (x + dog.motion.speed * 0.12 - cx) * k;
  cz += (z - cz) * k;
};
const draw = () => {
  dog.root.position.set(x, 0, z);
  dog.root.rotation.y = still ? +(q.get('yaw') ?? 1.57) : yaw;
  const D = 2.7;
  cam.position.set(cx + 0.5, 0.72, cz + D);
  cam.lookAt(cx, 0.3, cz);
  cam.fov = 24;
  cam.updateProjectionMatrix();
  key.position.copy(off).add(dog.root.position);
  key.target.position.copy(dog.root.position);
  R.render(S, cam);
};
(window as unknown as { frame: (i: number) => string }).frame = (i) => {
  while (n < i) advance();
  draw();
  return R.domElement.toDataURL('image/jpeg', 0.93);
};
/** Where every joint is in the world on each frame, to measure sliding feet and jerks. */
(window as unknown as { track: (to: number) => Record<string, number[][]> }).track = (to) => {
  const out: Record<string, number[][]> = {},
    v = new THREE.Vector3();
  while (n < to) {
    advance();
    dog.root.position.set(x, 0, z);
    dog.root.rotation.y = yaw;
    dog.root.updateMatrixWorld(true);
    for (const [k, b] of Object.entries(dog.bone)) (out[k] ??= []).push(b.getWorldPosition(v).toArray());
    (out.down ??= []).push(dog.motion.down.map(Number));
  }
  return out;
};
document.title = 'ready';
