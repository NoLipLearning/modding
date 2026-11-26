import {
  applyTick,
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
  type WireInput,
  type World,
} from '@ci/sim';
import { CATALOG } from '../content';

export type CoopStatus = 'idle' | 'connecting' | 'lobby' | 'playing' | 'ended' | 'closed';

export type CoopHooks = {
  /** The room changed (someone joined or left, the call started or ended). */
  onRoom(): void;
  /** A call starts (or you joined one under way): play `world` as officer `me`. */
  onStart(world: World, me: number): void;
  /** The world object was replaced (a resync); keep playing it. */
  onWorld(world: World): void;
  /** Something went wrong that the player should read (a bad code, a full room). */
  onError(text: string): void;
  /** The connection dropped. */
  onClose(): void;
  /** Voice set-up data from another player. */
  onSignal?(from: string, data: unknown): void;
};

/** Where the game server is: `?server=` in the page URL, else this host on port 8787. */
export function serverUrl(loc: Location = location): string {
  const fromUrl = new URLSearchParams(loc.search).get('server');
  if (fromUrl) return fromUrl;
  const proto = loc.protocol === 'https:' ? 'wss' : 'ws';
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
  const incident = CATALOG.incidents.find((i) => i.id === snap.incidentId);
  const level = CATALOG.levels[snap.levelId];
  if (!incident || !level) throw new Error(`this build has no ${snap.incidentId} on ${snap.levelId}`);
  return restore(level, incident, snap);
}

/**
 * One co-op connection. The server sends each tick's inputs; this steps the local copy of the
 * world with them, so everything on screen reads a normal world. Your own inputs go up as you
 * play, and until the server has used them your officer is drawn where they will take you.
 */
export function createCoop(hooks: CoopHooks, url: () => string = () => serverUrl()) {
  let ws: WebSocket | null = null;
  let status: CoopStatus = 'idle';
  let code = '';
  let you = '';
  let players: RoomPlayer[] = [];
  let mission: MissionPick | null = null;
  let world: World | null = null;
  let me = -1;
  let names: string[] = [];
  let seq = 0;
  let pending: WireInput[] = [];
  let resyncing = false;
  let lastTickAt = 0;
  let pingMs = 0;
  let pingTimer: ReturnType<typeof setInterval> | null = null;
  const outbox: ClientMsg[] = [];

  const send = (m: ClientMsg) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    else outbox.push(m);
  };

  function open(): void {
    if (ws && ws.readyState <= WebSocket.OPEN) return;
    status = 'connecting';
    const sock = new WebSocket(url());
    ws = sock;
    sock.onopen = () => {
      for (const m of outbox.splice(0)) sock.send(JSON.stringify(m));
      pingTimer = setInterval(() => send({ t: 'ping', at: performance.now() }), 2000);
    };
    sock.onmessage = (ev) => {
      try {
        onMsg(JSON.parse(String(ev.data)) as ServerMsg);
      } catch (e) {
        hooks.onError((e as Error).message);
      }
    };
    sock.onclose = () => {
      if (ws !== sock) return;
      if (pingTimer) clearInterval(pingTimer);
      const was = status;
      ws = null;
      status = 'closed';
      outbox.length = 0;
      if (was !== 'idle') hooks.onClose();
    };
  }

  function onMsg(m: ServerMsg): void {
    switch (m.t) {
      case 'room':
        code = m.code;
        you = m.you;
        players = m.players;
        mission = m.mission;
        if (!m.playing && status !== 'ended') status = 'lobby';
        hooks.onRoom();
        return;
      case 'start':
        world = worldFrom(m.snap);
        me = m.you;
        names = m.names;
        pending = [];
        resyncing = false;
        viewAs(world, me);
        status = 'playing';
        lastTickAt = performance.now();
        hooks.onStart(world, me);
        hooks.onRoom();
        return;
      case 'tick': {
        if (!world) return;
        names.push(...(m.joins ?? []));
        const ok = applyTick(world, m);
        viewAs(world, me);
        const acked = m.acks[me] ?? 0;
        pending = pending.filter((w) => (w.q ?? 0) > acked);
        lastTickAt = performance.now();
        if (!ok && !resyncing) {
          resyncing = true;
          send({ t: 'resync' });
        }
        return;
      }
      case 'snap': {
        const fresh = worldFrom(m.snap);
        if (world) fresh.frames = world.frames;
        world = fresh;
        viewAs(world, me);
        resyncing = false;
        hooks.onWorld(world);
        return;
      }
      case 'end':
        status = 'ended';
        hooks.onRoom();
        return;
      case 'error':
        hooks.onError(m.text);
        return;
      case 'pong':
        pingMs = performance.now() - m.at;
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
    /** Your officer on the call (-1 before it starts). */
    get me() {
      return me;
    },
    /** Every officer's name, same order as `world.officers`. */
    get names() {
      return names;
    },
    get pingMs() {
      return pingMs;
    },
    /** Milliseconds since the last server tick arrived (smooths drawing between ticks). */
    sinceTick(): number {
      return performance.now() - lastTickAt;
    },
    host(name: string, pick: MissionPick): void {
      open();
      send({ t: 'host', v: NET_VERSION, name, mission: pick });
    },
    join(roomCode: string, name: string): void {
      open();
      send({ t: 'join', v: NET_VERSION, code: roomCode.trim().toUpperCase(), name });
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
      if (!world || me < 0) return null;
      return predictOfficer(
        world,
        me,
        pending.map((w) => fromWire(w)),
      );
    },
    leave(): void {
      status = 'idle';
      const sock = ws;
      ws = null;
      if (pingTimer) clearInterval(pingTimer);
      sock?.close();
      world = null;
      me = -1;
      players = [];
      code = '';
    },
  };
}
export type Coop = ReturnType<typeof createCoop>;
