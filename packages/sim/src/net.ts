import { z } from 'zod';
import type { CommandId } from '@ci/shared';
import { COMMAND_TEXT } from './commands';
import type { ActPick } from './actScene';
import type { Snapshot } from './snapshot';
import { stepShift, type Shift } from './shift';
import { MODIFIERS, type ModId } from './modifiers';
import { addShiftOfficer, setShiftOfficerAway, shiftHash, type ShiftSnapshot } from './shiftSnapshot';
import { addOfficer, setOfficerAway, stateHash, stepAll } from './world';
import type { DriverMode, LongGunId, PlayerInput, Weapon, World } from './types';

/**
 * The co-op wire protocol, shared by the game server and the browser.
 *
 * The sim is deterministic, so the server streams each tick's inputs rather than the world:
 * every client steps the same world from them. The server is still the authority. It decides
 * which input counts for each officer on each tick, sends a state hash once a second, and sends
 * a full snapshot to a client that has drifted or just joined.
 */
export const NET_VERSION = 1;
/** The server hung up because the same player joined again on a newer line: don't fight over the seat. */
export const TAKEN_OVER = 4001;
/** Server ticks per state hash. */
export const HASH_EVERY = 30;

export type MissionPick = {
  incidentId: string;
  levelId?: string;
  seed?: number;
  driverMode?: DriverMode;
  /** The host's ragdoll setting; everyone sees the same bodies. */
  ragdoll?: 'realistic' | 'floppy' | 'ridiculous';
  /** A Patrol Shift on `levelId` (the patrol map by default) instead of one call. */
  shift?: {
    length?: number;
    mods?: ModId[];
    /** Spike Strip: only the chase. */ pursuitRun?: boolean;
    freeRoam?: boolean;
  };
  /** Act out a scene of your own: where, and who the second player is. */
  act?: ActPick;
  /** Plan 13: Mandatory Overtime, the horde arena, for everyone in the room. */
  horde?: boolean;
};
/** `oi`: their officer on the call under way (-1 in the lobby or before their first tick). */
export type RoomPlayer = { id: string; name: string; host: boolean; oi: number };

export type ClientMsg =
  /** `key`: a secret this player made up; joining again with it takes over their old seat, even if the
   *  server has not noticed yet that the old line is dead. */
  /** `again`: the room was there and went with the server when it restarted. Open it under the same code
   *  (or walk in, if a friend was first), with everybody who was in it, host first. */
  | {
      t: 'host';
      v: number;
      name: string;
      mission: MissionPick;
      key?: string;
      again?: { code: string; names: string[] };
    }
  | { t: 'join'; v: number; code: string; name: string; key?: string }
  /** Host only: start the call (or start it again once it has ended), optionally a different one. */
  | { t: 'start'; mission?: MissionPick }
  /** Host only: end the call under way for everyone; all go back to the lobby. */
  | { t: 'stop' }
  /** Out of the call and into the lobby (`on` false), or back in to the same officer. */
  | { t: 'seat'; on: boolean }
  /** Host only: where the incident video is, so the room watches it together. */
  | { t: 'watch'; state: WatchState }
  | { t: 'input'; input: WireInput }
  /** "My hash didn't match": the server answers with a snapshot. */
  | { t: 'resync' }
  /** Voice set-up data for another player (WebRTC offer, answer or candidate). */
  | { t: 'signal'; to: string; data: unknown }
  /** `ms`: your own recent average round trip, so the room can show everyone's connection. */
  | { t: 'ping'; at: number; ms?: number };

/** The host's incident video, shared with the room: open or not, the place in it, paused or not. */
export type WatchState = {
  on: boolean;
  t: number;
  paused: boolean;
  /** After a shift: which call's video the host opened (its number on the shift report). */
  n?: number;
  /** Where the host's video is: the title card, the footage or the summary card. */
  phase?: 'intro' | 'play' | 'outro';
  /** Optional for old clients. Dispatch is part of intro on the legacy wire. */
  dispatch?: boolean;
  /** A footage timestamp alone cannot distinguish consecutive holds at the same instant. */
  holdIndex?: number;
  /** Seconds into a hold or card, independent of footage time. */
  elapsed?: number;
  /** Officer around whom the host's automatic director is cutting. */
  directorCam?: number;
  /** Advances on scrubs, including ones shorter than normal network jitter. */
  seekId?: number;
};

