import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import WebSocket from 'ws';
import { startServer, type GameServer } from '../src/index';
import { SAME_ORIGIN_META } from '../src/static';

let server: GameServer;
let base: string;
beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-dist-'));
  writeFileSync(
    join(dir, 'index.html'),
    '<!doctype html><html><head><title>t</title></head><body>game</body></html>',
  );
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'assets', 'main-abc.js'), 'console.log(1)');
  mkdirSync(join(dir, 'voice'));
  writeFileSync(join(dir, 'voice', 'index.json'), '{}');
  server = await startServer({ port: 0, host: '127.0.0.1', staticDir: dir });
  base = `http://127.0.0.1:${server.port}`;
});
afterAll(() => server.close());

describe('the hosted server also serves the game page', () => {
  test('the page is marked so co-op connects back to the same address', async () => {
    const res = await fetch(`${base}/?room=ABCD`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
    const html = await res.text();
    expect(html).toContain(SAME_ORIGIN_META);
    expect(html).toContain('game');
  });

  test('built files come with their types', async () => {
    const js = await fetch(`${base}/assets/main-abc.js`);
    expect(js.headers.get('content-type')).toContain('javascript');
    expect(js.headers.get('cache-control')).toContain('immutable');
    const json = await fetch(`${base}/voice/index.json`);
    expect(json.headers.get('content-type')).toContain('application/json');
  });

  test('missing files and paths outside the build are not found', async () => {
    expect((await fetch(`${base}/nope.js`)).status).toBe(404);
    expect((await fetch(`${base}/..%2Fpackage.json`)).status).toBe(404);
    expect((await fetch(`${base}/%2e%2e/%2e%2e/package.json`)).status).toBe(404);
  });

  test('health and co-op still work on the same port', async () => {
    expect(await (await fetch(`${base}/health`)).json()).toMatchObject({ ok: true });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
    await new Promise<void>((ok, fail) => {
      ws.on('open', () => ok());
      ws.on('error', fail);
    });
    ws.close();
  });
});
