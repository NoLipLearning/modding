// The film tool's camera beside somebody (`--view side`) looks for a spot with nothing in the way. With a
// partner on the call there is a name over a head, and it used to stop there: a name turns to the camera,
// and the search had not said where the camera is.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { photoTools } from '../src/photo';
import type { GameRenderer } from '../src/render/renderer';
import type { WorldViews } from '../src/views';

describe('a clear view', () => {
  const at = { x: 0, y: 1, z: 0 };
  const [right, left] = [4, -4].map((x) => ({ from: { x, y: 1.5, z: 0 }, at }));
  const find = (...things: THREE.Object3D[]) => {
    const scene = new THREE.Scene();
    scene.add(...things);
    scene.updateMatrixWorld(true);
    const views = { scene, camera: new THREE.PerspectiveCamera() } as unknown as WorldViews;
    return photoTools({ gl: null } as unknown as GameRenderer, views).clearView([right!, left!]);
  };
  const name = () => {
    const tag = new THREE.Sprite();
    tag.position.set(2, 1.25, 0);
    return tag;
  };

  it('a name over a head is not in the way', () => expect(find(name())).toBe(right));

  it('a wall is, with a name in front of it or not', () => {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3, 3));
    wall.position.set(2.5, 1.5, 0);
    expect(find(name(), wall)).toBe(left);
  });
});
