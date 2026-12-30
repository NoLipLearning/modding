import type { PerspectiveCamera } from 'three';
import type { Frame } from '@ci/sim';
import type { Level, Vec3 } from '@ci/shared';
import type { dogMount } from './dogCam';
import type { FixedShot } from './fixedCams';
import type { CamOffLook } from '../render/camOff';

/** Optional desktop lens. The director still owns cuts, the wearer, and the clock. */
export type ShotInput = {
  cam: PerspectiveCamera;
  level: Level;
  f: Frame;
  frames: readonly Frame[];
  camOf: (f: Frame) => Frame['officer'];
  t: number;
  bullet?: import('./bulletCam').BulletPose;
  orbit: { origin: Vec3; impact: Vec3; u: number } | null;
  screen: FixedShot | null;
  dog: ReturnType<typeof dogMount>;
  dash: (Vec3 & { yaw: number }) | null;
  drone?: Frame['fpv'];
  camOff: CamOffLook | null;
};
export const replayLens: { place?: (input: ShotInput) => number } = {};
