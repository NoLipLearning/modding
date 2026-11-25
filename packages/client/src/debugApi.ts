import type { DriverMode, PlayerInput, World } from '@ci/sim';

export type DebugHost = {
  mode(): string;
  world(): World | null;
  start(opts: { seed?: number; driverMode?: DriverMode }): void;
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
    start: (o: { seed?: number; driverMode?: DriverMode }) => host.start(o),
    advance: (s: number) => host.advance(s),
    input: (p: Partial<PlayerInput>) => {
      host.testInput = p;
    },
    stats: () => host.stats(),
    ...host.extra,
  };
  (window as unknown as { __ci: typeof api }).__ci = api;
}
