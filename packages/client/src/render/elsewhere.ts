import type * as THREE from 'three';
import type { Piece } from '@ci/shared';
import type { Frame, Skeleton } from '@ci/sim';
import type { Batch } from './batch';
import type { Chips } from './chips';
import type { Seat } from './fireKit';
import type { Puffs } from './smokePuffs';
import type { Cut } from './waterCuts';
import type { Drops } from './water/waterDrops';

/** How a car's body sits on its springs (`carMotion.ts` has the signs). */
export type Sits = { heave: number; pitch: number; roll: number };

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
  /** A tall car (ambulance, fire engine) was hit: it does what `dentCar` does, a few pictures later. False: it can't. */
  dent?: (
    car: THREE.Object3D,
    dents: readonly { x: number; z: number; deep: number }[],
    big: { x: number; z: number },
  ) => boolean;
  /** The cars (packages/unity/bridge/cars.ts): their springs, their wheels and what tears off them. */
  cars?: {
    /** All cars of this picture, before any of them is placed. */
    picture(cars: NonNullable<Frame['cars']>, t: number): void;
    /** How car `i` sits on its springs. */
    sits(i: number): Sits;
    /** Car `i` is placed, and its body rocks by `by` of what `sits` said: now its wheels and its loose parts. */
    placed(i: number, group: THREE.Object3D, by: number): void;
    /** The rubber left on the road since the last picture: from, to (x, z), how dark (0 to 1, -1 a rut in a lawn), how wide. */
    marks(lay: (ax: number, az: number, bx: number, bz: number, dark: number, wide: number) => void): void;
    clear(): void;
  };
  /** What flies off when something is hit, and its dust, in place of the chips here (packages/unity/bridge/flecks.ts). */
  chips?: (boxes: () => readonly { center: THREE.Vector3Like; half: THREE.Vector3Like }[]) => Chips;
  /** The chips of the scene on show, for whatever else throws some (packages/unity/bridge/carWheels.ts). */
  bits?: Chips;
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
