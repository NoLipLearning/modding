import { createServer, type Server } from 'node:http';
import { captureException } from '@sentry/node';
import { WebSocketServer, type WebSocket } from 'ws';
import { DT, TAKEN_OVER } from '@ci/sim';
import { loadContent, type Content } from './content';
import { Lobby } from './room';
import { staticFiles } from './static';
import { createReporter, githubApi, reportRoute, type GitHub } from './reports';
import { createStats, FLUSH_MS, issueStore, statsRoute } from './stats';
import { numbersRoute } from './numbers';
import { createDoor } from './door';

/** Biggest message a player may send (voice set-up data is the largest, a few KB). */
const MAX_MESSAGE = 64 * 1024;
/** Messages a second before a connection counts as flooding and is dropped. */
const MAX_RATE = 240;
/** Every line is asked for a sign of life this often; one that misses it twice is dead, so its officer is put safe. */
const ALIVE_MS = 5000;

export type GameServer = {
  port: number;
  lobby: Lobby;
  stats: ReturnType<typeof createStats>;
  close(): Promise<void>;
};

/**
 * The co-op game server: WebSockets on `/ws`, a health check on `/health`, and every room ticking
 * at the sim's own 30 Hz. `port` 0 picks a free port (tests). With `staticDir` it also serves the
 * built game page, so friends can open one link and play.
 */
export function startServer(opts: {
  port: number;
  content?: Content;
  host?: string;
  /** A built game page to serve too (packages/client/dist), so the same address is the game. */
  staticDir?: string;
  /** Where bug and crash reports go; default: GitHub issues when GITHUB_TOKEN and GITHUB_REPO are set. */
  github?: GitHub | null;
  /** The game's public address: a new copy waits there until nobody plays (door.ts). */
  site?: string;
}): Promise<GameServer> {
  const lobby = new Lobby(opts.content ?? loadContent(), Math.random, (e) => {
    console.error('a co-op call broke and was ended', e);
    captureException(e);
  });
  const door = createDoor(opts.site);
  const { GITHUB_TOKEN, GITHUB_REPO } = process.env;
  const github =
    opts.github !== undefined
      ? opts.github
      : GITHUB_TOKEN && GITHUB_REPO
        ? githubApi(GITHUB_TOKEN, GITHUB_REPO)
        : null;
  const reports = reportRoute(createReporter(github));
  const stats = createStats(
    github?.readBody && github.editBody ? issueStore(github as Required<GitHub>) : null,
  );
  const countIn = statsRoute(stats);
  const numbers = numbersRoute(() => stats.totals, github?.openReports ? () => github.openReports!() : null);
  const flushTimer = setInterval(() => void stats.flush(), FLUSH_MS);
  flushTimer.unref();
  const page = opts.staticDir ? staticFiles(opts.staticDir) : null;
  const http: Server = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(door.open ? 200 : 503, {
        'content-type': 'application/json',
        'access-control-allow-origin': '*',
      });
      res.end(JSON.stringify({ ok: door.open, rooms: lobby.rooms.size, playing: lobby.busy() }));
      return;
    }
    if (reports(req, res)) return;
    if (countIn(req, res)) return;
    if (numbers(req, res)) return;
    if (page?.(req, res)) return;
    res.writeHead(404).end();
  });
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_MESSAGE });
  wss.on('connection', (ws: WebSocket) => {
    const session = lobby.connect(
      (msg) => {
        if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
      },
      () => ws.close(TAKEN_OVER, 'playing from another window'),
    );
    let missed = 0;
    const alive = setInterval(() => {
      if (missed++ >= 2) return ws.terminate();
      ws.ping();
    }, ALIVE_MS);
    ws.on('pong', () => (missed = 0));
    let windowStart = Date.now();
    let count = 0;
    ws.on('message', (data, isBinary) => {
      const now = Date.now();
      if (now - windowStart > 1000) {
        windowStart = now;
        count = 0;
      }
      if (++count > MAX_RATE) return ws.close(1008, 'too many messages');
      if (isBinary) return;
      session.receive(data.toString());
    });
    ws.on('close', () => {
      clearInterval(alive);
      session.close();
    });
    ws.on('error', () => ws.close());
  });

  // A fixed 30 Hz clock that catches up after a slow tick instead of drifting.
  let next = performance.now();
  let timer: NodeJS.Timeout | null = null;
  const loop = () => {
    const now = performance.now();
    let n = 0;
    while (now >= next && n < 5) {
      lobby.tickAll();
      next += DT * 1000;
      n++;
    }
    if (now >= next) {
      // More than 5 ticks behind: skip ahead rather than spiral (and say so in the lag readout).
      lobby.meter.skip(Math.floor((now - next) / (DT * 1000)) + 1, now);
      next = now;
    }
    timer = setTimeout(loop, Math.max(0, next - performance.now()));
  };
  loop();

  return new Promise((resolve, reject) => {
    // The port is taken (or may not be used): stop the clock and say so instead of crashing.
    // (The WebSocket server repeats the same error; one report is enough.)
    wss.on('error', () => {});
    http.once('error', (e) => {
      if (timer) clearTimeout(timer);
      wss.close();
      reject(e);
    });
    http.listen(opts.port, opts.host, () => {
      const addr = http.address();
      const port = typeof addr === 'object' && addr ? addr.port : opts.port;
      resolve({
        port,
        lobby,
        stats,
        close: () =>
          new Promise<void>((done) => {
            if (timer) clearTimeout(timer);
            clearInterval(flushTimer);
            void stats.flush();
            for (const c of wss.clients) c.terminate();
            wss.close();
            http.close(() => done());
          }),
      });
    });
  });
}
