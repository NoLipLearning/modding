import {
  applyShiftTick,
  applyTick,
  restoreShift,
  shiftWorld,
  type Shift,
  type ShiftSnapshot,
  fromWire,
  NET_VERSION,
  predictOfficer,
  restore,
  toWire,
  viewAs,
  type ClientMsg,
  type MissionPick,
  type Officer,
  type PlayerInput,
  type RoomPlayer,
  type ServerMsg,
  type Snapshot,
  type WatchState,
  type WireInput,
  type World,
  fpvFlying,
  TAKEN_OVER,
} from '@ci/sim';
import { ALL_REAL, CATALOG } from '../content';
import { sameScene } from './sameScene';
import { LagMeter } from './lag';
import { clearSeat, keepForLater, newKey, savedSeat, saveSeat, SEAT_MS, takeLeft } from './savedSeat';

/** How many server ticks the jitter buffer aims to hold (2 = about 66 ms of smoothing). */
export const BUFFER_TARGET = 2;
/** Past this many (the game isn't pumping, say from the lobby), they are all played at once. */
const MAX_BUFFER = 30;

export type CoopStatus = 'idle' | 'connecting' | 'lobby' | 'playing' | 'ended' | 'closed';

export type CoopHooks = {
  /** The room changed (someone joined or left, the call started or ended). */
  onRoom(): void;
  /** A call starts (or you joined one under way): play `world` as officer `me`. */
  onStart(world: World, me: number): void;
  /** A Patrol Shift starts (or you joined one under way): play `shift` as officer `me`. */
  onStartShift(shift: Shift, me: number): void;
  /** The shift object was replaced (a resync); keep playing it. */
  onShift(shift: Shift): void;
  /** The world object was replaced (a resync); keep playing it. */
  onWorld(world: World): void;
  /** Something went wrong that the player should read (a bad code, a full room). */
  onError(text: string): void;
  /** The connection dropped. */
  onClose(): void;
  /** The host's incident video moved on: follow it (watching together). */
  onWatch?(state: WatchState): void;
  /** A guest following a replay still has the call locally if the socket drops. */
  watching?(): boolean;
  /** The call ended on the server (finished, or the host ended it early). */
  onEnd?(): void;
  /**
   * The line dropped mid-call and this copy of the call can't go on: it was over before you got back
   * in ('over', you are in the room's lobby), or the room is gone or full, or never answered ('gone').
   * 'back': it dropped while you were in the lobby, and you are in the room again.
   * 'reopened': the server restarted; the room is back under the same code, and the call starts over.
   */
  onStranded?(why: 'over' | 'gone' | 'back' | 'reopened'): void;
  /** Voice set-up data from another player. */
  onSignal?(from: string, data: unknown): void;
};

/** A server picked while playing: a host on this network (plan D5). Null: the usual one. */
let chosen: string | null = null;
export function useServer(url: string | null): void {
  chosen = url;
}

/**
 * Where the game server is: one picked with `useServer`; else `?server=` in the page URL; else,
 * when the game server itself served this page (the hosted game, marked by a `coop-server` meta tag), this same address; else this
 * host on port 8787 (running the game locally with `npm run server`).
 */
/** The online game (docs/hosting.md): where the desktop app plays co-op unless it hosts itself. */
const online: string =
  (import.meta.env?.VITE_GAME_URL as string | undefined) || 'https://critical-incident.onrender.com';

export function serverUrl(
  loc: Location = location,
  doc: Document | null = globalThis.document ?? null,
): string {
  if (chosen) return chosen;
  const fromUrl = new URLSearchParams(loc.search).get('server');
  if (fromUrl) return fromUrl;
  const proto = loc.protocol === 'https:' ? 'wss' : 'ws';
  const meta = doc?.querySelector('meta[name="coop-server"]')?.getAttribute('content');
  if (meta === 'same-origin') return `${proto}://${loc.host}/ws`;
  // Inside the desktop app the page has no web address of its own: use the online game's server.
  if (loc.protocol === 'app:') return online.replace(/^http/, 'ws').replace(/\/$/, '') + '/ws';
  return `${proto}://${loc.hostname || 'localhost'}:8787/ws`;
}

