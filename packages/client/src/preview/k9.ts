import { posed } from '@ci/sim';
import { performanceAt } from '../render/expression';
import { createHumanView } from '../render/humanView';
import { realDog, type Kind } from './k9Dogs';
import { pupStage } from './k9Stage';
const q = new URLSearchParams(location.search);
const { R, S, cam } = pupStage(document.body, innerWidth, innerHeight, +(q.get('px') ?? 1));
const res = +(q.get('res') ?? 0.0062);
const K = (q.get('k') ?? 'shepherd') as Kind;
const s = q.get('s') ?? 'opt';
const put = (k: Kind, p: 'stand' | 'sit', x: number, z: number, y: number, t = 0) => {
  const d = realDog(k, p, 0.0024, res, t);
  d.position.set(x, 0, z);
  d.rotation.y = y;
  S.add(d);
  console.log(k, d.userData.tris);
};
if (s === 'opt') {
  const v = createHumanView(
    { skin: 0xd9a47c, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x4a2f1c, vest: true },
    S,
  );
  v.root.position.set(-0.86, 0, -0.1);
  v.root.rotation.y = 0.25;
  v.gun.visible = v.phone.visible = v.knife.visible = false;
  v.applyPose(posed({}, 1));
  v.update(100);
  v.setFace(undefined, 0, 0, performanceAt({ name: 'amused', from: -1, until: 99, held: true }, 1), {});
  (['shepherd', 'lab', 'beagle', 'puppy'] as Kind[]).forEach((k, i) =>
    put(k, 'sit', -0.28 + i * 0.44, 0.1, 0.2 - i * 0.12),
  );
  cam.position.set(0, 0.95, 5.2);
  cam.lookAt(0.05, 0.75, 0);
  cam.fov = 21;
}
if (s === 'pair') {
  put(K, 'sit', -0.36, 0.12, 0.25);
  put(K, 'stand', 0.36, -0.05, 0.8, -0.4);
  const h = K === 'beagle' || K === 'puppy' ? 0.34 : 0.42;
  cam.position.set(0, h + 0.4, 4);
  cam.lookAt(0.08, h - 0.02, 0);
  cam.fov = h > 0.4 ? 16 : 15.5;
}
if (s === 'face') {
  put(K, 'sit', 0, 0, 0.35);
  cam.position.set(0, 0.85, 2.6);
  cam.lookAt(0, 0.42, 0);
  cam.fov = 21;
}
if (s === 'side') {
  put(K, 'stand', 0, 0, 1.57);
  cam.position.set(0, 0.6, 3.2);
  cam.lookAt(0, 0.4, 0);
  cam.fov = 21;
}
cam.updateProjectionMatrix();
R.render(S, cam);
document.title = 'ready';
