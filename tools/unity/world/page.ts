/**
 * Plays with the rules as they are, hands every picture's state to bridge/worldCopy.ts, and writes down beside it what the world
 * really was. Program.cs reads the copies with WorldCopy.cs and compares. See check.mjs.
 */
import { send, watch, type WorldHost } from '../../../packages/unity/bridge/worldCopy';
import { CATALOG, incidentById, levelById, PLAY_INCIDENTS } from '../../../packages/client/src/content';
import {
  chaosBot,
  createShift,
  createWorld,
  DT,
  restoreShift,
  rookieBot,
  shiftSnapshot,
  shiftWorld,
  step,
  stepShift,
  type Frame,
  type Shift,
  type World,
} from '@ci/sim';

const g = globalThis as unknown as { hosts: { world: WorldHost }; check: unknown };
/** Rows of numbers the way the C# rules write them (snapshot.ts has the same). */
const rows = (_k: string, v: unknown): unknown =>
  v instanceof Float64Array ? { __f64: Array.from(v) } : v instanceof Uint8Array ? { __u8: Array.from(v) } : v; // prettier-ignore
const text = (x: unknown): string => JSON.stringify(x, rows);

g.check = {
  /**
   * `line` gets every text and what must come out of it, `now` is a clock. `content`: C# has the levels from the files.
   * Says how long a tick's text took to write.
   */
  run(call: string, seconds: number, content: boolean, line: (s: string) => void, now: () => number) {
    let copy = '';
    let anew = false;
    let took = 0;
    const times: number[] = [];
    const over = new Set<string>();
    let blend = 1;
    g.hosts = {
      world: {
        Knows: (kind, id) => over.has(kind + id) || (content && kind === 'level' && id in CATALOG.levels), // prettier-ignore
        Start: (s) => ([copy, anew, took] = [s, true, now()]),
        Tick: (s) => ([copy, anew, took] = [s, false, now()]),
        set Blend(k: number) {
          blend = k;
        },
        get Blend() {
          return blend;
        },
      },
    };
    const views = { applyFrame: (_f: Frame) => {} };
    watch(views);
    let seed = 5;
    const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

    const inc = incidentById(call);
    let shift: Shift | null = null;
    let w: World;
    if (call === 'shift') {
      shift = createShift(levelById('neighborhood'), { seed: 3, incidents: PLAY_INCIDENTS, names: ['Unit 12', 'Unit 14'], driverMode: 'random', twists: 'random', firstShift: true }); // prettier-ignore
      w = shiftWorld(shift);
    } else w = createWorld(levelById(inc.level), inc, { seed: 7, driverMode: 'random', twists: 'random', time: 'night' }); // prettier-ignore
    const wild = chaosBot(7);
    const plain = rookieBot(5);
    const tick = (calm: boolean) => {
      if (shift) {
        const at = shiftWorld(shift);
        stepShift(shift, [calm ? plain.input(shift, at) : wild(at, 0), wild(at, 1)]);
        w = shiftWorld(shift);
      } else step(w, wild(w, 0));
    };

    let of: World | null = null;
    let seen = 0;
    /** How many events of a world were sent when it was left: the town waits while a call runs. */
    const left = new Map<World, number>();
    let resync = false;
    const picture = (ticks: number, calm = false) => {
      for (let i = 0; i < ticks; i++) tick(calm);
      const last = w.frames.length - 1;
      const k = dice();
      if (last > 0) views.applyFrame({ ...w.frames[last]!, t: w.frames[last - 1]!.t + k * DT });
      copy = '';
      const from = now();
      send(w, shift);
      if (!copy) return line(JSON.stringify({ blend, ...(last > 0 ? { between: k } : {}) }));
      if (!anew) times.push(took - from);
      for (const [, kind, id] of copy.matchAll(/"(level|incident)":\{"id":"([^"]+)"/g)) over.add(kind! + id!);
      // Nothing of the past is new: not for a copy of the same call, and not for a town nobody has seen yet.
      if (w !== of && of) left.set(of, seen);
      if (w !== of && !resync) seen = left.get(w) ?? (w.t > 2 ? w.events.length : 0);
      const { level, site, incident, rng, rngFx, frames, officer, ...rest } = w;
      if (officer !== w.officers[0]) throw new Error('the officer is not the first');
      const { patrol: _p, call: _c, level: _l, rng: dealt, opts, calls, ...more } = shift ?? ({} as Shift);
      const { incidents: _i, ...how } = opts ?? {};
      line(
        text({
          copy,
          anew,
          ...(last > 0 ? { between: k } : {}),
          world: rest,
          rng: [rng.state(), rngFx.state()],
          frames: frames.slice(-2),
          news: w.events.length - seen,
          ...(w !== of ? { place: { level, site, incident } } : {}),
          ...(shift ? { shift: { ...more, opts: how, calls: calls.map(({ recording: _r, ...c }) => c) }, dealt: dealt.state(), onCall: shift.call === w } : {}), // prettier-ignore
        }),
      );
      [of, seen] = [w, w.events.length];
    };
    // 60 pictures a second and more, some of them late: none, one or two ticks each.
    const play = (s: number, calm = false) => {
      for (const till = w.t + s; w.t < till && !(shift && shift.ended);) {
        const was = w;
        picture(dice() < 0.5 ? 0 : dice() < 0.8 ? 1 : 2, calm);
        if (w !== was) break;
      }
    };
    play(seconds);
    if (shift) {
      // On to a call as fast as it goes, without looking; then watch it, and the way back to the town.
      for (let i = 0; i < 30 * 600 && !shift.call; i++) tick(true);
      if (!shift.call) throw new Error('the shift never came to a call');
      picture(0);
      play(seconds / 2, true);
      // A co-op resync in the middle of it.
      if (!shift.call) throw new Error('the call was over too soon');
      shift = restoreShift(
        shift.level,
        shift.opts.incidents,
        JSON.parse(JSON.stringify(shiftSnapshot(shift))),
      );
      w = shiftWorld(shift);
      resync = true;
      picture(0);
      resync = false;
      play(seconds / 2, true);
      for (let i = 0; i < 30 * 900 && shift.call; i++) tick(true);
      if (shift.call) throw new Error('the call never ended');
      picture(0);
      play(seconds / 2);
    }
    times.sort((a, b) => a - b);
    return times[times.length >> 1];
  },
};
