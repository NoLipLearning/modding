import { afterEach, describe, expect, test, vi } from 'vitest';
import { emptyInput, NET_VERSION as V, type Recording, type ServerMsg, type Shift } from '@ci/sim';
import { BUFFER_TARGET, createCoop, REJOIN_MS, REJOIN_TRIES } from '../src/net/coop';
import { keepForLater, SEAT_MS } from '../src/net/savedSeat';

/** Playtest round 2: lag and rubberbanding on co-op calls. Ticks that land in a bunch play out evenly. */

// The real game server, loaded by path: the client's type project doesn't include the server's.
type Session = { receive(d: string): void };
type LobbyT = {
  connect(send: (m: ServerMsg) => void): Session;
  tickAll(): void;
  rooms: Map<string, { players: unknown[]; shift: Shift | null }>;
};
const SERVER = '../../server/src/index';
const server = (await import(/* @vite-ignore */ SERVER)) as {
  Lobby: new (content: unknown, rand: () => number) => LobbyT;
  loadContent(): unknown;
};
const content = server.loadContent();
const real = globalThis.WebSocket;
afterEach(() => {
  globalThis.WebSocket = real;
});

function setup(watching = false, lobby = new server.Lobby(content, () => 0.5)) {
  const stranded: string[] = [];
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    session = lobby.connect((m) => this.onmessage?.({ data: JSON.stringify(m) }));
    constructor() {
      socks.push(this);
      queueMicrotask(() => this.onopen?.());
    }
    send(d: string) {
      this.session.receive(d);
    }
    close() {}
    /** The line goes dead (a test pulls the plug). */
    cut() {
      this.readyState = 3;
      (this.session as unknown as { close(): void }).close();
      this.onclose?.();
    }
  }
  const socks: FakeSocket[] = [];
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  const noop = () => undefined;
  const coop = createCoop(
    {
      onRoom: noop,
      watching: () => watching,
      onStart: noop,
      onStartShift: noop,
      onShift: noop,
      onWorld: noop,
      onError: noop,
      onClose: noop,
      onStranded: (why: string) => stranded.push(why),
    },
    () => 'ws://fake',
    5,
  );
  return { lobby, coop, socks, stranded };
}

describe('co-op jitter buffer', () => {
  test('a bunch of ticks is played out one per game tick, not all at once', async () => {
    const s = setup();
    s.coop.host('Eric', { incidentId: 'traffic-stop', seed: 3, driverMode: 'comply' });
    await new Promise((r) => setTimeout(r, 0));
    s.coop.start();
    expect(s.coop.status).toBe('playing');
    const w = s.coop.world!;
    // Ticks arrive in a bunch of six after a hiccup.
    for (let i = 0; i < 6; i++) {
      s.coop.sendInput({ ...emptyInput(w, 0), move: { x: 0, z: -1 } });
      s.lobby.tickAll();
    }
    expect(s.coop.buffered).toBe(6);
    const t0 = s.coop.world!.tick;
    s.coop.pump();
    // Caught up to the target, not jumped to the end.
    expect(s.coop.buffered).toBe(BUFFER_TARGET);
    expect(s.coop.world!.tick).toBe(t0 + 6 - BUFFER_TARGET);
    s.coop.pump();
    s.coop.pump();
    expect(s.coop.buffered).toBe(0);
    expect(s.coop.world!.tick).toBe(t0 + 6);
  });
});

describe('co-op rejoin (O5)', () => {
  test('a connection that drops mid-call comes back to the same officer by itself', async () => {
    const s = setup();
    const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
    s.coop.host('Eric', { incidentId: 'traffic-stop', seed: 3, driverMode: 'comply' });
    await wait();
    // A partner keeps the room open while the host's line is dead.
    const partner = s.lobby.connect(() => undefined);
    partner.receive(JSON.stringify({ t: 'join', v: V, code: s.coop.code, name: 'P2' }));
    s.coop.start();
    for (let i = 0; i < 10; i++) s.lobby.tickAll();
    s.coop.pump();
    expect(s.coop.me).toBe(0);
    s.socks[0]!.cut();
    expect(s.coop.status).toBe('closed');
    expect(s.coop.rejoining).toBe(true);
    for (let i = 0; i < 10; i++) s.lobby.tickAll();
    await wait(30);
    s.lobby.tickAll();
    expect(s.socks.length).toBe(2);
    expect(s.coop.status).toBe('playing');
    expect(s.coop.rejoining).toBe(false);
    expect(s.coop.me).toBe(0);
    expect(s.coop.world!.officers).toHaveLength(2);
    expect(s.coop.world!.officers[0]!.away).toBeUndefined();
  });
});

