// PREVIEW ONLY: any building of any level, by day, for the big chart of every building (docs/testing.md).
// /places.html?level=neighborhood&time=day, then `__see(x0, x1, z0, z1, h, from)` puts it in the picture: its ground
// plan, its height and the side it is seen from (n, s, e, w: north is +z, as in the level files; two letters for a corner).
// What stands between the camera and it is cut away. `__inside(x0, x1, z0, z1, corner)`: a room from one of its corners.
import * as THREE from 'three';
import { decorateLevel, loadLevel, placeBuildings, type Level } from '@ci/shared';
import { QUALITY } from '../quality';
import { buildLevelView } from '../render/levelView';
import { createRenderer } from '../render/renderer';
import { groundY } from '../render/terrain';
import { setRenderTime } from '../render/timeOfDay';

const q = new URLSearchParams(location.search);
const files = import.meta.glob('../../../../content/levels/*.json', { import: 'default', eager: true });
const levels: Record<string, Level> = {};
for (const [path, file] of Object.entries(files)) levels[/([^/]+)\.json$/.exec(path)![1]!] = loadLevel(file);
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();
const time = q.get('time') ?? 'day';
setRenderTime(time === 'own' ? null : (time as 'day' | 'dusk' | 'night'));
const level = decorateLevel(placeBuildings(levels[q.get('level') ?? 'neighborhood']!, levels));
buildLevelView(level, 8, scene);
scene.fog = null;
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 900);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.15, flash: 0, recon: false, fade: 0 };
const draw = (n: number) => {
  for (let i = 0; i < n; i++) out.render(scene, cam, post, 0.2);
};
const SIDES = { n: [0, 1], s: [0, -1], e: [1, 0], w: [-1, 0] } as const;
Object.assign(window, {
  __see(x0: number, x1: number, z0: number, z1: number, h: number, from: string, up = 0.22) {
    const c = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const y = groundY(c.x, c.z);
    const dir = new THREE.Vector3();
    [...from].forEach((s, i) => {
      const [x, z] = SIDES[s as 'n'];
      dir.x += x * (i ? 0.55 : 1);
      dir.z += z * (i ? 0.55 : 1);
    });
    dir.normalize();
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const [w, d] = [x1 - x0, z1 - z0];
    const half = (Math.abs(side.x) * w + Math.abs(side.z) * d) / 2;
    const deep = (Math.abs(dir.x) * w + Math.abs(dir.z) * d) / 2;
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const far = deep + Math.max(half / cam.aspect, h * 0.62) / tan + 1;
    c.y = y + h * 0.45;
    cam.position.copy(c).addScaledVector(dir, far);
    cam.position.y = c.y + far * up;
    cam.near = Math.max(0.05, far - deep - 5);
    cam.updateProjectionMatrix();
    cam.lookAt(c);
    draw(3);
  },
  /** A room at eye height, from one of its corners (0 to 3) to the other side. */
  __inside(x0: number, x1: number, z0: number, z1: number, corner = 0) {
    const [sx, sz] = [corner & 1 ? 1 : -1, corner & 2 ? 1 : -1];
    const [w, d] = [(x1 - x0) / 2, (z1 - z0) / 2];
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const y = groundY(cx, cz);
    cam.fov = 75;
    cam.near = 0.05;
    cam.updateProjectionMatrix();
    cam.position.set(cx + sx * Math.max(0, w - 0.45), y + 1.75, cz + sz * Math.max(0, d - 0.45));
    cam.lookAt(cx - sx * w * 0.6, y + 0.75, cz - sz * d * 0.6);
    draw(3);
    cam.fov = 30;
  },
  /** The whole level from above. */
  __above(x0: number, x1: number, z0: number, z1: number) {
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    cam.up.set(0, 0, -1);
    cam.position.set((x0 + x1) / 2, Math.max((z1 - z0) / 2, (x1 - x0) / 2 / cam.aspect) / tan, (z0 + z1) / 2);
    cam.near = 5;
    cam.updateProjectionMatrix();
    cam.lookAt((x0 + x1) / 2, 0, (z0 + z1) / 2);
    draw(3);
    cam.up.set(0, 1, 0);
  },
  __level: level,
});
setTimeout(() => {
  document.title = 'ready';
}, 1500); // the street props load
