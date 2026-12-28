import { lightFire } from '@ci/sim';
import type { DriverMode, ModId, PlayerInput, TwistMode, World } from '@ci/sim';
import type { CivilianDef, Temper, TimeOfDay } from '@ci/shared';

export type StartOpts = {
  seed?: number;
  /** Test only: the call to run (by incident id) instead of the one picked in the menu. */
  mission?: string;
  driverMode?: DriverMode;
  twists?: TwistMode;
  /** Test only: run the selected call on another level, with the suspect on foot at `suspectAt`. */
  levelId?: string;
  suspectAt?: string;
  /**
   * Test only: run the selected call as it is, at this site of the `levelId` level (a patrol-map
   * site of the call's kind), instead of in its own level.
   */
  site?: string;
  /** Test only: park a drivable patrol car beside you (the map's `patrolCarStart`, if it has one). */
  car?: boolean;
  /** Ambient traffic and pedestrians on the map (patrol map only). */
  traffic?: boolean;
  /** Test only: bystanders for this run (replaces the call's own). */
  civilians?: CivilianDef[];
  /** Plan 13: the hidden horde arena, "Mandatory Overtime". */
  horde?: boolean;
  /** Rate the calls: film this run from start to finish and ask for a score after it. */
  rate?: boolean;
  /** A Patrol Shift on the patrol map instead of one call (`length` in seconds, for tests). */
  /** `spike`: whether this shift gets the pursuit call (tests; left out, the shift's seed decides). */
  shift?: { length?: number; spike?: 'always' | 'never'; pursuitRun?: boolean; freeRoam?: boolean };
  /**
   * A Patrol Shift as a new player's first one (short, quick first call, an easy funny traffic stop).
   * Omitted: on only when the save has never finished a shift (never on a Daily).
   */
  firstShift?: boolean;
  /** Test only: pins the main suspect's temperament (calm, nervous, drunk, hostile). */
  temper?: Temper;
  /** Developer menu: pins a traffic stop's driver personality, stop reason and record (omitted: rolled by the seed). */
  stop?: { personality?: string; reason?: string; record?: string };
  /** Modifiers for a Patrol Shift (the Daily's own come from its date). */
  mods?: ModId[];
  /** Start the Daily Shift for this UTC date ("YYYY-MM-DD"): its seed and modifiers, whatever `seed` says. */
  daily?: string;
  /** The time of day a Patrol Shift is drawn at (developer menu and tests; omitted: night). */
  time?: TimeOfDay;
  /** The ride-along: Sgt. Dozer's guided shift (one call, from the station lot). */
  rideAlong?: boolean;
  /** Test only: more officers on the call (standing by), named in order; makes a co-op recording. */
  officers?: string[];
};

export type DebugHost = {
  mode(): string;
  world(): World | null;
  start(opts: StartOpts): void;
  /** Steps the sim synchronously, `seconds` of game time, using the sticky test input. */
  advance(seconds: number): void;
  testInput: Partial<PlayerInput>;
  stats(): {
    decals: number;
    events: number;
    memory: { geometries: number; textures: number; programs: number };
  };
  extra: Record<string, unknown>;
};

/** Exposes `window.__ci` only when the page URL has `?test=1`. */
export function installDebugApi(host: DebugHost): void {
  if (new URLSearchParams(location.search).get('test') !== '1') return;
  const api = {
    mode: () => host.mode(),
    world: () => host.world(),
    /** Scripted test runs get no twists unless they ask for them. */
    start: (o: StartOpts) => host.start({ twists: 'none', firstShift: false, time: 'night', ...o }),
    advance: (s: number) => host.advance(s),
    input: (p: Partial<PlayerInput>) => {
      host.testInput = p;
    },
    /** Sets the ground alight there. */
    burn: (x: number, z: number, size: number) =>
      void lightFire(host.world()!, { x, y: 0, z, size, cause: 'bin' }),
    stats: () => host.stats(),
    ...host.extra,
  };
  (window as unknown as { __ci: typeof api }).__ci = api;
}
