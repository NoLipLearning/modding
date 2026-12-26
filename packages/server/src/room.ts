import {
  addOfficer,
  addShiftOfficer,
  setOfficerAway,
  setShiftOfficerAway,
  cleanAct,
  cleanMods,
  createShift,
  shiftHash,
  shiftSnapshot,
  shiftWorld,
  stepShift,
  type Shift,
  ClientMsgSchema,
  createWorld,
  HORDE_INCIDENT,
  hordeIncident,
  DT,
  fromWire,
  HASH_EVERY,
  InputQueue,
  isFinished,
  MAX_OFFICERS,
  NET_VERSION,
  snapshot,
  stateHash,
  stepAll,
  type ClientMsg,
  type MissionPick,
  type ServerLoad,
  type ServerMsg,
  type WireInput,
  type World,
} from '@ci/sim';
import type { Content } from './content';

export type Send = (msg: ServerMsg) => void;

/** One connected player. `oi` is their officer on the current call (-1 before it starts). */
/** `ms`: the player's own last reported ping average (for the lobby's connection column). */
type Peer = {
  id: string;
  name: string;
  send: Send;
  /** Hangs up on this player's line (it was replaced by a newer one). */
  drop: () => void;
  room: Room | null;
  oi: number;
  ms?: number;
  /** Their secret for taking their seat back (see `ClientMsg`). */
  key?: string;
  /** How long they have been in this room compared with the others (0 opened it): the lowest is the host. */
  rank?: number;
  /** Their last input, to tell someone at the keys from a tab left open. */
  last?: string;
};

/** Letters that can't be misread for each other (no I, O, 0 or 1). */
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;

/** An empty room is kept this long (server ticks: ten minutes), so friends who all drop out can get back in. */
export const EMPTY_TICKS = (10 * 60) / DT;
/** A room where nobody has touched anything for this long (five minutes) doesn't hold back an update. */
export const QUIET_TICKS = (5 * 60) / DT;

/**
 * A co-op room: a short join code, up to five players, and the call they play. The host picks
 * the mission and starts it. Players who join while a call is under way get an officer of their
 * own next tick. A player who leaves mid-call leaves their officer standing where they were, safe
 * from harm, and gets the same officer back if they join again (their game remembers a secret for it).
 */
export class Room {
  readonly players: Peer[] = [];
  /** The world being played: the call, or on a Patrol Shift whichever world the shift is in. */
  world: World | null = null;
  /** Set while the room plays a Patrol Shift instead of one call. */
  shift: Shift | null = null;
  private queues: InputQueue[] = [];
  private joining: Peer[] = [];
  /** Officers whose player left mid-call, by player name: the seat they get back on rejoining, and the secret it takes. */
  private vacant = new Map<string, { oi: number; key?: string }>();
  /** Players on their way back to their old officer, seated next tick. */
  private returning: { p: Peer; oi: number }[] = [];
  /** Officers that became empty since the last tick. */
  private left: number[] = [];
  private playing = false;
  /**
   * Everybody who has been in this room, in the order they came. Whoever opened it is the host again when
   * they are back from a reload or a dropped line. Without a key: a name from before the server restarted.
   */
  private readonly came: { name: string; key?: string }[];
  /** Ticks since the last player left; the call waits meanwhile. */
  emptyFor = 0;
  /** Ticks since anybody here did something. */
  quietFor = 0;

  constructor(
    private readonly lobby: Lobby,
    readonly code: string,
    public mission: MissionPick,
    /** The room was here before the server restarted: who was in it, host first. */
    before: readonly string[] = [],
  ) {
    this.came = before.map((name) => ({ name }));
  }

  /** Their place in the order people came, now or the first time. */
  private rankOf(p: Peer): number {
    let i = p.key ? this.came.findIndex((c) => c.key === p.key) : -1;
    if (i < 0) i = this.came.findIndex((c) => !c.key && c.name === p.name);
    if (i < 0) i = this.came.push({ name: p.name }) - 1;
    if (p.key) this.came[i]!.key = p.key;
    return i;
  }

