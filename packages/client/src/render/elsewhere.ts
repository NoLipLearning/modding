import type * as THREE from 'three';
import type { Piece } from '@ci/shared';
import type { Frame, Skeleton } from '@ci/sim';
import type { Batch } from './batch';
import type { Chips } from './chips';
import type { Seat } from './fireKit';
import type { Puffs } from './smokePuffs';
import type { Cut } from './waterCuts';
import type { Drops } from './water/waterDrops';

/**
 * Things that something other than the rules' own physics may move, for the eye only: the Unity version lends its
 * physics to a body that was shot in the leg, the gun it dropped and what stood on the table (packages/unity/bridge/limp.ts).
 * There is still one body: it is told here how it lies, instead of by the rules. In a browser nothing is set.
 */
export const elsewhere: {
  /** Suspect `i`'s body in this picture, or null: as the rules have it. */
  body?: (i: number, f: Frame) => Skeleton | null;
  /** The dropped weapon in this picture, or null: where it lies. */
  gun?: (f: Frame) => { p: THREE.Vector3; q: THREE.Quaternion } | null;
  /** A piece of furniture that can be knocked: what it is made of goes in here. */
  piece?: (p: Piece, root: THREE.Object3D) => Batch | null;
  /** What another player's copy of the game says about where things came to rest. True: it was about that. */
  heard?: (data: unknown) => boolean;
  /** In co-op: my seat on the call, everybody's (-1: not on it), and how to tell one of them something. */
  room?: () => {
    me: number;
    all: { id: string; seat: number }[];
    tell: (to: string, data: unknown) => void;
  } | null;
  /** The small things standing on it. */
  onTop?: (p: Piece, root: THREE.Object3D) => Batch | null;
  /** What flies off when something is hit, and its dust, in place of the chips here (packages/unity/bridge/flecks.ts). */
  chips?: (boxes: () => readonly { center: THREE.Vector3Like; half: THREE.Vector3Like }[]) => Chips;
  /** Smoke, thrown water and flames, in place of the lumps here (packages/unity/bridge/billows.ts). */
  puffs?: (max: number) => Puffs;
  drops?: (
    max: number,
    landed: (x: number, y: number, z: number, r: number) => void,
  ) => Pick<Drops, 'mesh' | 'update' | 'clear' | 'count'> & {
    /** Place, speed, how fat, seconds until it hits something, 1 for spray. */
    put(...drop: number[]): void;
  };
  /** The flame out of a gun, which the browser does not draw: there a shot only lights up what is around it. */
  muzzle?: () => {
    mesh: THREE.Object3D;
    /** Where the barrel ends, and the shot: which way, which gun, and when. */
    shot(at: THREE.Vector3Like, e: { dir: THREE.Vector3Like; gun?: 'shotgun' | 'rifle'; t: number }): void;
    update(dt: number): void;
  };
  fire?: (
    name: string,
    seats: Seat[],
  ) => { mesh: THREE.Object3D; draw(t: number, size: number, cuts: readonly Cut[]): void };
} = {};
