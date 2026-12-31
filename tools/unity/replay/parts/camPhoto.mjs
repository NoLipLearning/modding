import * as THREE from 'three';
import { pinned, put } from '../kit.mjs';
import { everything, jumble, written } from '../camTown.mjs';
import { photoTools } from '../../../../packages/client/src/photo.ts';
pinned('client/src/photo.ts');

const v = ({ x, y, z }) => ({ x, y, z });
const at = (x, y, z) => ({ x, y, z });
const lens = (c) => ({ pos: v(c.position), turn: (({ x, y, z, w }) => ({ x, y, z, w }))(c.quaternion), fov: c.fov, aspect: c.aspect, near: c.near, far: c.far }); // prettier-ignore
const real = globalThis.setTimeout;
const met = { tiles: 0, named: 0, still: 0 };

/** The hands: some already hidden, one that is on two layers, a lamp that has to stay. */
function hands() {
  const cam = new THREE.PerspectiveCamera(74, 1.5, 0.05, 300);
  const box = () => new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
  const [arm, tool, away, both] = [box(), box(), box(), box()];
  away.layers.set(3);
  both.layers.enable(2);
  arm.add(tool, new THREE.PointLight());
  cam.add(arm, away, both);
  cam.position.set(1, 1.5, 2);
  cam.rotation.set(0.1, 0.4, 0, 'YXZ');
  cam.updateMatrixWorld(true);
  return cam;
}

/** A renderer that writes down what it is asked. `spots`: which part of the picture is how bright in which take. */
async function run(name, scene, calls, spots = []) {
  const log = [];
  const camera = hands();
  const masks = () => everything(camera).map((o) => o.layers.mask);
  let takes = 0;
  let seen;
  const gl = {
    setRenderTarget: (rt) => rt === null && log.push(['done']),
    render: (s, cam) => (seen = lens(cam)),
    readRenderTargetPixels(rt, x, y, w, h, buf) {
      const n = takes++ % 5;
      log.push(['take', w, h, seen, masks()]);
      buf.fill(THREE.DataUtils.toHalfFloat(0.25));
      for (const s of spots) {
        if (!s.in.includes(n)) continue;
        for (let j = s.y; j < s.y + s.h; j++) for (let i = s.x; i < s.x + s.w; i++) buf.fill(THREE.DataUtils.toHalfFloat(s.value), (j * w + i) * 4, (j * w + i) * 4 + 3); // prettier-ignore
      }
    },
  };
  const renderer = {
    gl,
    exposure: 0.7,
    set blind(on) {
      log.push(['blind', on]);
    },
    resetExposure() {
      log.push(['reset']);
      this.exposure = 1.6;
    },
    render(s, cam, look, dt) {
      this.exposure += 0.125;
      log.push(['render', lens(cam), look, dt, masks()]);
    },
  };
  globalThis.setTimeout = (go, ms) => (log.push(['wait', ms]), go(), 0);
  const tree = written(scene);
  const hand = written(camera);
  const tools = photoTools(renderer, { scene, camera });
  const out = [];
  for (const [what, ...args] of calls) {
    const got = await tools[what](...args);
    out.push(what === 'clearView' ? args[0].indexOf(got) : got ? { ...got, tiles: got.tiles.map((t) => ({ ...t })) } : null); // prettier-ignore
    if (what === 'flicker') {
      met.tiles += got.tiles.length;
      met.named += got.tiles.filter((t) => t.what.length).length;
      if (got.still) met.still++;
    }
    log.push([what, renderer.exposure, masks()]);
  }
  globalThis.setTimeout = real;
  put(name, { scene: tree, hands: hand, bodycam: lens(camera), calls, spots }, { out, log });
}

for (const seed of [5, 77, 4242]) {
  const root = jumble(seed, true);
  const scene = new THREE.Scene();
  scene.add(root);
  scene.updateMatrixWorld(true);
  const view = (i, fov) => ({ from: at(Math.sin(i) * (6 + i), 1 + i * 0.2, Math.cos(i) * (6 + i)), at: at(Math.sin(i * 2), 1, i % 3), ...(fov ? { fov } : {}) }); // prettier-ignore
  const views = [];
  for (let i = 0; i < 40; i++)
    views.push(['clearView', [...Array(1 + (i % 5)).keys()].map((k) => view(i * 1.3 + k * 2))]);
  await run(`clear views ${seed}`, scene, views);
  // Patches of every size on and across the tiles, some of them equally bad, one in the test's own noise.
  const spots = [
    { in: [2], x: 900, y: 500, w: 20, h: 3, value: 0.5 },
    { in: [3, 4], x: 240, y: 240, w: 24, h: 12, value: 1 },
    { in: [3], x: 480, y: 264, w: 12, h: 6, value: 0.125 },
    { in: [4], x: 487, y: 270, w: 30, h: 30, value: 0.5 },
    { in: [3], x: 100, y: 100, w: 300, h: 1, value: 1 },
    { in: [4], x: 600, y: 90, w: 40, h: 40, value: 0.28125 },
    { in: [3], x: 601, y: 301, w: 40, h: 40, value: 0.3125 },
    { in: [1], x: 0, y: 528, w: 12, h: 12, value: 0.75 },
    ...[...Array(9).keys()].map((i) => ({
      in: [3 + (i % 2)],
      x: 60 + i * 90,
      y: 30 + i * 55,
      w: 9,
      h: 7 + (i % 3),
      value: 0,
    })),
  ];
  await run(`flicker ${seed}`, scene, [['flicker', view(2.2)], ['flicker', view(4, 35), 0.004], ['flicker', { from: at(0, 40, 0), at: at(0, 0, 0) }]], spots); // prettier-ignore
}
const empty = new THREE.Scene();
await run('pictures', empty, [
  ['photo', { from: at(1, 2, 3), at: at(4, 1, -3) }],
  ['photo', { from: at(1, 2, 3), at: at(1, 2, 3), fov: 20 }, 1],
  ['blind', true], ['shoot', { from: at(0, 5, 0), at: at(0, 0, 0), fov: 90 }, 0.25], ['blind', false],
  ['settle'], ['settle', { from: at(-9, 2, 1), at: at(0, 1, 0) }], ['photo', { from: at(1, 2, 3), at: at(4, 1, -3) }, 0],
  ['clearView', [{ from: at(3, 1, 0), at: at(0, 1, 0) }]], ['flicker', { from: at(3, 1, 0), at: at(0, 1, 0) }],
]); // prettier-ignore
console.log('met: ' + JSON.stringify(met));
