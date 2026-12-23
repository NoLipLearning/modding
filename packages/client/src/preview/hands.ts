// PREVIEW ONLY: every move of the officer's own hands (render/gestures.ts), as the bodycam sees them,
// against a plain street. window.show('wag', 0.4) holds one,
// 0.4 seconds in; ?play runs through them all.
import * as THREE from 'three';
import { QUALITY } from '../quality';
import {
  bandageLook,
  cuffLook,
  GESTURE_IDS,
  gestureDur,
  gestureLook,
  type GestureId,
} from '../render/gestures';
import { createRenderer } from '../render/renderer';
import { createChestRig } from '../render/viewmodel';

const screen = document.createElement('canvas');
screen.style.cssText = 'width:100vw;height:100vh;display:block';
document.body.append(screen);
const out = createRenderer(screen, QUALITY.high);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fb4c2);
scene.add(new THREE.HemisphereLight(0xe8f0ff, 0x6a6258, 1.6));
const sun = new THREE.DirectionalLight(0xfff0d8, 2.2);
sun.position.set(-3, 6, 4);
scene.add(sun);
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(60, 60),
  new THREE.MeshLambertMaterial({ color: 0x6d7276 }),
);
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 100);
camera.position.set(0, 1.38, 0);
scene.add(camera);
const chest = createChestRig(camera);
const label = document.getElementById('c')!;
const post = { damage: 0, angVel: 0, rollShutter: 0, fx: 0.3, flash: 0, recon: false, fade: 0 };
const looks = (id: string, t: number, weapon: number) =>
  id === 'cuffing'
    ? cuffLook(Math.min(1, t / 2.4), t)
    : id === 'bandaging'
      ? bandageLook(0.5, t)
      : gestureLook(id as GestureId, t, { armed: weapon > 0, seed: 1 });
const show = (id: string, t: number, weapon = 0, name = id): void => {
  chest.set(weapon, 0, 0, 0, 0, false);
  chest.gesture(looks(id, t, weapon));
  label.textContent = name;
  out.render(scene, camera, post, 1 / 30);
};
/** The big hook and the shove, which are not gestures but use the same hands. */
const fight = (what: 'punch' | 'shove', t: number): void => {
  chest.set(0, 0, 0, 0, 0, false);
  if (what === 'punch') chest.punch(t, 'R');
  else chest.shove(t);
  chest.gesture([]);
  label.textContent = what;
  out.render(scene, camera, post, 1 / 30);
};
Object.assign(window, { show, fight, ids: GESTURE_IDS, dur: gestureDur });
show('point', 0.4);
if (new URLSearchParams(location.search).has('play')) {
  let i = 0;
  let from = performance.now();
  const loop = () => {
    const t = (performance.now() - from) / 1000;
    show(GESTURE_IDS[i]!, t);
    if (t > gestureDur(GESTURE_IDS[i]!) + 0.25) {
      i = (i + 1) % GESTURE_IDS.length;
      from = performance.now();
    }
    requestAnimationFrame(loop);
  };
  loop();
}
document.title = 'ready';
