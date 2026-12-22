import * as THREE from 'three';
import type { Incident } from '@ci/shared';
import { propAt, sceneProps, type World } from '@ci/sim';
import { toon } from './style';

/** A sheet cake in its open box, a corner already gone. `dropped`: what is left of it on the road. */
function cake(dropped: boolean): THREE.Group {
  const g = new THREE.Group();
  const card = toon(0xe9e4d8);
  const icing = toon(0xf6f1ea);
  const sponge = toon(0xd9a45a);
  const blue = toon(0x3c6fd0);
  const box = (
    m: THREE.Material,
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    rz = 0,
  ) => {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m);
    b.position.set(x, y, z);
    b.rotation.set(rx, 0, rz);
    g.add(b);
  };
  if (!dropped) {
    box(card, 0.46, 0.02, 0.34, 0, 0.01, 0);
    box(sponge, 0.4, 0.07, 0.28, 0, 0.055, 0);
    box(icing, 0.41, 0.03, 0.29, 0, 0.1, 0);
    for (const x of [-0.12, 0, 0.12]) box(blue, 0.07, 0.012, 0.035, x, 0.12, 0);
    return g;
  }
  // Face down, half out of the box, icing up the road.
  box(card, 0.46, 0.02, 0.34, -0.1, 0.1, 0.02, 0, 0.5);
  box(sponge, 0.3, 0.07, 0.27, 0.06, 0.04, 0, 0, 0.1);
  box(sponge, 0.12, 0.06, 0.13, 0.3, 0.03, 0.12, 0.1, -0.2);
  const smear = (x: number, z: number, r: number, l: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.012, 14), icing);
    m.scale.z = l;
    m.position.set(x, 0.008, z);
    g.add(m);
  };
  smear(0.12, 0.02, 0.24, 0.85);
  smear(0.34, -0.12, 0.09, 1.5);
  box(blue, 0.07, 0.012, 0.035, 0.26, 0.018, -0.06);
  box(blue, 0.06, 0.012, 0.03, 0.36, 0.018, -0.14);
  return g;
}

/** The loose things a scene script moves about (`props`), drawn where the script last put them. */
export function createSceneProps(scene: THREE.Scene) {
  const whole = cake(false);
  const spilt = cake(true);
  whole.visible = spilt.visible = false;
  scene.add(whole, spilt);
  return {
    /** `null`: no call on screen. */
    apply(incident: Incident | null, events: World['events'], t: number): void {
      whole.visible = spilt.visible = false;
      for (const [id, p] of Object.entries(incident ? sceneProps(incident) : {})) {
        const at = propAt(incident!, events, id, t);
        if (!at) continue;
        const moved = at.x !== p.at.x || at.y !== p.at.y || at.z !== p.at.z;
        const g = moved ? spilt : whole;
        g.position.set(at.x, at.y, at.z);
        g.visible = true;
      }
    },
  };
}