describe('a call that cannot go on never leaves you on a frozen screen', () => {
  const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
  async function inCall() {
    const s = setup();
    s.coop.host('Eric', { incidentId: 'traffic-stop', seed: 3, driverMode: 'comply' });
    await wait();
    return s;
  }
  test('it ended while the line was down', async () => {
    const s = await inCall();
    const partner = s.lobby.connect(() => undefined);
    partner.receive(JSON.stringify({ t: 'join', v: V, code: s.coop.code, name: 'P2' }));
    s.coop.start();
    s.socks[0]!.cut();
    partner.receive(JSON.stringify({ t: 'stop' }));
    await wait(30);
    expect(s.stranded).toEqual(['over']);
    expect(s.coop.status).toBe('lobby');
  });
  test('the room is gone (the server restarted)', async () => {
    const s = await inCall();
    const { code } = s.coop;
    s.coop.start();
    // Alone in the room, and away for more than the ten minutes it is kept.
    s.socks[0]!.cut();
    for (let k = 0; k < 30 * 601; k++) s.lobby.tickAll();
    expect(s.coop.rejoining).toBe(true);
    await wait(30);
    // It is opened again under the same code, with the same host, and the call starts over.
    expect(s.stranded).toEqual(['reopened']);
    expect(s.coop.rejoining).toBe(false);
    expect([s.coop.status, s.coop.code, s.coop.isHost]).toEqual(['lobby', code, true]);
  });
  test('alone on the call, the line drops for a moment: back on the same call', async () => {
    const s = await inCall();
    s.coop.start();
    for (let k = 0; k < 30; k++) s.lobby.tickAll();
    s.socks[0]!.cut();
    for (let k = 0; k < 30; k++) s.lobby.tickAll();
    await wait(30);
    s.lobby.tickAll();
    expect(s.stranded).toEqual([]);
    expect(s.coop.status).toBe('playing');
    expect(s.coop.me).toBe(0);
  });
  test('it drops in the lobby: back in the same room', async () => {
    const s = await inCall();
    const { code } = s.coop;
    s.socks[0]!.cut();
    expect(s.coop.inLobbyDrop).toBe(true);
    await wait(30);
    expect(s.stranded).toEqual(['back']);
    expect([s.coop.status, s.coop.code, s.coop.isHost]).toEqual(['lobby', code, true]);
  });
  test('stepping out to the lobby and back in', async () => {
    const s = setup();
    let code = '';
    const host = s.lobby.connect((m) => m.t === 'room' && (code = m.code));
    const mission = { incidentId: 'traffic-stop', seed: 3, driverMode: 'comply' };
    host.receive(JSON.stringify({ t: 'host', v: V, name: 'Eric', mission }));
    s.coop.join(code, 'P2');
    await wait();
    host.receive(JSON.stringify({ t: 'start' }));
    for (let k = 0; k < 10; k++) s.lobby.tickAll();
    expect(s.coop.canStepIn).toBe(false);
    s.coop.stepOut();
    for (let k = 0; k < 40; k++) s.lobby.tickAll();
    expect([s.coop.status, s.coop.canStepIn, s.coop.buffered]).toEqual(['lobby', true, 0]);
    s.coop.stepIn();
    for (let k = 0; k < 5; k++) s.lobby.tickAll();
    expect([s.coop.status, s.coop.canStepIn, s.coop.me]).toEqual(['playing', false, 1]);
    // Stepped out again, and the call ends: nothing left to get back into.
    s.coop.stepOut();
    host.receive(JSON.stringify({ t: 'stop' }));
    expect([s.coop.status, s.coop.canStepIn]).toEqual(['lobby', false]);
  });
  test('the server never answers', async () => {
    const s = await inCall();
    s.coop.start();
    // From here on every new line is dead on arrival.
    const Dead = class {
      static OPEN = 1;
      readyState = 0;
      onclose: (() => void) | null = null;
      constructor() {
        queueMicrotask(() => {
          this.readyState = 3;
          this.onclose?.();
        });
      }
      send() {}
      close() {}
    };
    globalThis.WebSocket = Dead as unknown as typeof WebSocket;
    s.socks[0]!.cut();
    await expect.poll(() => s.stranded, { timeout: 2000 }).toEqual(['gone']);
  });
});

test('after a page reload the same tab takes its officer back', async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('sessionStorage', {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, v),
    removeItem: (k: string) => void kept.delete(k),
  });
  const s = setup();
  s.coop.host('Eric', { incidentId: 'traffic-stop', seed: 3 });
  await new Promise((r) => setTimeout(r, 0));
  s.coop.start();
  for (let i = 0; i < 30; i++) s.lobby.tickAll();
  // The new page: the old line is still open on the server's side.
  const { code } = s.coop;
  const fresh = setup(false, s.lobby);
  expect(fresh.coop.comeBack()).toBe(true);
  await new Promise((r) => setTimeout(r, 0));
  s.lobby.tickAll();
  expect([fresh.coop.status, fresh.coop.code, fresh.coop.me]).toEqual(['playing', code, 0]);
  expect(s.lobby.rooms.get(code)!.players).toHaveLength(1);
  // Leaving on purpose forgets it.
  fresh.coop.leave();
  expect(setup(false, s.lobby).coop.comeBack()).toBe(false);
  vi.unstubAllGlobals();
});

test('it keeps trying for as long as the server keeps the seat', () => {
  expect(REJOIN_TRIES * REJOIN_MS).toBeGreaterThanOrEqual(SEAT_MS);
});

