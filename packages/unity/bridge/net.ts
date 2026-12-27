/**
 * Co-op. The browser game's own net/coop.ts, unchanged, on a stand-in for the browser's `WebSocket`; Unity's side of it is
 * `globalThis.hosts.net` (Assets/Scripts/Net/Sockets.cs). What app.ts does around it is done here: a call that starts goes
 * on the screen, a call that ends or a line that drops never leaves you looking at a frozen one.
 */
// First: it changes how sines come out, also for what the other files work out while they load.
import './sums';
import './store';
import { open, playing } from './play';
import { clock } from './page';
import { ring } from './web';
import { isFinished, shiftWorld, snapshot, stateHash, type MissionPick } from '@ci/sim';
import { createCoop, serverUrl } from '../../client/src/net/coop';
import { clearSeat, keepForLater } from '../../client/src/net/savedSeat';
import { lagReport } from '../../client/src/net/lag';

type Host = {
  Open(url: string): number;
  Send(id: number, text: string): void;
  Close(id: number, code: number, why: string): void;
  Take(id: number): string | null;
  Random(bytes: number): string;
  readonly Waited: number;
};
type Any = Record<string, unknown>;
const g = globalThis as unknown as Any;
const host = () => (g.hosts as { net?: Host } | undefined)?.net;

