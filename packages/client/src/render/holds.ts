import type * as THREE from 'three';
import type { Frame } from '@ci/sim';
import type { HandPose } from './gestures';
import type { HumanView } from './humanView';

/**
 * Hands that have hold of somebody, worked out by something other than the drawing itself: the Unity version's C# has the
 * officer's hands close on a man's wrists while he fights the cuffs (packages/unity/bridge/grip.ts). For the eye only: the
 * rules still say how far the cuffing is and how it ends. In a browser nothing is set, and everything is drawn as ever.
 */
export const holds: {
  /** Somebody has just been posed: `id` is a suspect's number, or a passer-by's plus `WALKER_ID`. */
  body?: (id: number, h: HumanView, f: Frame, free: boolean, cuffed: boolean) => void;
  /** The same for a bystander, by the call's own name for him. */
  bystander?: (id: string, h: HumanView, f: Frame, free: boolean) => void;
  /** Officer `oi`'s own camera: down and in to where the hands work. */
  lens?: (oi: number, cam: THREE.Camera, f: Frame) => void;
  /** His own two hands, or null: as before. */
  hands?: (oi: number, cam: THREE.Camera) => HandPose[] | null;
  /** His own hands on somebody he is hauling out of a fight, or null (packages/unity/bridge/haul.ts). */
  haul?: (oi: number, cam: THREE.Camera) => HandPose[] | null;
  /** Where officer `oi` stands meanwhile, seen by the others, and how much (0 to 1) of it is this. */
  at?: (oi: number, f: Frame) => Hold | undefined;
  /** He has just been posed: his arms. */
  mate?: (oi: number, h: HumanView) => void;
  /** Somebody has hold of officer `oi`'s gun: where it goes in his hands (`o` as in Tug.cs), or null (packages/unity/bridge/tug.ts). */
  pull?: (oi: number, f: Frame) => ArrayLike<number> | null;
  /** The front of that gun as it is drawn now, the muzzle along -z: the other one's hands close on it. */
  grabbed?: (at: THREE.Matrix4) => void;
  /** The same for officer `oi` as the others see him, once he is posed. `armed`: does he still have it? */
  hauled?: (oi: number, h: HumanView, f: Frame, armed: boolean) => void;
} = {};

/** `down`: how far he bends to it, 0 to 1. */
export type Hold = { x: number; z: number; yaw: number; w: number; down: number };
export const WALKER_ID = 1000;

/** A standing officer's pose, bent over somebody's hands: on his haunches for a man on his knees. */
export function bentTo(pose: number[], { w, down }: Hold): number[] {
  const to: Record<number, number> = { 0: 0.97 - 0.55 * down, 2: 0.25 + 0.2 * down, 4: 0.2 };
  return pose.map((v, i) => (to[i] === undefined ? v : v + (to[i]! - v) * w));
}
