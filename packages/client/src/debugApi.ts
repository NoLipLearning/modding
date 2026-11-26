import type { DriverMode, PlayerInput, TwistMode, World } from '@ci/sim';

export type StartOpts = {
  seed?: number;
  driverMode?: DriverMode;
  twists?: TwistMode;
  /** Test only: run the selected call on another level, with the suspect on foot at `suspectAt`. */
  levelId?: string;
  suspectAt?: string;
};

export type DebugHost = {
  mode(): string;
  world(): World | null;
  start(opts: StartOpts): void;
  /** Steps the sim synchronously, `seconds` of game time, using the sticky test input. */
  advance(seconds: number): void;
  testInput: Partial<PlayerInput>;
  stats(): { decals: number; events: number };
  extra: Record<string, unknown>;
};

/** Exposes `window.__ci` only when the page URL has `?test=1`. */
export function installDebugApi(host: DebugHost): void {
  if (new URLSearchParams(location.search).get('test') !== '1') return;
  const api = {
    mode: () => host.mode(),
    world: () => host.world(),
    /** Scripted test runs get no twists unless they ask for them. */
    start: (o: StartOpts) => host.start({ twists: 'none', ...o }),
    advance: (s: number) => host.advance(s),
    input: (p: Partial<PlayerInput>) => {
      host.testInput = p;
    },
    stats: () => host.stats(),
    ...host.extra,
  };
  (window as unknown as { __ci: typeof api }).__ci = api;
}
