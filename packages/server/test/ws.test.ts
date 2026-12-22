import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import WebSocket from 'ws';
import { NET_VERSION, type ServerMsg } from '@ci/sim';
import { startServer, type GameServer } from '../src/index';

let server: GameServer;
beforeAll(async () => {
  server = await startServer({ port: 0, host: '127.0.0.1' });
});
afterAll(() => server.close());

/** A real WebSocket player that keeps what the server sends. */
function connect(): Promise<{
  ws: WebSocket;
  inbox: ServerMsg[];
  wait: (t: ServerMsg['t']) => Promise<ServerMsg>;
}> {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
  const inbox: ServerMsg[] = [];
  const waiters: { t: string; done: (m: ServerMsg) => void }[] = [];
  ws.on('message', (d) => {
    const m = JSON.parse(d.toString()) as ServerMsg;
    inbox.push(m);
    for (const w of waiters.splice(0))
      if (w.t === m.t) w.done(m);
      else waiters.push(w);
  });
  const wait = (t: ServerMsg['t']) =>
    new Promise<ServerMsg>((done) => {
      const had = inbox.find((m) => m.t === t);
      if (had) done(had);
      else waiters.push({ t, done });
    });
  return new Promise((ok) => ws.on('open', () => ok({ ws, inbox, wait })));
}

describe('co-op server over WebSockets', () => {
  test('answers the health check', async () => {
    const res = await fetch(`http://127.0.0.1:${server.port}/health`);
    expect(await res.json()).toMatchObject({ ok: true });
  });

  test('two players host, join, start and receive ticks at about 30 a second', async () => {
    const a = await connect();
    a.ws.send(
      JSON.stringify({ t: 'host', v: NET_VERSION, name: 'Host', mission: { incidentId: 'traffic-stop' } }),
    );
    const room = (await a.wait('room')) as Extract<ServerMsg, { t: 'room' }>;
    const b = await connect();
    b.ws.send(JSON.stringify({ t: 'join', v: NET_VERSION, code: room.code, name: 'Guest' }));
    await b.wait('room');
    a.ws.send(JSON.stringify({ t: 'start' }));
    const start = (await b.wait('start')) as Extract<ServerMsg, { t: 'start' }>;
    expect(start.you).toBe(1);
    const t0 = Date.now();
    await new Promise((r) => setTimeout(r, 1000));
    const ticks = b.inbox.filter((m) => m.t === 'tick').length;
    const secs = (Date.now() - t0) / 1000;
    expect(ticks / secs).toBeGreaterThan(22);
    expect(ticks / secs).toBeLessThan(38);
    a.ws.close();
    b.ws.close();
  });
});

test('the host relays dispatch, frozen reconstruction, pause and resume to guests over real sockets', async () => {
  const a = await connect();
  const b = await connect();
  try {
    a.ws.send(
      JSON.stringify({ t: 'host', v: NET_VERSION, name: 'Host', mission: { incidentId: 'traffic-stop' } }),
    );
    const room = (await a.wait('room')) as Extract<ServerMsg, { t: 'room' }>;
    b.ws.send(JSON.stringify({ t: 'join', v: NET_VERSION, code: room.code, name: 'Guest' }));
    await b.wait('room');
    const base = { on: true, n: 2, t: 0, phase: 'intro', paused: false, directorCam: 0, seekId: 1 };
    const held = { ...base, phase: 'play', t: 18.2, elapsed: 1, holdIndex: 1 };
    for (const state of [
      { ...base, dispatch: true, elapsed: 0.5 },
      held,
      { ...held, paused: true, elapsed: 2 },
      { ...held, paused: false, elapsed: 2.1 },
      { ...held, holdIndex: -1, t: 7.4, seekId: 2 },
      { ...base, on: false },
    ]) {
      b.inbox.length = 0;
      a.ws.send(JSON.stringify({ t: 'watch', state }));
      expect(await b.wait('watch')).toEqual({ t: 'watch', state });
    }
  } finally {
    a.ws.close();
    b.ws.close();
  }
});
