// PREVIEW ONLY: every move of the officer's own hands (render/gestures.ts), as the bodycam sees them,
// against a plain street. window.show('wag', 0.4) holds one,
// 0.4 seconds in; ?play runs through them all. ?side looks from the side instead, with the officer's own body
// standing where the game stands it, to check that the arms leave its shoulders. ?pitch=-0.6 looks down.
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
import { createHumanView } from '../render/humanView';
import { createChestRig } from '../render/viewmodel';
import { POSES } from '@ci/sim';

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
camera.position.set(0, 1.35, 0);
scene.add(camera);
const chest = createChestRig(camera);
const ask = new URLSearchParams(location.search);
camera.rotation.x = Number(ask.get('pitch') ?? 0);
let eye = camera;
if (ask.has('side')) {
  const body = createHumanView(
    { skin: 0xc59374, top: 0x1c3fae, bottom: 0x1a2030, hair: 0x2a1c12, vest: true, gloves: true },
    scene,
  );
  body.root.position.z = 0.1;
  body.root.rotation.y = Math.PI;
  body.applyPose(POSES.idle);
  body.head.parent!.visible = false;
  // Its own arms are the ones being replaced.
  for (const j of ['shoulderL', 'shoulderR'] as const) body.pivots[j]?.scale.setScalar(1e-3);
  eye = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.05, 100);
  const front = ask.get('side') === 'front';
  eye.position.set(front ? 1.6 : 3.2, 1.15, front ? -2.8 : -0.15);
  eye.lookAt(0, 0.85, -0.1);
}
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
  out.render(scene, eye, post, 1 / 30);
};
/** The big hook and the shove, which are not gestures but use the same hands. */
const fight = (what: 'punch' | 'shove', t: number): void => {
  chest.set(0, 0, 0, 0, 0, false);
  if (what === 'punch') chest.punch(t, 'R');
  else chest.shove(t);
  chest.gesture([]);
  label.textContent = what;
  out.render(scene, eye, post, 1 / 30);
};
const tool = (weapon: number, aim: number, name: string): void => {
  chest.set(weapon, aim, 0, 0, 0, false);
  chest.gesture([]);
  // Twice: the first lets the left hand back on after a move.
  chest.set(weapon, aim, 0, 0, 0, false);
  label.textContent = name;
  out.render(scene, eye, post, 1 / 30);
};
/** The same as `show` or `tool` while the officer walks and looks about: `s` seconds in, at 30 a second. */
const walk = (s: number, id: string, t: number, weapon: number, aim: number): void => {
  const yaw = Math.sin(s * 1.1) * 0.35;
  camera.rotation.set(Math.sin(s * 0.8) * 0.06, yaw, 0, 'YXZ');
  chest.moving({ yaw, pitch: camera.rotation.x, speed: 1.6, wall: Infinity, fx: 1 });
  const step = s * Math.PI * 2 * 0.9;
  chest.set(weapon, aim, 0, Math.sin(step) * 0.012, Math.abs(Math.cos(step)) * 0.014, false, 0, 1 / 30);
  chest.gesture(id ? looks(id, t, weapon) : []);
  label.textContent = '';
  out.render(scene, eye, post, 1 / 30);
};
Object.assign(window, { chest, show, fight, tool, walk, ids: GESTURE_IDS, dur: gestureDur });
show('point', 0.4);
if (ask.has('play')) {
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