  get host(): Peer | undefined {
    return this.players[0];
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  /** Officers on the call, counting players who have left (their officer stays). */
  private get seats(): number {
    return Math.max(this.players.length, (this.world?.officers.length ?? 0) + this.joining.length);
  }

  add(p: Peer): boolean {
    if (this.players.length >= MAX_OFFICERS) return false;
    // Someone who dropped out comes back to their own officer, even when every seat is taken.
    const mine = p.key && this.playing ? [...this.vacant].find(([, v]) => v.key === p.key) : undefined;
    if (mine) p.name = mine[0];
    // Seats are kept by name, so two players here never share one ("Officer" is the default name),
    // and nobody gets the seat of someone who dropped by typing the same name.
    const taken = (name: string) =>
      this.players.some((x) => x.name === name) || (this.playing && !this.mayTake(p, name));
    if (taken(p.name)) {
      let n = 2;
      while (taken(`${p.name} ${n}`)) n++;
      p.name = `${p.name} ${n}`;
    }
    const old = this.playing ? this.vacant.get(p.name) : undefined;
    if (old === undefined && this.playing && this.seats >= MAX_OFFICERS) return false;
    p.rank = this.rankOf(p);
    this.players.push(p);
    this.players.sort((a, b) => a.rank! - b.rank!);
    this.emptyFor = 0;
    this.quietFor = 0;
    p.room = this;
    p.oi = -1;
    this.seat(p);
    this.sendRoom();
    return true;
  }

  /**
   * A player joined again while their old line still looked alive (dead wifi): the new line gets
   * the seat, the old one is hung up on.
   */
  takeOver(p: Peer): void {
    const old = p.key ? this.players.find((x) => x.key === p.key) : undefined;
    if (!old || old === p) return;
    this.remove(old);
    p.name = old.name;
    old.drop();
    this.add(p);
  }

  /** A seat kept with a secret goes only to whoever has it. */
  private mayTake(p: Peer, name: string): boolean {
    const seat = this.vacant.get(name);
    return !seat?.key || seat.key === p.key;
  }

  /** Puts them in the call next tick: back in their own officer, or in a new one. */
  private seat(p: Peer): void {
    if (!this.playing) return;
    const old = this.vacant.get(p.name);
    if (old === undefined) {
      this.joining.push(p);
      return;
    }
    this.vacant.delete(p.name);
    this.returning.push({ p, oi: old.oi });
  }

  /** Stepped back in from the lobby. False when every seat is taken. */
  stepIn(p: Peer): boolean {
    if (!this.playing || p.oi >= 0 || this.joining.includes(p) || this.returning.some((r) => r.p === p))
      return true;
    const officers = (this.world?.officers.length ?? 0) + this.joining.length;
    if (!this.vacant.has(p.name) && officers >= MAX_OFFICERS) return false;
    this.seat(p);
    return true;
  }

  /** Stepped out to the lobby, still in the room: their officer waits, safe, like a dropped player's. */
  stepOut(p: Peer): void {
    if (!this.playing) return;
    this.unseat(p);
    this.sendRoom();
  }

  /** Holds a dropped player's officer under their name (a second drop with the same name keeps its own seat). */
  private park(p: Peer, oi: number): void {
    const other = this.vacant.has(p.name) && this.vacant.get(p.name)!.oi !== oi;
    this.vacant.set(other ? `${p.name}#${oi}` : p.name, { oi, key: p.key });
  }

  remove(p: Peer): void {
    const i = this.players.indexOf(p);
    if (i < 0) return;
    this.players.splice(i, 1);
    this.unseat(p);
    p.room = null;
    this.sendRoom();
  }

  private unseat(p: Peer): void {
    this.joining = this.joining.filter((x) => x !== p);
    // Their officer stops where they are, stands still and cannot be hurt until they come back.
    if (this.world && this.playing && p.oi >= 0) {
      this.queues[p.oi] = idleQueue(this.world, p.oi);
      this.park(p, p.oi);
      this.left.push(p.oi);
    }
    // Gone again before they were seated: the seat stays theirs.
    const back = this.returning.find((r) => r.p === p);
    if (back) {
      this.park(p, back.oi);
      this.returning = this.returning.filter((r) => r !== back);
    }
    p.oi = -1;
  }

  /** The host ended the call early: everyone goes back to the lobby (the room stays open). */
  stop(): void {
    if (!this.playing) return;
    this.playing = false;
    for (const p of this.players) p.send({ t: 'end' });
    this.sendRoom();
  }

  /** Builds the call and puts every player in it. Also restarts a call that has ended. */
  start(pick: MissionPick = this.mission): string | null {
    const { catalog, real, equipment, ragdolls } = this.lobby.content;
    const id = pick.horde ? HORDE_INCIDENT : pick.incidentId;
    const found = catalog.incidents.find((x) => x.id === id) ?? real.find((x) => x.id === id);
    const incident = found && pick.horde ? hordeIncident(found) : found;
    const level =
      incident &&
      catalog.levels[
        pick.act ? 'neighborhood' : pick.horde ? incident.level : (pick.levelId ?? incident.level)
      ];
    if (!incident || !level) return `no mission "${pick.incidentId}"`;
    // A Real Call goes the way it went in the video, whatever the host's settings say.
    const driverMode = incident.real ? 'asHappened' : (pick.driverMode ?? 'random');
    if (pick.shift) return this.startShift(pick);
    let world: World;
    try {
      world = createWorld(level, incident, {
        seed: pick.seed ?? this.lobby.seed(),
        driverMode,
        twists: driverMode === 'asHappened' ? 'asHappened' : 'random',
        ragdoll: ragdolls[pick.ragdoll ?? 'floppy'],
        equipment,
        ...(pick.horde ? { horde: true } : {}),
        ...(pick.act ? { patrol: true, act: cleanAct(pick.act) } : {}),
      });
    } catch (e) {
      return (e as Error).message;
    }
    this.mission = pick;
    this.shift = null;
    world.officers[0]!.name = this.players[0]!.name;
    this.players.forEach((p, i) => {
      if (i > 0) addOfficer(world, p.name);
      p.oi = i;
    });
    this.world = world;
    this.queues = world.officers.map((_o, i) => idleQueue(world, i));
    this.joining = [];
    this.vacant.clear();
    this.returning = [];
    this.left = [];
    this.playing = true;
    const snap = snapshot(world);
    const names = world.officers.map((o) => o.name!);
    for (const p of this.players) p.send({ t: 'start', snap, you: p.oi, names });
    this.sendRoom();
    return null;
  }

  /** A Patrol Shift for everyone in the room, on the patrol map (or `pick.levelId`). */
  private startShift(pick: MissionPick): string | null {
    const { catalog, equipment, ragdolls } = this.lobby.content;
    const level = catalog.levels[pick.levelId ?? 'neighborhood'];
    if (!level) return `no level "${pick.levelId}"`;
    let shift: Shift;
    try {
      shift = createShift(level, {
        seed: pick.seed ?? this.lobby.seed(),
        incidents: catalog.incidents.filter((i) => !i.tutorial && !i.case),
        names: this.players.map((p) => p.name),
        ...(pick.shift?.length ? { length: pick.shift.length } : {}),
        ...(pick.shift?.pursuitRun ? { pursuitRun: true } : {}),
        ...(pick.shift?.freeRoam ? { freeRoam: true } : {}),
        ...(pick.shift?.mods?.length ? { mods: cleanMods(pick.shift.mods) } : {}),
        driverMode: pick.driverMode ?? 'random',
        twists: 'random',
        ragdoll: ragdolls[pick.ragdoll ?? 'floppy'],
        equipment,
      });
    } catch (e) {
      return (e as Error).message;
    }
    this.mission = pick;
    this.shift = shift;
    const world = shiftWorld(shift);
    this.world = world;
    this.players.forEach((p, i) => (p.oi = i));
    this.queues = world.officers.map((_o, i) => idleQueue(world, i));
    this.joining = [];
    this.vacant.clear();
    this.returning = [];
    this.left = [];
    this.playing = true;
    const snap = shiftSnapshot(shift);
    const names = world.officers.map((o) => o.name!);
    for (const p of this.players) p.send({ t: 'start', shift: snap, you: p.oi, names });
    this.sendRoom();
    return null;
  }

  input(p: Peer, input: WireInput): void {
    if (this.playing && p.oi >= 0) this.queues[p.oi]?.push(input);
  }

  /** One server tick: seat new players, step the world with everyone's input, tell everyone. */
  tick(): void {
    const world = this.world;
    if (!world || !this.playing) return;
    // Nobody at the controls (all dropped, or in the lobby): the call waits for them.
    if (!this.joining.length && !this.returning.length && !this.players.some((p) => p.oi >= 0)) return;
    const joined = this.joining.splice(0);
    const shift = this.shift;
    for (const p of joined) {
      p.oi = shift ? addShiftOfficer(shift, p.name) : addOfficer(world, p.name);
      this.queues[p.oi] = idleQueue(world, p.oi);
    }
    const away = this.left.splice(0);
    const back = this.returning.splice(0);
    const setAway = (oi: number, on: boolean) =>
      shift ? setShiftOfficerAway(shift, oi, on) : setOfficerAway(world, oi, on);
    for (const oi of away) setAway(oi, true);
    for (const r of back) {
      r.p.oi = r.oi;
      this.queues[r.oi] = idleQueue(world, r.oi);
      setAway(r.oi, false);
    }
    const fresh = [...joined, ...back.map((r) => r.p)];
    // The AI backup officer has no player: he gets an idle queue nobody fills (he ignores it).
    const inputs = world.officers.map((_o, i) => (this.queues[i] ??= idleQueue(world, i)).take());
    if (shift) {
      stepShift(
        shift,
        inputs.map((w) => fromWire(w)),
      );
      // A call started or ended: everyone moves to the shift's new world.
      this.world = shiftWorld(shift);
    } else
      stepAll(
        world,
        inputs.map((w) => fromWire(w)),
      );
    const tick = shift ? shift.tick : world.tick;
    const msg: ServerMsg = {
      t: 'tick',
      tick,
      // The counts go back in `acks`; nobody else needs them.
      inputs: inputs.map(({ q: _q, ...w }) => w),
      acks: this.queues.map((q) => q.acked),
      ...(joined.length ? { joins: joined.map((p) => p.name) } : {}),
      ...(away.length ? { away } : {}),
      ...(back.length ? { back: back.map((r) => r.oi) } : {}),
      ...(tick % HASH_EVERY === 0 ? { hash: shift ? shiftHash(shift) : stateHash(world) } : {}),
    };
    for (const p of this.players) if (p.oi >= 0 && !fresh.includes(p)) p.send(msg);
    if (fresh.length) {
      const now = this.world!;
      const names = now.officers.map((o) => o.name!);
      const start = shift ? { shift: shiftSnapshot(shift) } : { snap: snapshot(now) };
      for (const p of fresh) p.send({ t: 'start', ...start, you: p.oi, names });
      this.sendRoom();
    }
    if (shift ? shift.ended : isFinished(world)) {
      this.playing = false;
      for (const p of this.players) p.send({ t: 'end' });
      this.sendRoom();
    }
  }

  resync(p: Peer): void {
    if (!this.world || !this.playing || p.oi < 0) return;
    if (this.shift) p.send({ t: 'snap', shift: shiftSnapshot(this.shift), tick: this.shift.tick });
    else p.send({ t: 'snap', snap: snapshot(this.world), tick: this.world.tick });
  }

  signal(from: Peer, to: string, data: unknown): void {
    this.players.find((x) => x.id === to)?.send({ t: 'signal', from: from.id, data });
  }

  sendRoom(): void {
    const players = this.players.map((p, i) => ({ id: p.id, name: p.name, host: i === 0, oi: p.oi }));
    for (const p of this.players)
      p.send({
        t: 'room',
        code: this.code,
        you: p.id,
        players,
        playing: this.playing,
        mission: this.mission,
      });
  }
}

function idleQueue(world: World, i: number): InputQueue {
  const o = world.officers[i]!;
  return new InputQueue({ yaw: o.yaw, pitch: o.pitch });
}

/** What the transport calls for one connection. */
export type Session = { receive(raw: string): void; close(): void };

/** Somebody is there: a choice, or an input that differs from the one before (a game left open repeats itself). */
function doesSomething(p: Peer, msg: ClientMsg): boolean {
  if (msg.t === 'ping' || msg.t === 'resync' || msg.t === 'signal') return false;
  if (msg.t !== 'input') return true;
  const { q: _q, ...rest } = msg.input;
  const now = JSON.stringify(rest);
  const same = now === p.last || p.last === undefined;
  p.last = now;
  return !same;
}

/** Every room on this server, and the connections that play in them. */
export class Lobby {
  readonly rooms = new Map<string, Room>();
  private nextId = 1;
  /** Recent tick times (ms) and skips, for the lag readout. */
  readonly meter = new TickMeter();