/** The join link for a room: this page with `?room=CODE`. */
export function joinLink(code: string, loc: Location = location): string {
  const u = new URL(loc.href);
  u.search = '';
  const keep = new URLSearchParams(loc.search);
  for (const k of ['server', 'test']) {
    const v = keep.get(k);
    if (v) u.searchParams.set(k, v);
  }
  u.searchParams.set('room', code);
  return u.toString();
}

function worldFrom(snap: Snapshot): World {
  const incident = [...CATALOG.incidents, ...ALL_REAL].find((i) => i.id === snap.incidentId);
  const level = CATALOG.levels[snap.levelId];
  if (!incident || !level) throw new Error(`this build has no ${snap.incidentId} on ${snap.levelId}`);
  return restore(level, incident, snap);
}

/** The same call further on: not another run of it that happens to have the same seed. */
const goesOn = (a: World, b: World) => sameScene(a, b) && (a.frames.at(-1)?.t ?? 0) <= b.t + 1e-6;

/** A call just built from a snapshot, not in use yet, takes over the film this page has of it (the recording, not how things stand). */
function keepFrames(old: World, fresh: World): void {
  if (goesOn(old, fresh)) fresh.frames = old.frames;
}

/** A snapshot leaves the films out (too big): the calls this player was on keep theirs. */
function keepFilms(old: Shift, fresh: Shift): void {
  fresh.calls.forEach((c, i) => {
    const was = old.calls[i];
    if (was?.recording && was.incidentId === c.incidentId && was.offeredAt === c.offeredAt)
      c.recording = was.recording;
  });
  if (fresh.call && old.call) keepFrames(old.call, fresh.call);
}

function shiftFrom(snap: ShiftSnapshot): Shift {
  const level = CATALOG.levels[snap.levelId];
  if (!level) throw new Error(`this build has no level ${snap.levelId}`);
  return restoreShift(level, CATALOG.incidents, snap);
}

/** After the connection drops: how often, and how many times, to try getting back in (as long as the seat is kept). */
export const REJOIN_MS = 3000;
export const REJOIN_TRIES = Math.ceil(SEAT_MS / REJOIN_MS);
/** Pings in a row (one every two seconds) with nothing at all from the server before the line counts as dead. */
const DEAD_PINGS = 5;

/**
 * One co-op connection. The server sends each tick's inputs; this steps the local copy of the
 * world with them, so everything on screen reads a normal world. Your own inputs go up as you
 * play, and until the server has used them your officer is drawn where they will take you.
 */