export type ServerMsg =
  | { t: 'room'; code: string; you: string; players: RoomPlayer[]; playing: boolean; mission: MissionPick }
  /**
   * The call (re)starts, or you joined one under way: build the world from `snap` (or, on a
   * Patrol Shift, the shift from `shift`); you are officer `you`.
   */
  | { t: 'start'; snap?: Snapshot; shift?: ShiftSnapshot; you: number; names: string[] }
  /** One server tick. Add officers for `joins` (in order), then step with `inputs` (one per officer). */
  | {
      t: 'tick';
      tick: number;
      inputs: WireInput[];
      /** Per officer, the last input count (`q`) used so far: the player's inputs after it are still on the way. */
      acks: number[];
      joins?: string[];
      /** Officers whose player dropped out this tick (they stand idle, unhurt) and who came back: applied before the step. */
      away?: number[];
      back?: number[];
      hash?: string;
    }
  /** A fresh copy of the world (or the shift) after tick `tick`, sent after `resync`. */
  | { t: 'snap'; snap?: Snapshot; shift?: ShiftSnapshot; tick: number }
  | { t: 'end' }
  | { t: 'error'; code: 'noRoom' | 'full' | 'bad' | 'notHost' | 'version'; text: string }
  | { t: 'signal'; from: string; data: unknown }
  /** The answer to `ping`, with how hard the server is working (see ServerLoad). */
  | { t: 'pong'; at: number; load?: ServerLoad; mates?: { id: string; ms: number }[] }
  /** The host's video moved on (see WatchState). */
  | { t: 'watch'; state: WatchState };

/**
 * An input on the wire: the same fields as `PlayerInput`, with every false, zero or missing field
 * left out (an idle player's tick is a handful of bytes). Yaw and pitch are rounded to 1/10000.
 */
export type WireInput = {
  mx?: number;
  mz?: number;
  y: number;
  p: number;
  s?: 1;
  c?: 1;
  a?: 1;
  f?: 1;
  w?: Weapon;
  r?: 1;
  fl?: 1;
  cmd?: CommandId;
  /** A story question (see `PlayerInput.ask`). */
  ak?: string;
  fm?: 1;
  i?: 1;
  aid?: 1;
  cl?: 1;
  ln?: number;
  pk?: 1;
  k?: 1;
  /** Answer the radio (take the call dispatch is offering on a patrol shift). */
  ans?: 1;
  sr?: 1;
  crd?: 1;
  /** At a trunk: take this long gun, or put yours back (see `PlayerInput.trunkGun`). */
  tg?: LongGunId | 'return';
  /** Bandaging (held). */
  bd?: 1;
  /** Shove (held, plan 13). */
  sv?: 1;
  jp?: 1;
  /** The player's own running count of inputs sent, so they can tell which the server has used. */
  q?: number;
};

const round = (v: number) => Math.round(v * 10000) / 10000;

export function toWire(input: PlayerInput): WireInput {
  const w: WireInput = { y: round(input.yaw), p: round(input.pitch) };
  if (input.move.x) w.mx = round(input.move.x);
  if (input.move.z) w.mz = round(input.move.z);
  if (input.sprint) w.s = 1;
  if (input.crouchToggle) w.c = 1;
  if (input.aim) w.a = 1;
  if (input.fire) w.f = 1;
  if (input.weapon !== undefined) w.w = input.weapon;
  if (input.reload) w.r = 1;
  if (input.flashlightToggle) w.fl = 1;
  if (input.command) w.cmd = input.command;
  if (input.ask) w.ak = input.ask;
  if (input.firm) w.fm = 1;
  if (input.interact) w.i = 1;
  if (input.aid) w.aid = 1;
  if (input.clear) w.cl = 1;
  if (input.lean) w.ln = round(input.lean);
  if (input.peek) w.pk = 1;
  if (input.kick) w.k = 1;
  if (input.answer) w.ans = 1;
  if (input.siren) w.sr = 1;
  if (input.carRadio) w.crd = 1;
  if (input.trunkGun) w.tg = input.trunkGun;
  if (input.bandage) w.bd = 1;
  if (input.shove) w.sv = 1;
  if (input.jump) w.jp = 1;
  return w;
}

export function fromWire(w: WireInput): PlayerInput {
  const input: PlayerInput = {
    move: { x: w.mx ?? 0, z: w.mz ?? 0 },
    yaw: w.y,
    pitch: w.p,
    sprint: !!w.s,
    crouchToggle: !!w.c,
    aim: !!w.a,
    fire: !!w.f,
    reload: !!w.r,
    flashlightToggle: !!w.fl,
    interact: !!w.i,
    aid: !!w.aid,
    clear: !!w.cl,
  };
  if (w.w !== undefined) input.weapon = w.w;
  if (w.cmd) input.command = w.cmd;
  if (w.ak) input.ask = w.ak;
  if (w.fm) input.firm = true;
  if (w.ln) input.lean = w.ln;
  if (w.pk) input.peek = true;
  if (w.k) input.kick = true;
  if (w.ans) input.answer = true;
  if (w.sr) input.siren = true;
  if (w.crd) input.carRadio = true;
  if (w.tg) input.trunkGun = w.tg;
  if (w.bd) input.bandage = true;
  if (w.sv) input.shove = true;
  if (w.jp) input.jump = true;
  return input;
}