test('left, or the tab was closed: joining again under your own name gets your officer back', async () => {
  const storage = () => {
    const kept = new Map<string, string>();
    return {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    };
  };
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  const tick = async (l: LobbyT, n: number) => {
    await new Promise((r) => setTimeout(r, 0));
    for (let i = 0; i < n; i++) l.tickAll();
  };
  const s = setup();
  s.coop.host('Officer', { incidentId: 'traffic-stop', seed: 3 });
  await tick(s.lobby, 1);
  const { code } = s.coop;
  const guest = setup(false, s.lobby);
  guest.coop.join(code, 'Officer');
  await tick(s.lobby, 1);
  s.coop.start();
  await tick(s.lobby, 5);
  // The guest is "Officer 2", closes the tab, and types what they typed before in a new one.
  keepForLater();
  guest.socks[0]!.cut();
  guest.coop.leave();
  vi.stubGlobal('sessionStorage', storage());
  const again = setup(false, s.lobby);
  again.coop.join(code, 'Officer');
  await tick(s.lobby, 5);
  expect([again.coop.status, again.coop.me]).toEqual(['playing', 1]);
  // Left with the button, and back in.
  again.coop.leave();
  again.socks[0]!.cut();
  await tick(s.lobby, 5);
  again.coop.join(code, 'Officer');
  await tick(s.lobby, 5);
  expect([again.coop.status, again.coop.me]).toEqual(['playing', 1]);
  // A second window on the same computer is somebody else.
  vi.stubGlobal('sessionStorage', storage());
  const window2 = setup(false, s.lobby);
  window2.coop.join(code, 'Officer');
  await tick(s.lobby, 5);
  expect([window2.coop.status, window2.coop.me, again.coop.status]).toEqual(['playing', 2, 'playing']);
  vi.unstubAllGlobals();
});

test('a line that drops on a shift does not cost the films of its earlier calls', async () => {
  const s = setup(true);
  s.coop.host('Host', { incidentId: 'traffic-stop', seed: 3, shift: {} });
  await new Promise((r) => setTimeout(r, 0));
  s.coop.start();
  await new Promise((r) => setTimeout(r, 0));
  const server = [...s.lobby.rooms.values()][0]!;
  for (let i = 0; i < 30 * 120 && !server.shift!.calls.length; i++) s.lobby.tickAll();
  // Everything the server sent is played before the call gets its film.
  while (!s.coop.shift!.calls.length) s.coop.pump();
  const film = { events: [], frames: [] } as unknown as Recording;
  s.coop.shift!.calls[0]!.recording = film;
  const before = s.coop.shift;
  s.socks[0]!.cut();
  await new Promise((r) => setTimeout(r, 30));
  s.lobby.tickAll();
  s.lobby.tickAll();
  expect(s.coop.status).toBe('playing');
  expect(s.coop.shift).not.toBe(before);
  // The snapshot leaves films out (too big): the ones this page has are kept, for the three best moments.
  expect(s.coop.shift!.calls[0]!.recording).toBe(film);
});

test('a line that drops mid-call: the film goes on where it was, and a new run of the call starts empty', async () => {
  const s = setup(true);
  s.coop.host('Host', { incidentId: 'traffic-stop', seed: 3 });
  await new Promise((r) => setTimeout(r, 0));
  s.coop.start();
  await new Promise((r) => setTimeout(r, 0));
  for (let i = 0; i < 150; i++) s.lobby.tickAll();
  while (s.coop.world!.t < 3) s.coop.pump();
  const filmed = s.coop.world!.frames.length;
  expect(filmed).toBeGreaterThan(10);
  s.socks[0]!.cut();
  await new Promise((r) => setTimeout(r, 30));
  s.lobby.tickAll();
  s.lobby.tickAll();
  expect(s.coop.status).toBe('playing');
  expect(s.coop.world!.frames.length).toBeGreaterThanOrEqual(filmed);
  expect(s.coop.world!.frames[0]!.t).toBeLessThan(0.2);
  s.coop.stop();
  s.coop.start();
  await new Promise((r) => setTimeout(r, 0));
  expect(s.coop.world!.t).toBeLessThan(0.2);
  expect(s.coop.world!.frames.length).toBeLessThan(3);
});

test('a guest watching an ended call reconnects without losing its recording', async () => {
  const s = setup(true);
  let code = '';
  const host = s.lobby.connect((m) => {
    if (m.t === 'room') code = m.code;
  });
  const send = (msg: object) => host.receive(JSON.stringify(msg));
  send({ t: 'host', v: V, name: 'Host', mission: { incidentId: 'traffic-stop', seed: 3 } });
  s.coop.join(code, 'Guest');
  await new Promise((r) => setTimeout(r, 0));
  send({ t: 'start' });
  for (let i = 0; i < 30; i++) s.lobby.tickAll();
  send({ t: 'stop' });
  const world = s.coop.world;
  expect(world).toBeTruthy();
  expect(s.coop.status).toBe('ended');
  s.socks[0]!.cut();
  expect(s.coop.rejoining).toBe(true);
  await new Promise((r) => setTimeout(r, 30));
  expect(s.coop.status).toBe('lobby');
  expect(s.coop.world).toBe(world);
  expect(s.coop.rejoining).toBe(false);
});
