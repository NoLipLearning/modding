import * as THREE from 'three';

/**
 * The K9 (playtest, Dec 10): a stylized police dog in the game's look: smooth rounded body, a few
 * flat facets, saturated colours, and a navy K9 vest. An original design, about 0.65 m at the shoulder.
 * Poses: 'stand', 'walk' (trot), 'sniff' (nose down, sweeping) and 'sit' (the drug alert).
 */

export type DogMode = 'stand' | 'walk' | 'sniff' | 'sit' | 'bark';

export type DogView = {
  root: THREE.Group;
  update(t: number, mode: DogMode): void;
  dispose(): void;
};

const TAN = 0xc2803f;
const SADDLE = 0x2a2018;
const CREAM = 0xe2b47c;
const VEST = 0x1d2b4f;

export function createDogView(scene?: THREE.Object3D): DogView {
  const root = new THREE.Group();
  root.name = 'k9';
  const mats: THREE.Material[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const mat = (color: number, flat = false) => {
    const m = new THREE.MeshLambertMaterial({ color, flatShading: flat });
    mats.push(m);
    return m;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
    geos.push(g);
    const x = new THREE.Mesh(g, m);
    x.castShadow = true;
    parent.add(x);
    return x;
  };
  const tan = mat(TAN);
  const saddle = mat(SADDLE);
  const cream = mat(CREAM);
  const vest = mat(VEST, true);
  const black = mat(0x111111);
  const tongue = mat(0xd9535f);

  // Body: a pivot at the hips so sitting tips the whole torso up.
  const hips = new THREE.Group();
  hips.position.set(0, 0.52, -0.28);
  root.add(hips);
  const torso = new THREE.Group();
  hips.add(torso);
  const body = mesh(new THREE.CapsuleGeometry(0.17, 0.5, 6, 12), tan, torso);
  body.rotation.x = Math.PI / 2;
  body.position.set(0, 0.02, 0.3);
  body.scale.set(1, 1, 0.92);
  // Black saddle over the back, a lighter belly.
  const back = mesh(new THREE.CapsuleGeometry(0.155, 0.42, 6, 12), saddle, torso);
  back.rotation.x = Math.PI / 2;
  back.position.set(0, 0.07, 0.28);
  const belly = mesh(new THREE.CapsuleGeometry(0.13, 0.36, 6, 10), cream, torso);
  belly.rotation.x = Math.PI / 2;
  belly.position.set(0, -0.06, 0.32);
  // The vest: a faceted band round the chest with a "K9" patch each side.
  const band = mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.26, 10, 1, true), vest, torso);
  band.rotation.x = Math.PI / 2;
  band.position.set(0, 0.02, 0.38);
  band.scale.set(1, 1, 1.02);
  (band.material as THREE.MeshLambertMaterial).side = THREE.DoubleSide;
  const patchTex = k9Patch();
  const patchMat = new THREE.MeshLambertMaterial({ map: patchTex, transparent: true });
  mats.push(patchMat);
  for (const side of [-1, 1]) {
    const p = mesh(new THREE.PlaneGeometry(0.2, 0.1), patchMat, torso);
    p.position.set(side * 0.193, 0.03, 0.38);
    p.rotation.y = (side * Math.PI) / 2;
  }

  // Neck and head.
  const neck = new THREE.Group();
  neck.position.set(0, 0.08, 0.62);
  torso.add(neck);
  const neckMesh = mesh(new THREE.CapsuleGeometry(0.1, 0.16, 4, 10), tan, neck);
  neckMesh.rotation.x = -0.6;
  neckMesh.position.set(0, 0.08, 0.05);
  const head = new THREE.Group();
  head.position.set(0, 0.2, 0.12);
  neck.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.12, 14, 10), tan, head);
  skull.scale.set(1, 0.9, 1.05);
  const cap = mesh(new THREE.SphereGeometry(0.105, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), saddle, head);
  cap.position.set(0, 0.025, -0.01);
  // A long faceted muzzle (the low-poly accent), dark on top, with a big nose.
  const muzzle = mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.2, 7), saddle, head);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, -0.03, 0.15);
  (muzzle.material as THREE.MeshLambertMaterial).flatShading = true;
  const jaw = mesh(new THREE.BoxGeometry(0.08, 0.035, 0.16), cream, head);
  jaw.position.set(0, -0.075, 0.13);
  const nose = mesh(new THREE.SphereGeometry(0.03, 8, 6), black, head);
  nose.position.set(0, -0.015, 0.255);
  const tng = mesh(new THREE.BoxGeometry(0.045, 0.01, 0.08), tongue, head);
  tng.position.set(0, -0.09, 0.16);
  tng.rotation.x = 0.5;
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.018, 8, 6), black, head);
    eye.position.set(side * 0.055, 0.03, 0.095);
    // Big upright ears: tall faceted cones, the dog's silhouette.
    const ear = mesh(new THREE.ConeGeometry(0.05, 0.15, 4), saddle, head);
    ear.position.set(side * 0.065, 0.14, -0.02);
    ear.rotation.set(-0.15, Math.PI / 4, side * -0.25);
  }

  // Legs: upper and lower, each pivoting at the top.
  type Leg = { top: THREE.Group; knee: THREE.Group; front: boolean; side: number };
  const legs: Leg[] = [];
  const legAt = (x: number, z: number, front: boolean, parent: THREE.Object3D, y: number) => {
    const top = new THREE.Group();
    top.position.set(x, y, z);
    parent.add(top);
    const up = mesh(new THREE.CapsuleGeometry(0.055, 0.16, 4, 8), front ? cream : tan, top);
    up.position.y = -0.11;
    const knee = new THREE.Group();
    knee.position.y = -0.22;
    top.add(knee);
    const low = mesh(new THREE.CapsuleGeometry(0.04, 0.17, 4, 8), cream, knee);
    low.position.y = -0.1;
    const paw = mesh(new THREE.SphereGeometry(0.05, 8, 6), cream, knee);
    paw.scale.set(1, 0.6, 1.3);
    paw.position.set(0, -0.2, 0.02);
    legs.push({ top, knee, front, side: Math.sign(x) });
  };
  for (const s of [-1, 1]) legAt(s * 0.1, 0.56, true, torso, -0.06);
  for (const s of [-1, 1]) legAt(s * 0.11, 0.02, false, hips, 0.0);

  // Tail: a few segments with a bushy dark tip.
  const tail = new THREE.Group();
  tail.position.set(0, 0.06, -0.04);
  hips.add(tail);
  const tailMesh = mesh(new THREE.CapsuleGeometry(0.04, 0.3, 4, 8), tan, tail);
  tailMesh.position.set(0, -0.12, -0.08);
  tailMesh.rotation.x = -0.5;
  const tip = mesh(new THREE.SphereGeometry(0.05, 8, 6), saddle, tail);
  tip.position.set(0, -0.26, -0.15);
  tip.scale.set(0.9, 1.4, 0.9);

  scene?.add(root);

  let last = 0;
  return {
    root,
    update(t, mode) {
      last = t;
      const walk = mode === 'walk' || mode === 'sniff';
      const ph = t * (mode === 'walk' ? 11 : 6);
      // Reset.
      hips.rotation.set(0, 0, 0);
      hips.position.y = 0.52;
      neck.rotation.set(0, 0, 0);
      head.rotation.set(0, 0, 0);
      tng.visible = mode !== 'sniff';
      for (const l of legs) {
        l.top.rotation.set(0, 0, 0);
        l.knee.rotation.set(0, 0, 0);
      }
      if (mode === 'sit') {
        // The alert: hind end down, chest up, staring at the spot.
        hips.position.y = 0.2;
        hips.rotation.x = -0.75;
        for (const l of legs) {
          if (l.front) {
            l.top.rotation.x = 0.75;
          } else {
            l.top.rotation.x = -0.9;
            l.knee.rotation.x = 2.0;
          }
        }
        neck.rotation.x = 0.35;
        head.rotation.x = 0.25;
      } else if (walk) {
        for (const l of legs) {
          const off = (l.front ? 0 : Math.PI) + (l.side > 0 ? Math.PI : 0);
          const s = Math.sin(ph + off);
          l.top.rotation.x = s * 0.5;
          l.knee.rotation.x = l.front ? Math.max(0, -s) * -0.6 : Math.max(0, s) * 0.8;
        }
        hips.position.y = 0.52 + Math.abs(Math.sin(ph)) * 0.02;
      }
      if (mode === 'sniff') {
        neck.rotation.x = 0.9;
        head.rotation.x = 0.4;
        neck.rotation.y = Math.sin(t * 2.2) * 0.35;
      } else if (mode === 'bark') {
        neck.rotation.x = -0.2 + Math.sin(t * 14) * 0.08;
        head.rotation.x = -0.15;
      } else if (mode !== 'sit') {
        neck.rotation.x = -0.05;
      }
      // Tail wags faster when it's found something.
      tail.rotation.set(mode === 'sit' ? 0.9 : 0.2, Math.sin(t * (mode === 'sit' ? 16 : 7)) * 0.45, 0);
    },
    dispose() {
      void last;
      root.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      patchTex.dispose();
    },
  };
}

/** The vest patch: white "K9" on navy, drawn once. */
function k9Patch(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1d2b4f';
  g.fillRect(0, 0, 128, 64);
  g.strokeStyle = '#d8c060';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 120, 56);
  g.fillStyle = '#ffffff';
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('K9', 64, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