const one = z.literal(1).optional();
const unit = z.number().finite().min(-1).max(1);
const angle = z.number().finite().min(-1000).max(1000);
/** Checks an input from a player before the server lets it into the sim. */
export const WireInputSchema = z
  .object({
    mx: unit.optional(),
    mz: unit.optional(),
    y: angle,
    p: angle,
    s: one,
    c: one,
    a: one,
    f: one,
    w: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
    r: one,
    fl: one,
    cmd: z
      .string()
      .refine((id) => Object.hasOwn(COMMAND_TEXT, id))
      .optional(),
    // "~" marks a pick of the other officer's talk, when two have split up (scene.ts).
    ak: z
      .string()
      .regex(/^[a-zA-Z0-9_:~-]{1,48}$/)
      .optional(),
    i: one,
    aid: one,
    cl: one,
    ln: unit.optional(),
    pk: one,
    ans: one,
    sr: one,
    k: one,
    tg: z.enum(['beanbag', 'shotgun', 'rifle', 'return']).optional(),
    bd: one,
    fm: one,
    crd: one,
    sv: one,
    jp: one,
    q: z.number().int().min(0).optional(),
  })
  .strict() as unknown as z.ZodType<WireInput>;

const name = z
  .string()
  .transform((s) =>
    s
      .replace(/[^\p{L}\p{N} ._-]/gu, '')
      .trim()
      .slice(0, 16),
  )
  .refine((s) => s.length > 0);
const mission = z
  .object({
    incidentId: z.string().max(64),
    levelId: z.string().max(64).optional(),
    seed: z.number().int().min(0).max(0xffffffff).optional(),
    driverMode: z.enum(['random', 'asHappened', 'comply', 'flee', 'fight']).optional(),
    ragdoll: z.enum(['realistic', 'floppy', 'ridiculous']).optional(),
    act: z.object({ spot: z.string().max(40), role: z.string().max(40) }).optional(),
    horde: z.boolean().optional(),
    shift: z
      .object({
        length: z
          .number()
          .min(60)
          .max(4 * 3600)
          .optional(),
        mods: z
          .array(z.enum(MODIFIERS.map((m) => m.id) as [ModId, ...ModId[]]))
          .max(MODIFIERS.length)
          .optional(),
        pursuitRun: z.boolean().optional(),
        freeRoam: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

/** Every message a player may send, checked before the server acts on it. */
const key = z.string().min(8).max(64).optional();

export const ClientMsgSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('host'),
    v: z.number(),
    name,
    mission,
    key,
    again: z
      .object({ code: z.string().regex(/^[A-HJ-NP-Z2-9]{4}$/), names: z.array(z.string().max(40)).max(8) })
      .optional(),
  }),
  z.object({ t: z.literal('join'), v: z.number(), code: z.string().max(8), name, key }),
  z.object({ t: z.literal('start'), mission: mission.optional() }),
  z.object({ t: z.literal('input'), input: WireInputSchema }),
  z.object({ t: z.literal('resync') }),
  z.object({ t: z.literal('stop') }),
  z.object({ t: z.literal('seat'), on: z.boolean() }),
  z.object({
    t: z.literal('watch'),
    state: z
      .object({
        on: z.boolean(),
        t: z.number().min(0).max(36000),
        paused: z.boolean(),
        n: z.number().int().min(0).max(999).optional(),
        phase: z.enum(['intro', 'play', 'outro']).optional(),
        dispatch: z.boolean().optional(),
        holdIndex: z.number().int().min(-1).max(999).optional(),
        elapsed: z.number().min(0).max(36000).optional(),
        directorCam: z.number().int().min(0).max(31).optional(),
        seekId: z.number().int().nonnegative().max(2147483647).optional(),
      })
      .strict(),
  }),
  z.object({ t: z.literal('signal'), to: z.string().max(32), data: z.unknown() }),
  z.object({ t: z.literal('ping'), at: z.number(), ms: z.number().min(0).max(60000).optional() }),
]) as unknown as z.ZodType<ClientMsg>;

