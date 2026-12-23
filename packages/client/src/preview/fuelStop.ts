// PREVIEW ONLY: the petrol station of "Ten Dollars of Regular" (content/levels/last-chance.json),
// through the game's own bodycam picture. /fuel-stop.html?eye=x,y,z&look=x,y,z&fov=74&moved=1&gate=1&fire=1
import { decorateLevel, loadLevel } from '@ci/shared';
import * as THREE from 'three';
import raw from '../../../../content/levels/last-chance.json';
import { QUALITY } from '../quality';
import { buildCar, type CarParams } from '../render/car';
import { buildLevelView } from '../render/levelView';
import { createRenderer } from '../render/renderer';
import { buildSet } from '../render/setKit';
import { setRenderTime } from '../render/timeOfDay';

const q = new URLSearchParams(location.search);
const nums = (k: string, d: string) => (q.get(k) ?? d).split(',').map(Number) as [number, number, number];
const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();
setRenderTime('day');
const level = loadLevel(raw);
buildLevelView(decorateLevel({ ...level, sites: [] }), 8, scene);
const z = q.get('moved') ? 10 : 0;
const truck = level.sites?.[0]?.adds?.props?.find((p) => p.id === 'sedan');
buildCar({ x: 0, y: 0, z }, truck!.params as unknown as CarParams, scene);
const stand = (model: string, x: number, at: number) => {
  const v = buildSet(model, {});
  if (!v) return;
  v.group.position.set(x, 0, at);
  scene.add(v.group);
};
if (q.get('gate')) stand('tailgateDown', 0, z - 2.42);
if (q.get('fire')) stand('nozzleDown', 1.45, -1.3);
if (q.get('fire')) stand('phoneAndWallet', 1.7, -2.3);

let draws = 0;
scene.traverse((o) => void ((o as THREE.Mesh).geometry && draws++));
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 74), 16 / 9, 0.05, 600);
cam.position.set(...nums('eye', '-.6,1.25,-9'));
cam.lookAt(...nums('look', '1,1,0'));
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.6, flash: 0, recon: false, fade: 0 };
let n = 0;
const frame = (): void => {
  out.render(scene, cam, post, 0.2);
  if (++n < 14) setTimeout(frame, 30);
  else {
    console.log(`draws ${draws}`);
    document.title = 'ready';
  }
};
frame();
