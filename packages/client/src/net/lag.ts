import type { ServerLoad } from '@ci/sim';

/** How the co-op connection is doing, in one word, for the HUD colour and the readout. */
export type LagGrade = 'good' | 'ok' | 'bad';

export type LagSummary = {
  /** Round trips to the server (ms) over the last minute or so. */
  ping: { last: number; avg: number; min: number; max: number; jitter: number; samples: number };
  server: ServerLoad | null;
  /** Times this computer fell out of step with the server and had to reload the call. */
  resyncs: number;
  /** Server ticks waiting to be played (the smoothing buffer); high means ticks arrive in bursts. */
  buffered: number;
  grade: LagGrade;
  /** One plain sentence on what the numbers mean. */
  verdict: string;
};

const KEEP = 30;

/** Collects ping replies, server load and resyncs for the co-op lag readout. */
export class LagMeter {
  private pings: number[] = [];
  private server: ServerLoad | null = null;
  private resyncs = 0;
  private buffered = 0;

  pong(ms: number, load?: ServerLoad): void {
    this.pings.push(ms);
    if (this.pings.length > KEEP) this.pings.shift();
    if (load) this.server = load;
  }

  resync(): void {
    this.resyncs++;
  }

  buffer(n: number): void {
    this.buffered = n;
  }

  get last(): number {
    return this.pings.at(-1) ?? 0;
  }

  summary(): LagSummary {
    const p = this.pings;
    const n = p.length;
    const avg = n ? p.reduce((a, b) => a + b, 0) / n : 0;
    // Jitter: the average change from one ping to the next.
    let jit = 0;
    for (let i = 1; i < n; i++) jit += Math.abs(p[i]! - p[i - 1]!);
    const jitter = n > 1 ? jit / (n - 1) : 0;
    const ping = {
      last: Math.round(this.last),
      avg: Math.round(avg),
      min: Math.round(n ? Math.min(...p) : 0),
      max: Math.round(n ? Math.max(...p) : 0),
      jitter: Math.round(jitter),
      samples: n,
    };
    const { grade, verdict } = judge(ping.avg, ping.jitter, this.server, this.resyncs);
    return { ping, server: this.server, resyncs: this.resyncs, buffered: this.buffered, grade, verdict };
  }
}

/** Turns the numbers into a grade and a sentence a non-programmer can act on. */
export function judge(
  avgPing: number,
  jitter: number,
  server: ServerLoad | null,
  resyncs: number,
): { grade: LagGrade; verdict: string } {
  if (server && (server.busy >= 0.8 || server.skipped > 0))
    return { grade: 'bad', verdict: 'The server is overloaded: it can’t keep up with the game.' };
  if (resyncs >= 3)
    return { grade: 'bad', verdict: 'This computer keeps falling out of step with the server.' };
  if (avgPing >= 200)
    return { grade: 'bad', verdict: 'The trip to the server is slow (far away, or a weak connection).' };
  if (jitter >= 60) return { grade: 'bad', verdict: 'The connection is uneven: messages arrive in bursts.' };
  if (avgPing >= 110 || jitter >= 30 || (server && server.busy >= 0.5))
    return { grade: 'ok', verdict: 'Playable, with some delay.' };
  return { grade: 'good', verdict: 'The connection looks healthy.' };
}

/** The text "Copy lag report" puts on the clipboard. */
export function lagReport(
  s: LagSummary,
  ctx: { room: string; players: number; when: Date; fps?: number },
): string {
  const lines = [
    `Critical Incident co-op lag report, ${ctx.when.toISOString()}`,
    `Room ${ctx.room}, ${ctx.players} ${ctx.players === 1 ? 'player' : 'players'}`,
    `Verdict: ${s.grade.toUpperCase()}. ${s.verdict}`,
    `Ping: ${s.ping.avg} ms average (last ${s.ping.last}, best ${s.ping.min}, worst ${s.ping.max}), jitter ${s.ping.jitter} ms, ${s.ping.samples} samples`,
    s.server
      ? `Server: ${s.server.tickMs} ms per tick (worst ${s.server.tickMaxMs}), ${Math.round(s.server.busy * 100)}% busy, ${s.server.skipped} skipped ticks, ${s.server.rooms} ${s.server.rooms === 1 ? 'call' : 'calls'} running`
      : 'Server: no numbers yet (an older server, or no reply)',
    `Resyncs: ${s.resyncs}, buffered ticks: ${s.buffered}`,
  ];
  if (ctx.fps !== undefined) lines.push(`This computer: ${Math.round(ctx.fps)} fps`);
  return lines.join('\n');
}
