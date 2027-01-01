/**
 * In place of the browser game's render/renderer.ts, which paints with the browser's 3D. Unity draws here; this only keeps
 * what was asked for. build/net.mjs swaps the two.
 */
import type * as THREE from 'three';
import { drawnFrom } from '../../client/src/render/unseen';
import type { GameRenderer } from '../../client/src/render/renderer';
import { finishFaces } from './faceMotion';
import * as hud from './hud';
import { placeShown } from './places';

import './replayCamera';

export const W = 1280;
export const H = 720;
export const OUT = 1;
/** What the bodycam does to this picture: blood on the lens, flash, fade to black. */
export let post: unknown = null;
/** How often the game asked for the 3D: not while a film covers it. */
export let drawn = 0;
/** How often the bodycam's sensor started over: once for every call. */
export let fresh = 0;

/** Hands the picture to Unity while everything is as the game set it for this one: some walls are away only that long. */
export const shown: { by: ((cam: THREE.PerspectiveCamera, post: unknown) => void) | null } = { by: null };

const gl = {
  info: { memory: { geometries: 0, textures: 0 }, programs: [] },
  capabilities: { getMaxAnisotropy: () => 8 },
  getContext: () => ({ getExtension: () => null, finish() {} }),
  compile() {},
};
export const createRenderer = (): GameRenderer =>
  ({
    gl,
    ctx: hud.ctx,
    exposure: 1.6,
    blind: true,
    setQuality() {},
    resetExposure: () => void fresh++,
    prewarm: async () => {},
    warmShadows() {},
    render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, p: unknown) {
      drawnFrom(cam);
      finishFaces();
      placeShown(scene);
      if (!cam.parent) cam.updateMatrixWorld();
      post = p;
      drawn++;
      shown.by?.(cam, p);
      // The browser puts the 3D picture under everything here; for Unity the page starts empty.
      hud.clear();
    },
  }) as unknown as GameRenderer;
