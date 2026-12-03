import { describe, expect, test } from 'vitest';
import { judge, LagMeter, lagReport } from '../src/net/lag';

const calm = { tickMs: 2, tickMaxMs: 4, busy: 0.06, skipped: 0, rooms: 1 };

describe('co-op lag readout', () => {
  test('averages pings and measures jitter', () => {
    const m = new LagMeter();
    for (const p of [40, 60, 40, 60]) m.pong(p, calm);
    const s = m.summary();
    expect(s.ping).toEqual({ last: 60, avg: 50, min: 40, max: 60, jitter: 20, samples: 4 });
    expect(s.server).toEqual(calm);
    expect(s.grade).toBe('good');
  });

  test('keeps only the most recent pings', () => {
    const m = new LagMeter();
    for (let i = 0; i < 40; i++) m.pong(i < 10 ? 900 : 50);
    expect(m.summary().ping.max).toBe(50);
  });

  test('names the likely cause in plain words', () => {
    expect(judge(60, 5, { ...calm, busy: 0.9 }, 0).verdict).toMatch(/server is overloaded/);
    expect(judge(60, 5, { ...calm, skipped: 2 }, 0).grade).toBe('bad');
    expect(judge(60, 5, calm, 3).verdict).toMatch(/out of step/);
    expect(judge(250, 5, calm, 0).verdict).toMatch(/slow/);
    expect(judge(60, 80, calm, 0).verdict).toMatch(/bursts/);
    expect(judge(130, 5, calm, 0).grade).toBe('ok');
    expect(judge(60, 5, null, 0).grade).toBe('good');
  });

  test('the copied report carries every number', () => {
    const m = new LagMeter();
    m.pong(80, calm);
    m.resync();
    const text = lagReport(m.summary(), { room: 'ABCD', players: 2, when: new Date(0), fps: 59.6 });
    expect(text).toContain('Room ABCD, 2 players');
    expect(text).toContain('Ping: 80 ms average');
    expect(text).toContain('Server: 2 ms per tick (worst 4), 6% busy, 0 skipped ticks, 1 call running');
    expect(text).toContain('Resyncs: 1');
    expect(text).toContain('60 fps');
  });
});