export function createCoop(hooks: CoopHooks, url: () => string = () => serverUrl(), rejoinMs = REJOIN_MS) {
  let ws: WebSocket | null = null;
  let status: CoopStatus = 'idle';
  let code = '';
  let you = '';
  let players: RoomPlayer[] = [];
  /** Each player's own ping average, as the server last passed it on (by id). */
  const mates = new Map<string, number>();
  let mission: MissionPick | null = null;
  /** A call is under way in the room, whether or not you are on it. */
  let roomPlaying = false;
  let world: World | null = null;
  /** On a co-op Patrol Shift: the shift (and `world` is whichever world it is in). */
  let shift: Shift | null = null;
  let me = -1;
  let names: string[] = [];
  let seq = 0;
  let pending: WireInput[] = [];
  let resyncing = false;
  let lastTickAt = 0;
  /**
   * Ticks from the server not yet played: the jitter buffer. Ticks often arrive in bunches over a
   * real connection; applied the moment they landed, everyone else jumped forward and then froze
   * (the rubberbanding in playtests). `pump` plays them out at the game's own pace instead.
   */
  const ticks: Extract<ServerMsg, { t: 'tick' }>[] = [];
  const lag = new LagMeter();
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const outbox: ClientMsg[] = [];
  /** The name you joined under, and how many tries are left to get back into a call that dropped. */
  let myName = '';
  /** This tab's secret for its seat: joining with it takes the seat back, even from its own dead line. */
  let key = '';
  let rejoinLeft = 0;
  let rejoinTimer: ReturnType<typeof setTimeout> | null = null;
  /** Trying to get back into a call, up to and including the last try. */
  let gettingBack = false;
  /** It dropped in the lobby: there is a room to get back to, but no call of yours. */
  let fromLobby = false;

  /** The server restarted and forgot the room: this copy of the game opened it again. */
  let reopened = false;
  /** Who was in the room before a page reload, host first. */
  let lastSeen: string[] = [];

  const seat = () => ({
    code,
    name: myName,
    key,
    lobby: status === 'lobby',
    ...(mission ? { mission } : {}),
    names: players.map((p) => p.name),
  });

  /** The connection dropped mid-call: join the same room again under the same name. */
  function tryRejoin(): void {
    rejoinTimer = null;
    if (status !== 'closed' || rejoinLeft <= 0 || !code) return;
    rejoinLeft--;
    open();
    send({ t: 'join', v: NET_VERSION, code, name: myName, key });
  }

  const send = (m: ClientMsg) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    else outbox.push(m);
  };

  function open(): void {
    if (ws && ws.readyState <= WebSocket.OPEN) return;
    status = 'connecting';
    const sock = new WebSocket(url());
    ws = sock;
    let unanswered = 0;
    sock.onopen = () => {
      for (const m of outbox.splice(0)) sock.send(JSON.stringify(m));
      pingTimer = setInterval(() => {
        // Wi-Fi that went away can leave a line open for minutes: hang up and dial again.
        if (++unanswered > DEAD_PINGS) {
          sock.close();
          return hungUp();
        }
        if (myName && code) saveSeat(seat());
        const s = lag.summary().ping;
        send({ t: 'ping', at: performance.now(), ...(s.samples ? { ms: s.avg } : {}) });
      }, 2000);
    };
    sock.onmessage = (ev) => {
      unanswered = 0;
      try {
        onMsg(JSON.parse(String(ev.data)) as ServerMsg);
      } catch (e) {
        hooks.onError((e as Error).message);
      }
    };
    const hungUp = (why?: CloseEvent) => {
      if (ws !== sock) return;
      if (pingTimer) clearInterval(pingTimer);
      const was = status;
      ws = null;
      status = 'closed';
      outbox.length = 0;
      // Mid-call the server keeps your officer for you: try to get back to them.
      const watching = (was === 'ended' || was === 'lobby') && hooks.watching?.();
      if ((was === 'playing' || was === 'lobby' || watching) && code && myName) {
        fromLobby = was === 'lobby' && !watching;
        // Playing on in another window: leave the seat to it.
        rejoinLeft = why?.code === TAKEN_OVER ? 0 : REJOIN_TRIES;
        gettingBack = true;
      }
      if (rejoinLeft > 0 && was !== 'idle') rejoinTimer = setTimeout(tryRejoin, rejoinMs);
      if (was !== 'idle') hooks.onClose();
      if (gettingBack && rejoinLeft <= 0) stranded('gone');
    };
    sock.onclose = hungUp;
  }

  function stranded(why: 'over' | 'gone'): void {
    if (!gettingBack) return;
    gettingBack = false;
    rejoinLeft = 0;
    const again = reopened && why === 'over';
    reopened = false;
    hooks.onStranded?.(again ? 'reopened' : why === 'over' && fromLobby ? 'back' : why);
  }

  /** Applies one tick from the server to the local copy of the call. */
  function applyServerTick(m: Extract<ServerMsg, { t: 'tick' }>): void {
    if (!world) return;
    names.push(...(m.joins ?? []));
    const ok = shift ? applyShiftTick(shift, m) : applyTick(world, m);
    if (shift) world = shiftWorld(shift);
    viewAs(world, me);
    const acked = m.acks[me] ?? 0;
    pending = pending.filter((w) => (w.q ?? 0) > acked);
    lastTickAt = performance.now();
    if (!ok && !resyncing) {
      resyncing = true;
      lag.resync();
      send({ t: 'resync' });
    }
  }

  /** Plays out every buffered tick at once (before a snapshot, an end or a new start). */
  function flush(): void {
    for (const t of ticks.splice(0)) applyServerTick(t);
  }

  function onMsg(m: ServerMsg): void {
    // Anything but a tick lands after the ticks that came before it.
    if (m.t !== 'tick' && m.t !== 'pong' && m.t !== 'signal') flush();
    switch (m.t) {
      case 'room':
        code = m.code;
        you = m.you;
        players = m.players;
        lastSeen = [];
        mission = m.mission;
        roomPlaying = m.playing;
        // The name the room gave you ("Officer 2"): your officer is kept under it.
        myName = players.find((p) => p.id === you)?.name ?? myName;
        saveSeat(seat());
        if (!m.playing && status !== 'ended') status = 'lobby';
        if (!m.playing) rejoinLeft = 0;
        hooks.onRoom();
        if (!m.playing) stranded('over');
        return;
      case 'start': {
        const [oldShift, oldWorld] = [shift, world];
        shift = m.shift ? shiftFrom(m.shift) : null;
        world = shift ? shiftWorld(shift) : worldFrom(m.snap!);
        // Back in after the line dropped: what this page filmed so far goes on, also for the shift's end.
        if (shift && oldShift) keepFilms(oldShift, shift);
        else if (!shift && oldWorld) keepFrames(oldWorld, world);
        me = m.you;
        names = m.names;
        rejoinLeft = 0;
        gettingBack = false;
        ticks.length = 0;
        pending = [];
        resyncing = false;
        viewAs(world, me);
        status = 'playing';
        lastTickAt = performance.now();
        if (shift) hooks.onStartShift(shift, me);
        else hooks.onStart(world, me);
        hooks.onRoom();
        return;
      }
      case 'tick':
        // Still on its way when you stepped out to the lobby.
        if (status !== 'playing') return;
        // Into the jitter buffer: `pump` plays them out one per tick (see there).
        ticks.push(m);
        if (ticks.length > MAX_BUFFER) flush();
        return;
      case 'snap': {
        if (status !== 'playing') return;
        if (m.shift) {
          const fresh = shiftFrom(m.shift);
          if (shift) keepFilms(shift, fresh);
          shift = fresh;
          world = shiftWorld(fresh);
          viewAs(world, me);
          resyncing = false;
          hooks.onShift(fresh);
          return;
        }
        const fresh = worldFrom(m.snap!);
        if (world) fresh.frames = world.frames;
        world = fresh;
        viewAs(world, me);
        resyncing = false;
        hooks.onWorld(world);
        return;
      }
      case 'end':
        // Seen from the lobby there is nothing to review.
        if (status !== 'playing') return;
        status = 'ended';
        hooks.onRoom();
        hooks.onEnd?.();
        return;
      case 'error':
        // The room went with the server: open it again under the same code for everybody.
        if (m.code === 'noRoom' && gettingBack && mission && !reopened) {
          reopened = true;
          const names = lastSeen.length ? lastSeen : players.map((p) => p.name);
          send({ t: 'host', v: NET_VERSION, name: myName, mission, key, again: { code, names } });
          return;
        }
        // The room is gone or full: no use knocking again.
        hooks.onError(m.text);
        if (m.code === 'noRoom' || m.code === 'full' || m.code === 'version') stranded('gone');
        return;
      case 'pong':
        lag.pong(performance.now() - m.at, m.load);
        if (m.mates) for (const x of m.mates) mates.set(x.id, x.ms);
        return;
      case 'watch':
        hooks.onWatch?.(m.state);
        return;
      case 'signal':
        hooks.onSignal?.(m.from, m.data);
        return;
    }
  }

  return {
    get status() {
      return status;
    },
    get code() {
      return code;
    },
    get players() {
      return players;
    },
    get mission() {
      return mission;
    },
    get isHost() {
      return players[0]?.id === you && !!you;
    },
    get world() {
      return world;
    },
    get shift() {
      return shift;
    },
    /** Your officer on the call (-1 before it starts). */
    get me() {
      return me;
    },
    /** Every officer's name, same order as `world.officers`. */
    get names() {
      return names;
    },
    get pingMs() {
      return lag.last;
    },
    /** A player's ping to the server in ms (yours is measured here), or undefined before one arrives. */
    pingOf(id: string): number | undefined {
      if (id === you && lag.last) return Math.round(lag.summary().ping.avg);
      return mates.get(id);
    },
    /** Ping, server load and resyncs for the lag readout. */
    get lag() {
      return lag;
    },
    /** Milliseconds since the last server tick arrived (smooths drawing between ticks). */
    /**
     * Called once per game tick: plays one buffered server tick, or more when the buffer has
     * grown past its target (catching up after a stall without falling ever further behind).
     */
    pump(): void {
      lag.buffer(ticks.length);
      if (ticks.length) applyServerTick(ticks.shift()!);
      while (ticks.length > BUFFER_TARGET) applyServerTick(ticks.shift()!);
    },
    /** Server ticks waiting in the jitter buffer (tests). */
    get buffered(): number {
      return ticks.length;
    },
    sinceTick(): number {
      return performance.now() - lastTickAt;
    },
    /** True while it is trying to get back into a call after the connection dropped. */
    get rejoining(): boolean {
      return status !== 'playing' && rejoinLeft > 0;
    },
    /** After a page reload: back into the room this tab was in. False when there is none. */
    comeBack(): boolean {
      const was = savedSeat();
      if (!was || status !== 'idle') return false;
      ({ code, name: myName, key, lobby: fromLobby } = was);
      mission = was.mission ?? null;
      lastSeen = was.names ?? [];
      // This tab has it: another one must not find it as well.
      takeLeft(code, myName);
      status = 'closed';
      gettingBack = true;
      rejoinLeft = REJOIN_TRIES;
      tryRejoin();
      return true;
    },
    host(name: string, pick: MissionPick): void {
      myName = name;
      key = newKey();
      gettingBack = false;
      rejoinLeft = 0;
      open();
      send({ t: 'host', v: NET_VERSION, name, mission: pick, key });
    },
    join(roomCode: string, name: string): void {
      const room = roomCode.trim().toUpperCase();
      myName = name;
      key = takeLeft(room, name) ?? newKey();
      gettingBack = false;
      rejoinLeft = 0;
      open();
      send({ t: 'join', v: NET_VERSION, code: room, name, key });
    },
    /** Host only: start the call (again). */
    start(pick?: MissionPick): void {
      send(pick ? { t: 'start', mission: pick } : { t: 'start' });
    },
    /** Your player id in the room. */
    get id() {
      return you;
    },
    /** Sends voice set-up data to one other player. */
    signal(to: string, data: unknown): void {
      send({ t: 'signal', to, data });
    },
    /** Sends this tick's input (call it at the sim's 30 Hz). */
    sendInput(input: PlayerInput): void {
      if (status !== 'playing') return;
      const w = { ...toWire(input), q: ++seq };
      pending.push(w);
      if (pending.length > 60) pending.shift();
      send({ t: 'input', input: w });
    },
    /** Your officer moved through the inputs the server hasn't used yet. */
    predicted(): Officer | null {
      // In a car seat the car moves you, and the server's next tick is close enough.
      if (!world || me < 0 || world.officers[me]?.seated) return null;
      // With the goggles on your keys fly the drone, and your officer stands still.
      if (fpvFlying(world)) return null;
      return predictOfficer(
        world,
        me,
        pending.map((w) => fromWire(w)),
      );
    },
    /** Host only: tell the room where the incident video is. */
    watch(state: WatchState): void {
      send({ t: 'watch', state });
    },
    /** Host only: end the call for everyone and go back to the lobby. */
    stop(): void {
      send({ t: 'stop' });
    },
    /** The line dropped while you were in the lobby, and it is trying to get you back in the room. */
    get inLobbyDrop(): boolean {
      return gettingBack && fromLobby;
    },
    /** You are in the lobby while the others are on a call you can get into. */
    get canStepIn(): boolean {
      return status === 'lobby' && roomPlaying;
    },
    /** Out of the call and into the lobby: your officer waits for you, safe. */
    stepOut(): void {
      if (status !== 'playing') return;
      send({ t: 'seat', on: false });
      status = 'lobby';
      ticks.length = 0;
      pending = [];
      world = null;
      shift = null;
      me = -1;
      hooks.onRoom();
    },
    /** Back into the call from the lobby. */
    stepIn(): void {
      send({ t: 'seat', on: true });
    },
    leave(): void {
      clearSeat();
      if (code) keepForLater(seat());
      status = 'idle';
      rejoinLeft = 0;
      gettingBack = false;
      // A room asked for but never opened must not be opened by the next connection.
      outbox.length = 0;
      if (rejoinTimer) clearTimeout(rejoinTimer);
      rejoinTimer = null;
      ticks.length = 0;
      const sock = ws;
      ws = null;
      if (pingTimer) clearInterval(pingTimer);
      sock?.close();
      world = null;
      shift = null;
      me = -1;
      players = [];
      code = '';
    },
  };
}
export type Coop = ReturnType<typeof createCoop>;
