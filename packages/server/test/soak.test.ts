import { describe, expect, test } from 'vitest';
import {
  applyShiftTick,
  chaosBot,
  NET_VERSION,
  restoreShift,
  shiftHash,
  shiftWorld,
  toWire,
  type ServerMsg,
  type Shift,
} from '@ci/sim';
import { Lobby, loadContent, type Session } from '../src/index';

/**
 * The co-op soak test (officer down and co-op plan, step O1): 2, 3 and 5 restless bot players go
 * through a whole Patrol Shift on the real server code, each stepping its own copy of the shift from
 * what the server sends, exactly as a browser does. Every copy must agree with the server the whole
 * way: the server's hash comes with every 30th tick and is checked on arrival, and all copies are
 * compared outright at the end.
 *
 * Every `npm test` runs short shifts (3 minutes of game time). `SOAK=full npx vitest run
 * packages/server/test/soak.test.ts` runs full 15 minute shifts on several seeds.
 */
const content = loadContent();
const { catalog } = content;

class Bot {
  shift: Shift | null = null;
  you = -1;
  code = '';
  ended = false;
  mismatches = 0;
  firstMismatch = -1;
  ticks = 0;
  private q = 0;
  private readonly session: Session;
  private readonly play: ReturnType<typeof chaosBot>;

  constructor(lobby: Lobby, seed: number) {
    this.play = chaosBot(seed);
    this.session = lobby.connect((m) => this.onMsg(m));
  }

  send(msg: object): void {
    this.session.receive(JSON.stringify(msg));
  }

  private onMsg(m: ServerMsg): void {
    if (m.t === 'room') this.code = m.code;
    if (m.t === 'end') this.ended = true;
    if (m.t === 'start' && m.shift) {
      this.shift = restoreShift(catalog.levels[m.shift.levelId]!, catalog.incidents, m.shift);
      this.you = m.you;
    }
    if (m.t === 'tick' && this.shift) {
      this.ticks++;
      if (!applyShiftTick(this.shift, m)) {
        this.mismatches++;
        if (this.firstMismatch < 0) this.firstMismatch = m.tick;
      }
    }
  }

  /** What this player does this tick, from their own copy of the world. */
  act(tick: number): void {
    if (!this.shift || this.you < 0) return;
    const input = this.play(shiftWorld(this.shift), this.you);
    // Somebody answers the radio when dispatch calls.
    if (tick % 45 === this.you) input.answer = true;
    this.send({ t: 'input', input: { ...toWire(input), q: ++this.q } });
  }
}

/** Runs a whole shift with `n` bots; returns what happened. */
function soak(n: number, seed: number, length: number) {
  let x = 0.4321 + seed / 1000;
  const lobby = new Lobby(content, () => (x = (x * 9301 + 0.49297) % 1));
  const bots = [new Bot(lobby, seed)];
  bots[0]!.send({
    t: 'host',
    v: NET_VERSION,
    name: 'Bot 1',
    mission: { incidentId: 'traffic-stop', seed },
  });
  for (let i = 1; i < n; i++) {
    const b = new Bot(lobby, seed + i * 101);
    b.send({ t: 'join', v: NET_VERSION, code: bots[0]!.code, name: `Bot ${i + 1}` });
    bots.push(b);
  }
  bots[0]!.send({ t: 'start', mission: { incidentId: 'traffic-stop', seed, shift: { length } } });
  const server = () => lobby.rooms.get(bots[0]!.code)!.shift!;
  const copies = () => [server(), ...bots.map((b) => b.shift!)];
  let calls = 0;
  let tick = 0;
  const max = (length + 12 * 60) * 30;
  for (; tick < max && !bots[0]!.ended; tick++) {
    // A bot does not drive: whoever is nearest is set down at the call, on every copy alike.
    const c = server().calls.at(-1);
    if (c?.state === 'enRoute' && !c.pursuit && !server().call && tick % 30 === 0)
      for (const s of copies()) s.patrol.officers[0]!.pos = { ...c.at };
    for (const b of bots) b.act(tick);
    const before = server().call;
    lobby.tickAll();
    if (!before && server().call) calls++;
  }
  return { bots, server: server(), calls, tick };
}

describe('co-op soak: bots through a whole shift on the server', () => {
  const full = process.env.SOAK === 'full';
  const runs = [2, 3, 5].flatMap((n) => (full ? [1, 2, 3] : [1]).map((k) => [n, 40 + n + k * 7] as const));
  for (const [n, seed] of runs)
    test(`${n} players stay in step with the server for a whole shift (seed ${seed})`, () => {
      const { bots, server, calls, tick } = soak(n, seed, full ? 15 * 60 : 3 * 60);
      expect(server.ended).toBe(true);
      expect(calls).toBeGreaterThan(0);
      for (const b of bots) {
        expect(b.ended).toBe(true);
        expect(b.ticks).toBe(tick);
        expect({ bot: b.you, mismatches: b.mismatches, first: b.firstMismatch }).toEqual({
          bot: b.you,
          mismatches: 0,
          first: -1,
        });
        expect(shiftHash(b.shift!)).toBe(shiftHash(server));
        expect(b.shift!.calls.map((c) => c.state)).toEqual(server.calls.map((c) => c.state));
      }
    }, 1_800_000);
});