  constructor(
    readonly content: Content,
    /** Random number in [0, 1): room codes and call seeds. */
    private readonly rand: () => number = Math.random,
    /** A call broke (it is ended, the room stays). */
    private readonly onFault: (e: unknown) => void = (e) => console.error('a co-op call broke', e),
  ) {}

  seed(): number {
    return Math.floor(this.rand() * 2 ** 31);
  }

  private newCode(): string {
    for (;;) {
      let code = '';
      for (let i = 0; i < CODE_LENGTH; i++)
        code += CODE_LETTERS[Math.floor(this.rand() * CODE_LETTERS.length)];
      if (!this.rooms.has(code)) return code;
    }
  }

  close(room: Room): void {
    this.rooms.delete(room.code);
  }

  /** Steps every room with a call under way. The transport calls this 30 times a second. */
  tickAll(): void {
    const t0 = performance.now();
    for (const room of this.rooms.values()) {
      room.quietFor++;
      if (!room.players.length && ++room.emptyFor > EMPTY_TICKS) this.close(room);
      else
        // A fault in one call ends that call. It used to end the server, and every room on it.
        try {
          room.tick();
        } catch (e) {
          this.onFault(e);
          room.stop();
        }
    }
    this.meter.tick(performance.now() - t0, t0);
  }

