import type * as THREE from 'three';
import type { Piece } from '@ci/shared';
import type { Frame, LimpBody, Skeleton } from '@ci/sim';
import type { Batch } from './batch';
import type { Shapes } from './carKit';
import type { Chips } from './chips';
import type { Seat } from './fireKit';
import type { Puffs } from './smokePuffs';
import type { Cut } from './waterCuts';
import type { Drops } from './water/waterDrops';

/** How a car's body sits on its springs (`carMotion.ts` has the signs). */
export type Sits = { heave: number; pitch: number; roll: number };

/**
 * Things that something other than the rules' own physics may move, for the eye only: the Unity version lends its
 * physics to a body that was shot in the leg or hit by a car, the gun it dropped and what stood on the table (packages/unity/bridge/limp.ts).
 * There is still one body: it is told here how it lies, instead of by the rules. In a browser nothing is set.
 */
export const elsewhere: {
  /** Suspect `i`'s body in this picture, or null: as the rules have it. */
  body?: (i: number, f: Frame) => Skeleton | null;
  /** Anybody else's limp body in this picture, by the name the rules have for them, or null: as it is in `body`. */
  limp?: (who: string, f: Frame, body: LimpBody) => LimpBody | null;
  /** Every picture, also when nobody in it lies about. */
  picture?: (f: Frame, camera: THREE.PerspectiveCamera) => void;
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
  /** The shapes of a vehicle or of a part of one (packages/unity/bridge/vehicles.ts); null: it has no such thing. */
  vehicle?: (name: string) => Shapes | null;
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
    /** What lies loose on the dash of car `i`: for each thing how far along, how far off it, how far turned, how far tipped. */
    dash?(i: number): ArrayLike<number> | null;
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
  /**
   * Smoke and fire that are worked out from the time alone (an ambulance that blew up, a car in a front), so the video can jump about in
   * them. Said anew for every picture, in the world's numbers: where a lump comes from, where it is if nothing stands in its way, its size.
   */
  haze?: () => {
    mesh: THREE.Object3D;
    start(): void;
    /** `hot`: fire, which glows by itself. `turn`: which way round it is, and which way it goes when a ceiling stops it. */
    put(from: THREE.Vector3Like, at: THREE.Vector3Like, r: number, color: number, hot: boolean, turn: number, age: number): void; // prettier-ignore
  };
  /** Where things land that are thrown from round about `at`: seven numbers each, place, speed and how high it lies. */
  flights?: (
    at: { x: number; z: number },
    thrown: Float32Array,
  ) => {
    /** Thing `i`, `age` seconds after: puts it in `to` and says for how long it has flown. */
    place(i: number, age: number, to: THREE.Vector3): number;
    /** When it came down for good (s). */
    down(i: number): number;
  };
  /** Pepper spray and powder in the air, in place of the dots here. `seed`: the same for everybody who sees this burst. */
  mist?: () => {
    burst(seed: number, nozzle: THREE.Vector3Like, eye: THREE.Vector3Like, dir: THREE.Vector3Like, range: number, cone: number, color: number, thick: number, powder: boolean): void; // prettier-ignore
    update(dt: number): void;
    clear(): void;
  };
  /** The rain, in place of the lines here: something to hang in the scene, seen while it rains. */
  rain?: () => THREE.Object3D;
  /** Torn lumps of flesh (lumps.ts), in place of those here; the streaks on the walls stay here. */
  gobs?: (max: number) => {
    mesh: THREE.Object3D;
    /** Lump `i`: place, speed, turned, spinning, size, colour (three numbers each), and whether it would stick to a wall. */
    throw(i: number, n: readonly number[], sticky: boolean): void;
    /**
     * Time goes on, for all of them or to the end for `one`. `wall`: it hit one there, going `into` it, and would stick: where the wall
     * really is, or null. `slid`: it is that far down now.
     */
    step(
      dt: number,
      wall: (i: number, p: THREE.Vector3, into: THREE.Vector3) => { x: number; z: number } | null,
      slid: (i: number, y: number) => void,
      one?: number,
    ): void;
    clear(): void;
  };
  /** How much of a straight way is free, from 0 to 1. */
  free?: (a: THREE.Vector3Like, b: THREE.Vector3Like) => number;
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
  /** A fire that runs along the ground (fireTrail.ts): said anew for every picture, a bit at a time, on the ground, and how high it burns. */
  running?: () => {
    mesh: THREE.Object3D;
    start(t: number, cuts: readonly Cut[]): void;
    bit(x: number, y: number, z: number, high: number): void;
  };
  /** Burning hats, tyres and embers (fireWaysView.ts). `i`: a number of its own. */
  licks?: () => {
    mesh: THREE.Object3D;
    start(t: number): void;
    lick(x: number, y: number, z: number, big: number, i: number, tall: number): void;
  };
  fire?: (
    name: string,
    seats: Seat[],
  ) => { mesh: THREE.Object3D; draw(t: number, size: number, cuts: readonly Cut[]): void };
} = {};
