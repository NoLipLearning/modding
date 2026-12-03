import { afterEach, describe, expect, test } from 'vitest';
import { emptyInput, type ServerMsg } from '@ci/sim';
import { BUFFER_TARGET, createCoop } from '../src/net/coop';

/** Playtest round 2: lag and rubberbanding on co-op calls. Ticks that land in a bunch play out evenly. */

// The real game server, loaded by path: the client's type project doesn't include the server's.
type Session = { receive(d: string): void };
type LobbyT = { connect(send: (m: ServerMsg) => void): Session; tickAll(): void };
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

function setup() {
  const lobby = new server.Lobby(content, () => 0.5);
  class FakeSocket {
    static OPEN = 1;
    readyState = 1;
    onopen: (() => void) | null = null;
    onmessage: ((e: { data: string }) => void) | null = null;
    onclose: (() => void) | null = null;
    session = lobby.connect((m) => this.onmessage?.({ data: JSON.stringify(m) }));
    constructor() {
      queueMicrotask(() => this.onopen?.());
    }
    send(d: string) {
      this.session.receive(d);
    }
    close() {}
  }
  globalThis.WebSocket = FakeSocket as unknown as typeof WebSocket;
  const noop = () => undefined;
  const coop = createCoop(
    {
      onRoom: noop,
      onStart: noop,
      onStartShift: noop,
      onShift: noop,
      onWorld: noop,
      onError: noop,
      onClose: noop,
    },
    () => 'ws://fake',
  );
  return { lobby, coop };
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