  /** Rooms where somebody is playing, or was a moment ago: a new version waits for them (door.ts). */
  busy(): number {
    return [...this.rooms.values()].filter((r) => r.quietFor < QUIET_TICKS).length;
  }

  load(): ServerLoad {
    const rooms = [...this.rooms.values()].filter((r) => r.isPlaying && r.players.length).length;
    return { ...this.meter.read(), rooms };
  }

  connect(send: Send, drop: () => void = () => undefined): Session {
    const peer: Peer = { id: `p${this.nextId++}`, name: '', send, drop, room: null, oi: -1 };
    const error = (code: Extract<ServerMsg, { t: 'error' }>['code'], text: string) =>
      send({ t: 'error', code, text });
    return {
      receive: (raw) => {
        let data: unknown;
        try {
          data = JSON.parse(raw);
        } catch {
          return error('bad', 'not JSON');
        }
        const parsed = ClientMsgSchema.safeParse(data);
        if (!parsed.success) return error('bad', 'unknown message');
        this.handle(peer, parsed.data, error);
      },
      close: () => peer.room?.remove(peer),
    };
  }

  private handle(
    peer: Peer,
    msg: ClientMsg,
    error: (code: Extract<ServerMsg, { t: 'error' }>['code'], text: string) => void,
  ): void {
    const room = peer.room;
    if (room && doesSomething(peer, msg)) room.quietFor = 0;
    switch (msg.t) {
      case 'host':
      case 'join': {
        if (msg.v !== NET_VERSION)
          return error('version', 'This game is a different version. Reload the page.');
        room?.remove(peer);
        peer.name = msg.name;
        peer.key = msg.key;
        // Their room went with the server when it restarted: the first one back opens it again under the
        // same code, and the rest walk in. (The call itself starts over: it may be what broke the server.)
        const again = msg.t === 'host' ? msg.again : undefined;
        if (msg.t === 'host' && !(again && this.rooms.has(again.code))) {
          const code = again?.code ?? this.newCode();
          const r = new Room(this, code, msg.mission, again?.names);
          this.rooms.set(code, r);
          r.add(peer);
          return;
        }
        const code = (again?.code ?? (msg as { code: string }).code).toUpperCase();
        const r = this.rooms.get(code);
        if (!r) return error('noRoom', `No room ${code}. Check the code with the host.`);
        r.takeOver(peer);
        if (peer.room !== r && !r.add(peer)) return error('full', 'That room is full.');
        return;
      }
      case 'start': {
        if (!room) return error('noRoom', 'not in a room');
        if (room.host !== peer) return error('notHost', 'only the host can start the call');
        const err = room.start(msg.mission);
        if (err) error('bad', err);
        return;
      }
      case 'stop':
        if (room && room.host === peer) room.stop();
        return;
      case 'seat':
        if (!msg.on) room?.stepOut(peer);
        else if (room && !room.stepIn(peer)) error('full', 'Every seat on that call is taken.');
        return;
      case 'watch':
        // The host's video place goes to everyone else in the room.
        if (room && room.host === peer)
          for (const p of room.players) if (p !== peer) p.send({ t: 'watch', state: msg.state });
        return;
      case 'input':
        return room?.input(peer, msg.input);
      case 'resync':
        return room?.resync(peer);
      case 'signal':
        return room?.signal(peer, msg.to, msg.data);
      case 'ping': {
        if (msg.ms !== undefined) peer.ms = Math.round(msg.ms);
        const mates = (room?.players ?? [])
          .filter((p) => p.ms !== undefined)
          .map((p) => ({ id: p.id, ms: p.ms! }));
        return peer.send({ t: 'pong', at: msg.at, load: this.load(), ...(mates.length ? { mates } : {}) });
      }
    }
  }
}

/** Keeps the last few seconds of tick times and skipped ticks. */
export class TickMeter {
  static readonly WINDOW_MS = 5000;
  private ticks: { at: number; ms: number }[] = [];
  private skips: number[] = [];

  tick(ms: number, at: number): void {
    this.ticks.push({ at, ms });
    this.trim(at);
  }

  skip(n: number, at: number): void {
    for (let i = 0; i < n; i++) this.skips.push(at);
    this.trim(at);
  }

  read(now = performance.now()): Omit<ServerLoad, 'rooms'> {
    this.trim(now);
    const ms = this.ticks.map((t) => t.ms);
    const tickMs = ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length : 0;
    const r = (v: number) => Math.round(v * 100) / 100;
    return {
      tickMs: r(tickMs),
      tickMaxMs: r(ms.length ? Math.max(...ms) : 0),
      busy: r(tickMs / (DT * 1000)),
      skipped: this.skips.length,
    };
  }

  private trim(now: number): void {
    const cut = now - TickMeter.WINDOW_MS;
    while (this.ticks.length && this.ticks[0]!.at < cut) this.ticks.shift();
    while (this.skips.length && this.skips[0]! < cut) this.skips.shift();
  }
}