/** The part of a browser's `WebSocket` that coop.ts uses. What comes in is heard at the start of a picture. */
class Line {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = Line.CONNECTING;
  onopen: ((e: Any) => void) | null = null;
  onmessage: ((e: Any) => void) | null = null;
  onclose: ((e: Any) => void) | null = null;
  onerror: ((e: Any) => void) | null = null;
  private readonly id: number;
  private readonly look: ReturnType<typeof setInterval>;
  constructor(readonly url: string) {
    const to = host();
    if (!to) throw new Error('co-op needs hosts.net');
    this.id = to.Open(url);
    this.look = setInterval(() => this.hear(to), 0);
  }
  private hear(from: Host): void {
    for (let s = from.Take(this.id); s !== null && s !== undefined; s = from.Take(this.id)) {
      // Heard now, but it came a moment ago: a ping must not count the wait for this picture.
      const now = clock.now;
      clock.now -= Math.min(from.Waited / 1000, 0.25);
      try {
        this.happened(s);
      } finally {
        clock.now = now;
      }
    }
  }
  private happened(s: string): void {
    if (s[0] === 'm') {
      if (this.readyState === Line.OPEN) this.onmessage?.({ type: 'message', data: s.slice(1) });
      return;
    }
    if (s[0] === 'o') {
      if (this.readyState !== Line.CONNECTING) return;
      this.readyState = Line.OPEN;
      this.onopen?.({ type: 'open' });
      return;
    }
    clearInterval(this.look);
    this.readyState = Line.CLOSED;
    const [, code, reason] = /^c(\d+) ?([^]*)$/.exec(s)!;
    if (code === '1006') this.onerror?.({ type: 'error' });
    this.onclose?.({ type: 'close', code: Number(code), reason, wasClean: code !== '1006' });
  }
  send(text: string): void {
    if (this.readyState === Line.CONNECTING) throw new Error('the line is not open yet');
    if (this.readyState === Line.OPEN) host()?.Send(this.id, text);
  }
  close(code = 1000, why = ''): void {
    if (this.readyState >= Line.CLOSING) return;
    this.readyState = Line.CLOSING;
    host()?.Close(this.id, code, why);
  }
}
g.WebSocket ??= Line;
/** Only for the secret of your seat (savedSeat.ts). */
g.crypto ??= {
  getRandomValues(to: Uint8Array) {
    const hex = host()!.Random(to.length);
    for (let i = 0; i < to.length; i++) to[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return to;
  },
};

let server: string | null = null;
const online = () => server ?? serverUrl({ protocol: 'app:', search: '' } as Location, null);
/** What the player should read about the room. */
let text = '';
/** A co-op call is on the screen. */
let on = false;
const off = (why?: string) => {
  if (on) playing()?.stop();
  on = false;
  if (why) text = why;
};

export const coop = createCoop(
  {
    onRoom() {},
    onStart: (w, me) => begin(() => open(w, coop), me, 'call'),
    onStartShift: (s, me) => begin(() => open(shiftWorld(s), coop, s), me, 'shift'),
    onWorld: (w) => playing()?.replaceWorld(w),
    onShift: (s) => playing()?.replaceShift(s),
    onError: (why) => void (text = why),
    onEnd() {
      const [shift, world] = [playing()?.shift, playing()?.world];
      // A call that finished by itself stays, for its review. One the host ended goes.
      setTimeout(() => {
        const p = playing();
        if (!on || p?.shift !== shift || (!shift && p?.world !== world)) return;
        if (shift ? shift.ended : !!world && isFinished(world)) return;
        off('The host ended the call. Back in the lobby.');
      }, 400);
    },
    onClose: () =>
      void (text = coop.rejoining
        ? 'Connection lost. Your seat is saved. Getting you back in.'
        : 'Disconnected from the co-op server.'),
    onStranded(why) {
      if (why === 'back') return void (text = 'You are back in the room.');
      if (why === 'gone') coop.leave();
      off(
        why === 'over'
          ? 'The call ended while you were away. Back in the lobby.'
          : why === 'reopened'
            ? 'Your room had closed. It is open again with the same code, so start the call again.'
            : 'The room is gone, so the call could not go on. Host a new one or join a friend.',
      );
    },
  },
  // The online game's server, unless the player picked another one.
  online,
);
function begin(show: () => void, me: number, what: string): void {
  show();
  on = true;
  text = `On the ${what} as ${coop.names[me] ?? 'an officer'}.`;
}

const pick = (json?: string) => (json ? (JSON.parse(json) as MissionPick) : undefined);
/** What the lobby (menus.ts) needs of all this: the line for the player, and whether the server answers. */
export const lobby = {
  text: (): string => text,
  answers: (): Promise<boolean> =>
    new Promise((ok) => {
      const to = new Line(online());
      const end = (yes: boolean) => (ok(yes), to.close());
      to.onopen = () => end(true);
      to.onclose = () => end(false);
      setTimeout(() => end(false), 8000);
    }),
};
const door = {
  /** Another server than the online one: `ws://192.168.1.20:8787/ws`. Empty: the online one again. */
  server: (url: string): void => void (server = url || null),
  /** Opens a room. `mission` is a MissionPick (packages/sim/src/net.ts), such as {"incidentId":"traffic-stop"}. */
  host(name: string, mission: string): void {
    text = '';
    coop.host(name, pick(mission)!);
  },
  join(code: string, name: string): void {
    text = '';
    coop.join(code, name);
  },
  /**
   * Once, when the game starts: back into the room it was in when it fell over or lost its power, if that was less than
   * ten minutes ago. False when there is none.
   */
  comeBack: (): boolean => coop.comeBack(),
  /** The game is being closed: typing the same code and name within ten minutes finds the same officer. */
  bye(): void {
    keepForLater();
    clearSeat();
  },
  /** Host only: starts the call, or another one. */
  start: (mission?: string): void => coop.start(pick(mission)),
  /** Host only: ends it for everybody. */
  stop: (): void => coop.stop(),
  /** To the lobby while the others play on, and back in. */
  stepOut(): void {
    coop.stepOut();
    off();
  },
  stepIn: (): void => coop.stepIn(),
  leave(): void {
    coop.leave();
    off();
  },
  /** Once a picture while no call is on the screen: `stage.draw` does this by itself, but needs a call to draw. */
  wait: (now: number): void => ring(now),
  /** Is there a co-op call to draw? */
  on: (): boolean => on,
  /** Everything a lobby and the line under the radio show. */
  state(): string {
    const s = coop.lag.summary();
    return JSON.stringify({
      status: coop.status,
      code: coop.code,
      host: coop.isHost,
      me: coop.me,
      names: coop.names,
      players: coop.players.map((p) => ({
        name: p.name,
        host: p.host,
        playing: p.oi >= 0,
        ping: coop.pingOf(p.id),
      })),
      mission: coop.mission,
      canStepIn: coop.canStepIn,
      rejoining: coop.rejoining,
      text,
      on,
      ping: s.ping.avg,
      grade: s.grade,
      verdict: s.verdict,
      resyncs: s.resyncs,
    });
  },
  /** What "Copy lag report" copies. */
  report: (): string =>
    lagReport(coop.lag.summary(), { room: coop.code, players: coop.names.length, when: new Date() }),
  /** For the check: where this copy of the call is, in short, and a sum over everything in it. */
  hash: (): string => (coop.world ? `${coop.world.tick} ${stateHash(coop.world)}` : ''),
  whole: (): string => (coop.world ? JSON.stringify(snapshot(coop.world)) : ''),
};
g.coop = door;
export type CoopDoor = typeof door;
