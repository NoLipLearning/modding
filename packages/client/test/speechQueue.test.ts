import { describe, expect, test } from 'vitest';
import {
  AGAIN_MAX,
  AGAIN_WITHIN,
  SpeechQueue,
  STALE_AFTER,
  type Job,
  type Spoken,
} from '../src/audio/speechQueue';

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

describe('dispatch is heard even when people at the scene keep talking', () => {
  const line = (s: ReturnType<typeof setup>, o: Partial<Job> = {}) =>
    s.job('dispatch', 'news', { quiet: 1, again: () => void s.log.push('again'), ...o }, 4);

  test('a line talked over near its start is said again from the top in the next quiet moment', () => {
    const s = setup(true);
    void s.q.enqueue(line(s));
    s.advance(1);
    s.q.reserve(3);
    expect(s.log).toEqual(['start:news', 'stop:news']);
    s.advance(4.5); // three seconds of talk, then not yet two seconds of quiet
    expect(s.log).toHaveLength(2);
    s.advance(1);
    expect(s.log).toEqual(['start:news', 'stop:news', 'start:news', 'again']);
  });

  test('a line that was mostly heard, or cut for good, or cleared, is not said again', () => {
    for (const end of ['mostly', 'cut', 'clear']) {
      const s = setup(true);
      void s.q.enqueue(line(s));
      s.advance(end === 'mostly' ? 3 : 1);
      if (end === 'mostly') s.q.reserve(1);
      if (end === 'cut') s.q.cut('radio');
      if (end === 'clear') s.q.clear();
      s.advance(20);
      expect(s.log, end).toEqual(['start:news', 'stop:news']);
    }
  });

  test('old news is dropped, and nothing is started over more than twice', () => {
    const old = setup(true);
    void old.q.enqueue(line(old));
    old.advance(1);
    old.q.reserve(AGAIN_WITHIN + 1);
    old.advance(60);
    expect(old.log).toEqual(['start:news', 'stop:news']);

    const s = setup(true);
    void s.q.enqueue(line(s));
    for (let i = 0; i < 6; i++) {
      s.advance(0.5);
      s.q.reserve(0.5);
      s.advance(3.6);
    }
    expect(s.log.filter((l) => l === 'start:news').length).toBeLessThanOrEqual(AGAIN_MAX + 1);
  });
});
