// PREVIEW ONLY: the places of "Third Time Today". /hillside.html?eye=x,y,z&look=x,y,z (eye: metres above the ground)
// &who=1 puts him there in his clothes; &fov=degrees.
import * as THREE from 'three';
import { decorateLevel, loadLevel } from '@ci/shared';
import levelFile from '../../../../content/levels/hillside.json';
import { QUALITY } from '../quality';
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
setRenderTime('day');
buildLevelView(decorateLevel(loadLevel(levelFile)), 8, scene);
const cam = new THREE.PerspectiveCamera(Number(q.get('fov') ?? 75), innerWidth / innerHeight, 0.05, 400);
const [ex, ey, ez] = nums('eye', '8,1.5,6');
const [lx, ly, lz] = nums('look', '4,1,-6');
cam.position.set(ex, ey + groundY(ex, ez), ez);
cam.lookAt(lx, ly + groundY(lx, lz), lz);
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.3, flash: 0, recon: false, fade: 0 };
let n = 0;
const frame = (): void => {
  out.render(scene, cam, post, 0.2);
  if (++n < 6) setTimeout(frame, 30);
  else document.title = 'ready';
};
frame();
