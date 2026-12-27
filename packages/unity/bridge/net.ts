/**
 * Co-op. The browser game's own net/coop.ts, unchanged, on a stand-in for the browser's `WebSocket`; Unity's side of it is
 * `globalThis.hosts.net` (Assets/Scripts/Net/Sockets.cs). What app.ts does around it is done here: a call that starts goes
 * on the screen, a call that ends or a line that drops never leaves you looking at a frozen one.
 */
// First: it changes how sines come out, also for what the other files work out while they load.
import './sums';
import './store';
import { open, playing } from './play';
import { ring } from './web';
import './line';
import { isFinished, shiftWorld, snapshot, stateHash, type MissionPick } from '@ci/sim';
import { createCoop, serverUrl } from '../../client/src/net/coop';
import { clearSeat, keepForLater } from '../../client/src/net/savedSeat';
import { lagReport } from '../../client/src/net/lag';

const g = globalThis as unknown as Record<string, unknown>;
let server: string | null = null;
/** What the player should read about the room. */
let text = '';
/** A co-op call is on the screen. */
let on = false;
const off = (why?: string) => {
  if (on) playing()?.stop();
  on = false;
  if (why) text = why;
};

const coop = createCoop(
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
  () => server ?? serverUrl({ protocol: 'app:', search: '' } as Location, null),
);
function begin(show: () => void, me: number, what: string): void {
  show();
  on = true;
  text = `On the ${what} as ${coop.names[me] ?? 'an officer'}.`;
}

const pick = (json?: string) => (json ? (JSON.parse(json) as MissionPick) : undefined);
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
