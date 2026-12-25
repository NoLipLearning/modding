import { afterEach, expect, test } from 'vitest';
import WebSocket from 'ws';
import { NET_VERSION } from '@ci/sim';
import { startServer, type GameServer } from '../src/index';
import { createDoor } from '../src/door';

const now = () => Promise.resolve();
let servers: GameServer[] = [];
afterEach(async () => {
  await Promise.all(servers.map((s) => s.close()));
  servers = [];
});

test('a new version waits while people play, and opens when they stop', async () => {
  const counts = [3, 3, 1, 0];
  let asked = 0;
  const seen: boolean[] = [];
  const door = createDoor(
    'https://game.example/',
    (url) => {
      expect(url).toBe('https://game.example/health');
      seen.push(door.open);
      return now().then(() => ({ playing: counts[asked++]! }));
    },
    now,
  );
  await door.opened;
  expect(asked).toBe(4);
  expect(door.open).toBe(true);
});

test('one missed answer does not open it; a server that is really gone does', async () => {
  const answers = [null, 2, null, null, 2, null, null, null];
  let asked = 0;
  const door = createDoor(
    'https://game.example',
    async () => {
      const playing = answers[asked++];
      if (playing === null || playing === undefined) throw new Error('no answer');
      return { playing };
    },
    now,
  );
  await door.opened;
  expect(asked).toBe(8);
});

test('without a public address it is open at once', () => {
  expect(createDoor(undefined).open).toBe(true);
});

test('the health check says who is playing, and says no while the door is shut', async () => {
  const old = await startServer({ port: 0, host: '127.0.0.1' });
  servers.push(old);
  const ws = new WebSocket(`ws://127.0.0.1:${old.port}/ws`);
  await new Promise((r) => ws.on('open', r));
  ws.send(JSON.stringify({ t: 'host', v: NET_VERSION, name: 'A', mission: { incidentId: 'traffic-stop' } }));
  await new Promise((r) => ws.once('message', r));
  expect(await (await fetch(`http://127.0.0.1:${old.port}/health`)).json()).toMatchObject({ playing: 1 });
  const next = await startServer({ port: 0, host: '127.0.0.1', site: `http://127.0.0.1:${old.port}` });
  servers.push(next);
  await new Promise((r) => setTimeout(r, 200));
  expect((await fetch(`http://127.0.0.1:${next.port}/health`)).status).toBe(503);
  ws.terminate();
});
