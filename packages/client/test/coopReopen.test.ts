import { expect, test, vi } from 'vitest';
import { createCoop } from '../src/net/coop';

/** (By name: the page's own type check must not take the server in.) */
type Server = { port: number; close(): Promise<void> };
const home = '../../server/src/server';
const { startServer } = (await import(home)) as {
  startServer(o: { port: number; github: null }): Promise<Server>;
};

/** Dec 26, the known problems list: "a server crash loses the room". */
test('the server goes down mid-call: both players find their room again under the same code', async () => {
  let server = await startServer({ port: 0, github: null });
  const { port } = server;
  const url = () => `ws://127.0.0.1:${port}/ws`;
  const why: string[] = [];
  const player = () => {
    const quiet = () => undefined;
    return createCoop(
      {
        onRoom: quiet,
        onStart: quiet,
        onStartShift: quiet,
        onShift: quiet,
        onWorld: quiet,
        onError: quiet,
        onClose: quiet,
        onStranded: (w) => why.push(w),
      },
      url,
      100,
    );
  };
  const [host, guest] = [player(), player()];
  const until = (f: () => boolean) => vi.waitFor(() => expect(f()).toBe(true), { timeout: 10_000 });
  try {
    host.host('Eric', { incidentId: 'traffic-stop' });
    await until(() => host.status === 'lobby');
    const { code } = host;
    guest.join(code, 'Sam');
    await until(() => guest.players.length === 2);
    host.start();
    await until(() => host.status === 'playing' && guest.status === 'playing');
    await server.close();
    await until(() => host.status !== 'playing' && guest.status !== 'playing');
    server = await startServer({ port, github: null });
    await until(() => host.players.length === 2 && host.status === 'lobby' && guest.status === 'lobby');
    expect([host.code, guest.code]).toEqual([code, code]);
    expect([host.isHost, guest.isHost]).toEqual([true, false]);
    expect(why).toContain('reopened');
    expect(why).not.toContain('gone');
    host.start();
    await until(() => host.status === 'playing' && guest.status === 'playing');
  } finally {
    host.leave();
    guest.leave();
    await server.close();
  }
}, 40_000);