/** The fields of an input that are a press, not a hold: they must count once, never twice or never. */
const PRESSES = ['c', 'f', 'r', 'fl', 'i', 'aid', 'cl', 'pk', 'k', 'ans', 'sr', 'crd', 'jp'] as const;

/**
 * One player's inputs between server ticks. Network jitter makes inputs arrive in bursts and
 * gaps, so each tick takes the next one in order. In a gap the last input is held (still moving,
 * still aiming) without repeating its presses. A backlog is squashed so a player who stalled
 * catches up at once instead of lagging behind for the rest of the call.
 */
export class InputQueue {
  private queue: WireInput[] = [];
  private last: WireInput = { y: 0, p: 0 };
  /** The highest input count (`q`) taken so far. */
  acked = 0;

  constructor(start?: { yaw: number; pitch: number }) {
    if (start) this.last = { y: round(start.yaw), p: round(start.pitch) };
  }

  push(input: WireInput): void {
    this.queue.push(input);
    while (this.queue.length > InputQueue.MAX) {
      const [a, b] = this.queue as [WireInput, WireInput];
      this.queue.splice(0, 2, mergePresses(a, b));
    }
  }

  /** The input that counts for this tick. */
  take(): WireInput {
    const next = this.queue.shift();
    if (next) {
      this.last = next;
      if (next.q !== undefined && next.q > this.acked) this.acked = next.q;
      return next;
    }
    return hold(this.last);
  }

  get size(): number {
    return this.queue.length;
  }

  /**
   * About a third of a second of input. It was 4: a burst of inputs after a hiccup on the line got
   * squashed together, so the server walked you less far than your screen did, and you snapped
   * back (rubberbanding).
   */
  static readonly MAX = 10;
}

/** `b` with `a`'s presses carried over (so a squashed input keeps the shot or the order). */
function mergePresses(a: WireInput, b: WireInput): WireInput {
  const m: WireInput = { ...b };
  for (const k of PRESSES) if (a[k] && !m[k]) m[k] = 1;
  if (a.cmd && !m.cmd) m.cmd = a.cmd;
  if (a.ak && !m.ak) m.ak = a.ak;
  if (a.fm && !m.fm) m.fm = 1;
  if (a.tg && !m.tg) m.tg = a.tg;
  if (a.w !== undefined && m.w === undefined) m.w = a.w;
  return m;
}

/** The held part of an input: movement, view, aim, sprint, lean, and the bandage and shove keys. */
function hold(w: WireInput): WireInput {
  const h: WireInput = { y: w.y, p: w.p };
  if (w.mx) h.mx = w.mx;
  if (w.mz) h.mz = w.mz;
  if (w.s) h.s = 1;
  if (w.a) h.a = 1;
  if (w.ln) h.ln = w.ln;
  if (w.bd) h.bd = 1;
  if (w.sv) h.sv = 1;
  return h;
}

/**
 * Steps a client's copy of the world by one server tick, exactly as the server did. Returns false
 * when the server's state hash came with the tick and this world doesn't match it (ask for a
 * `resync`), true otherwise.
 */
export function applyTick(world: World, msg: Extract<ServerMsg, { t: 'tick' }>): boolean {
  for (const name of msg.joins ?? []) addOfficer(world, name);
  for (const oi of msg.away ?? []) setOfficerAway(world, oi, true);
  for (const oi of msg.back ?? []) setOfficerAway(world, oi, false);
  stepAll(
    world,
    msg.inputs.map((w) => fromWire(w)),
  );
  return msg.hash === undefined || msg.hash === stateHash(world);
}

/** `applyTick` for a co-op Patrol Shift: the same tick, stepped through the shift. */
export function applyShiftTick(shift: Shift, msg: Extract<ServerMsg, { t: 'tick' }>): boolean {
  for (const name of msg.joins ?? []) addShiftOfficer(shift, name);
  for (const oi of msg.away ?? []) setShiftOfficerAway(shift, oi, true);
  for (const oi of msg.back ?? []) setShiftOfficerAway(shift, oi, false);
  stepShift(
    shift,
    msg.inputs.map((w) => fromWire(w)),
  );
  return msg.hash === undefined || msg.hash === shiftHash(shift);
}

/** How hard the co-op server is working, for the lag readout. */
export type ServerLoad = {
  /** Average and worst time one server tick took over the last few seconds (ms). */
  tickMs: number;
  tickMaxMs: number;
  /** Share of the tick budget (33 ms at 30 Hz) the average tick uses, 0..1+. */
  busy: number;
  /** Ticks the server had to skip in the last few seconds because it fell behind. */
  skipped: number;
  /** Rooms with a call under way. */
  rooms: number;
};
