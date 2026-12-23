// PREVIEW ONLY: the places of "Third Time Today". /hillside.html?eye=x,y,z&look=x,y,z (eye: metres above the ground)
// &who=lobby|road|clinic|window|slope puts him there; &who=turn stands him front, side and back in the gown and without it. &fov=degrees
import * as THREE from 'three';
import { decorateLevel, loadLevel } from '@ci/shared';
import { posed } from '@ci/sim';
import levelFile from '../../../../content/levels/hillside.json';
import { QUALITY } from '../quality';
import { createHumanView, type HumanColors } from '../render/humanView';
import { buildLevelView } from '../render/levelView';
import { createRenderer } from '../render/renderer';
import { groundY } from '../render/terrain';
import { setRenderTime } from '../render/timeOfDay';

const q = new URLSearchParams(location.search);
const nums = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();
setRenderTime(q.get('time') === 'day' ? 'day' : null);
buildLevelView(decorateLevel(loadLevel(levelFile)), 8, scene);
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 75), innerWidth / innerHeight, 0.05, 400);
const [ex, ey, ez] = nums('eye', '8,1.5,6');
const [lx, ly, lz] = nums('look', '4,1,-6');
cam.position.set(ex, ey + groundY(ex, ez), ez);
cam.lookAt(lx, ly + groundY(lx, lz), lz);
/** Him: a big, tired man in a pale tee. The gown goes over it; his boots come off at the library. */
const HIM: HumanColors = {
  skin: 0xd3a184,
  top: 0xb4c6cc,
  bottom: 0x3b4150,
  hair: 0x5d5852,
  sex: 'm',
  build: 'stocky',
  outfit: 'tee',
  hairdo: 'short',
  old: true,
  barefoot: true,
};
const GOWN = ['gown', 'gownTop', 'wristband'];
const BARE = ['bare', 'wristband'];
type Pose = Parameters<typeof posed>[0];
type Him = { x: number; z: number; yaw: number; wear: string[]; body?: Pose };
const HIMS: Record<string, Him[]> = {
  lobby: [{ x: -100, z: 2.3, yaw: Math.PI / 2, wear: ['bootL', 'bootR'], body: { body: 'lie' } }],
  road: [{ x: -200, z: -2.8, yaw: Math.PI, wear: ['bootL', 'bootR'], body: { body: 'sit', h: 0.45 } }],
  clinic: [{ x: 113, z: -5.35, yaw: 0, wear: GOWN, body: { body: 'sitFloor' } }],
  window: [{ x: 2.8, z: -3, yaw: Math.PI, wear: BARE, body: { hold: 'tableLeg' } }],
  slope: [{ x: 7, z: -3.2, yaw: 0.35, wear: BARE }],
  turn: [0, 1, 2, 3, 4, 5].map((i) => ({
    x: 107.4 + i * 1.15,
    z: 0.5,
    yaw: [0, Math.PI / 2, Math.PI][i % 3]!,
    wear: i < 3 ? GOWN : BARE,
    ...(i < 3 ? {} : { body: { hold: 'tableLeg' } }),
  })),
};
const people = (HIMS[q.get('who') ?? ''] ?? []).map((p) => {
  const h = createHumanView(HIM, scene);
  h.root.position.set(p.x, groundY(p.x, p.z), p.z);
  h.root.rotation.y = p.yaw;
  h.applyPose(posed(p.body ?? {}, 0.5));
  h.gun.visible = h.phone.visible = h.knife.visible = false;
  h.carry.hold(p.body?.hold);
  h.carry.wear(p.wear);
  h.setBare(p.wear.includes('bare'));
  return h;
});
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.3, flash: 0, recon: false, fade: 0 };
let n = 0;
const frame = (): void => {
  for (const h of people) h.update(100 + n / 30);
  out.render(scene, cam, post, 0.2);
  if (++n < 6) setTimeout(frame, 30);
  else document.title = 'ready';
};
frame();
