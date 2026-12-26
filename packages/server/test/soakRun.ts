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
 * packages/server/test/soak` runs full 15 minute shifts on several seeds.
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
  gone = false;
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

  /** The connection drops: nothing more comes in or goes out. */
  drop(): void {
    this.gone = true;
    this.session.close();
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
    if (!this.shift || this.you < 0 || this.gone) return;
    const input = this.play(shiftWorld(this.shift), this.you);
    // Somebody answers the radio when dispatch calls.
    if (tick % 45 === this.you) input.answer = true;
    this.send({ t: 'input', input: { ...toWire(input), q: ++this.q } });
  }
}

/** Runs a whole shift with `n` bots; returns what happened. */
function soak(n: number, seed: number, length: number, comings = false) {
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
  const code = bots[0]!.code;
  const room = () => lobby.rooms.get(code)!;
  const server = () => room().shift!;
  const copies = () => [server(), ...bots.filter((b) => b.shift && !b.gone).map((b) => b.shift!)];
  const join = (name: string, botSeed: number) => {
    const b = new Bot(lobby, botSeed);
    b.send({ t: 'join', v: NET_VERSION, code, name });
    bots.push(b);
  };
  let calls = 0;
  let tick = 0;
  const max = (length + 12 * 60) * 30;
  for (; tick < max && !server().ended; tick++) {
    if (comings) {
      // A drop, a late arrival, the dropped player back on their old officer, then the host leaves.
      if (tick === 600) bots[1]!.drop();
      if (tick === 900) join('Late Bot', seed + 7);
      if (tick === 1500) join('Bot 2', seed + 11);
      if (tick === 2400) bots[0]!.drop();
    }
    // A bot does not drive: whoever is nearest is set down at the call, on every copy alike.
    const c = server().calls.at(-1);
    if (c?.state === 'enRoute' && !c.pursuit && !server().call && tick % 30 === 0)
      for (const s of copies()) s.patrol.officers[0]!.pos = { ...c.at };
    for (const b of bots) b.act(tick);
    const before = server().call;
    lobby.tickAll();
    if (!before && server().call) calls++;
  }
  return { bots, server: server(), calls, tick, host: room().host?.name };
}

/** `n` players through a whole shift. One file per size, so they run side by side. */
export function soakPlayers(n: number): void {
  describe('co-op soak: bots through a whole shift on the server', () => {
    const full = process.env.SOAK === 'full';
    const runs = (full ? [1, 2, 3] : [1]).map((k) => 40 + n + k * 7);
    for (const seed of runs)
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
}

/** Players dropping, joining late and coming back. */
export function soakDrop(): void {
  test('a drop, a late join, a rejoin and the host leaving: those still in stay in step', () => {
    const { bots, server, calls, host } = soak(3, 77, 3 * 60, true);
    expect(server.ended).toBe(true);
    expect(calls).toBeGreaterThan(0);
    // Bot 2 was there before Bot 3, so it has the room again once it is back.
    expect(host).toBe('Bot 2');
    // Bot 2 came back to officer 1; the late arrival got a fourth officer.
    expect(bots.map((b) => [b.you, b.gone])).toEqual([
      [0, true],
      [1, true],
      [2, false],
      [3, false],
      [1, false],
    ]);
    expect(
      shiftWorld(server)
        .officers.filter((o) => !o.ai)
        .map((o) => !!o.away),
    ).toEqual([true, false, false, false]);
    for (const b of bots.filter((x) => !x.gone)) {
      expect(b.ended).toBe(true);
      expect({ bot: b.you, mismatches: b.mismatches, first: b.firstMismatch }).toEqual({
        bot: b.you,
        mismatches: 0,
        first: -1,
      });
      expect(shiftHash(b.shift!)).toBe(shiftHash(server));
    }
  }, 600_000);
}
