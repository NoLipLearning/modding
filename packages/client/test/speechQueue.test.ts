import { describe, expect, test } from 'vitest';
import { SpeechQueue, STALE_AFTER, type Job, type Spoken } from '../src/audio/speechQueue';

function setup(serial = false) {
  let t = 0;
  const timers: { at: number; fn: () => void }[] = [];
  const q = new SpeechQueue({ now: () => t, after: (s, fn) => void timers.push({ at: t + s, fn }) }, serial);
  const advance = (s: number) => {
    const end = t + s;
    for (;;) {
      timers.sort((a, b) => a.at - b.at);
      const n = timers[0];
      if (!n || n.at > end) break;
      timers.shift();
      t = Math.max(t, n.at);
      n.fn();
    }
    t = end;
  };
  const log: string[] = [];
  const job = (who: string, text: string, o: Partial<Job> = {}, seconds = 2): Job => ({
    channel: who === 'dispatch' ? 'radio' : 'voice',
    who,
    text,
    urgent: false,
    play: (): Spoken => (log.push(`start:${text}`), { seconds, ended: null }),
    stop: () => void log.push(`stop:${text}`),
    ...o,
  });
  return { q, advance, log, job, now: () => t };
}

describe('speech queue', () => {
  test('one foreground for browser voices, dispatch and timed conversation even on urgent requests', () => {
    const { q, advance, log, job } = setup(true);
    void q.enqueue(job('dispatch', 'first'));
    void q.enqueue(job('officer', 'second', { lane: 'tts' }));
    advance(0.5);
    expect(log).toEqual(['start:first']);
    q.reserve(2);
    void q.enqueue(job('dispatch', 'news', { urgent: true }));
    advance(1);
    q.reserve(2);
    advance(1.9);
    expect(log).toEqual(['start:first', 'stop:first']);
    advance(0.2);
    expect(log.at(-1)).toBe('start:news');
    advance(2.2);
    expect(log.at(-1)).toBe('start:second');
  });
  test('radio lines play one after another', () => {
    const { q, advance, log, job } = setup();
    void q.enqueue(job('dispatch', 'a'));
    void q.enqueue(job('dispatch', 'b'));
    expect(log).toEqual(['start:a']);
    advance(2.2);
    expect(log).toEqual(['start:a', 'start:b']);
  });

  test('voices wait their turn with a gap; the same speaker replaces their queued line', () => {
    const { q, advance, log, job } = setup();
    void q.enqueue(job('driver', 'd1'));
    const lost = q.enqueue(job('officer', 'o1'));
    void q.enqueue(job('officer', 'o2'));
    return lost.then((r) => {
      expect(r).toBeNull();
      advance(2.1);
      expect(log).toEqual(['start:d1']);
      advance(0.2);
      expect(log).toEqual(['start:d1', 'start:o2']);
    });
  });

  test('stale voice lines are dropped', async () => {
    const { q, advance, log, job } = setup();
    void q.enqueue(job('driver', 'long', {}, STALE_AFTER + 2));
    const late = q.enqueue(job('civilian', 'late'));
    advance(STALE_AFTER + 3);
    expect(await late).toBeNull();
    expect(log).toEqual(['start:long']);
  });

  test('radio and voice overlap; urgent cuts in on its own channel only', () => {
    const { q, advance, log, job } = setup();
    void q.enqueue(job('dispatch', 'r'));
    void q.enqueue(job('driver', 'v'));
    expect(log).toEqual(['start:r', 'start:v']);
    void q.enqueue(job('officer', 'FREEZE', { urgent: true }));
    expect(log).toEqual(['start:r', 'start:v', 'stop:v', 'start:FREEZE']);
    advance(0.1);
    expect(log).not.toContain('stop:r');
  });

  test('done runs when a line finishes', () => {
    const { q, advance, job } = setup();
    let n = 0;
    void q.enqueue(job('officer', 'x', { done: () => void n++ }));
    advance(2.1);
    expect(n).toBe(1);
  });

  test('clearing the radio cuts the dispatch line and its queue but leaves the people talking', () => {
    const { q, log, job } = setup();
    void q.enqueue(job('dispatch', 'r1'));
    void q.enqueue(job('dispatch', 'r2'));
    void q.enqueue(job('driver', 'v'));
    q.clear('radio');
    expect(log).toEqual(['start:r1', 'start:v', 'stop:r1']);
  });
});

describe('busy (bug cleanup: grunts wait for queued lines too)', () => {
  test('reports a voice line playing from the queue, and goes quiet after it ends', () => {
    const { q, advance, job } = setup();
    expect(q.busy('voice')).toBe(false);
    void q.enqueue(job('driver', 'license?', {}, 2));
    advance(0.1);
    expect(q.busy('voice')).toBe(true);
    expect(q.busy('radio')).toBe(false);
    advance(5);
    expect(q.busy('voice')).toBe(false);
  });
});
