import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  CLIP_PERIOD_S,
  PART_S,
  clipFileName,
  createBugClipRecorder,
  createCallRecorder,
  pickClipType,
} from '../src/bugClip';

/** A stand-in MediaRecorder: hands over one chunk saying how long it ran when stopped. */
class FakeRecorder {
  static made = 0;
  static isTypeSupported = (t: string) => t.startsWith('video/webm');
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType: string;
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_s: unknown, o: { mimeType: string }) {
    this.mimeType = o.mimeType;
    FakeRecorder.made++;
  }
  start() {
    this.state = 'recording';
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['video']) });
    this.onstop?.();
  }
}

const canvas = () =>
  ({
    captureStream: () => ({ getVideoTracks: () => [{ stop() {} }] }),
  }) as unknown as HTMLCanvasElement;

function fakeBrowser() {
  FakeRecorder.made = 0;
  vi.stubGlobal('MediaRecorder', FakeRecorder);
  vi.stubGlobal(
    'MediaStream',
    class {
      constructor(public tracks: unknown[]) {}
    },
  );
}
afterEach(() => vi.unstubAllGlobals());

/** Plays `seconds` of a call at 60 fps. */
const play = (r: ReturnType<typeof createBugClipRecorder>, seconds: number, paused = false) => {
  for (let i = 0; i < seconds * 60; i++) r.tick(1000 / 60, true, paused);
};

describe('bug clips (the last seconds of play, for F8)', () => {
  test('picks a format the browser can record, best first', () => {
    expect(pickClipType((t) => t === 'video/webm')?.[1]).toBe('webm');
    expect(pickClipType((t) => t.startsWith('video/mp4'))?.[0]).toBe('video/mp4;codecs=avc1,mp4a.40.2');
    expect(pickClipType(() => false)).toBeNull();
  });

  test('a clip is always between half a period and a whole period long, however long the call', async () => {
    fakeBrowser();
    expect(createBugClipRecorder(canvas(), () => null).supported).toBe(true);
    for (const at of [3, 11, 19, 27, 64, 333]) {
      const r = createBugClipRecorder(canvas(), () => null);
      play(r, at);
      const c = await r.take();
      expect(c).not.toBeNull();
      if (at < CLIP_PERIOD_S / 2) expect(c!.seconds).toBeCloseTo(at, 0);
      else {
        expect(c!.seconds).toBeGreaterThanOrEqual(CLIP_PERIOD_S / 2 - 0.1);
        expect(c!.seconds).toBeLessThanOrEqual(CLIP_PERIOD_S + 0.1);
      }
    }
  });

  test('a computer that needs eight seconds to finish the file still sends it', async () => {
    fakeBrowser();
    class Slow extends FakeRecorder {
      override stop() {
        this.state = 'inactive';
        setTimeout(() => FakeRecorder.prototype.stop.call(this), 8000);
      }
    }
    vi.stubGlobal('MediaRecorder', Slow);
    vi.useFakeTimers();
    try {
      const bug = createBugClipRecorder(canvas(), () => null);
      play(bug, 12);
      const call = createCallRecorder(canvas(), () => null);
      for (let i = 0; i < 600; i++) call.tick(1000 / 60, false);
      const both = Promise.all([bug.take(), call.take()]);
      await vi.advanceTimersByTimeAsync(30_000);
      const [clip, film] = await both;
      expect(clip?.blob.size).toBeGreaterThan(0);
      expect(film).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test('over a long call only two recorders run, and pausing does not add to the clip', async () => {
    fakeBrowser();
    const r = createBugClipRecorder(canvas(), () => null);
    for (const at of [27, 64, 333]) {
      FakeRecorder.made = 0;
      const one = createBugClipRecorder(canvas(), () => null);
      play(one, at);
      // 1 to start, 1 half a period later, then one restart per half period.
      expect(FakeRecorder.made).toBeLessThanOrEqual(2 + Math.ceil(at / (CLIP_PERIOD_S / 2)));
      const c = await one.take();
      expect(c!.seconds).toBeGreaterThanOrEqual(CLIP_PERIOD_S / 2 - 0.1);
      expect(c!.seconds).toBeLessThanOrEqual(CLIP_PERIOD_S + 0.1);
    }
    play(r, 6);
    play(r, 30, true);
    const c = await r.take();
    expect(c!.seconds).toBeCloseTo(6, 0);
    expect(c!.ext).toBe('webm');
  });

  test('stops and throws the footage away when the call ends', async () => {
    fakeBrowser();
    const r = createBugClipRecorder(canvas(), () => null);
    play(r, 12);
    expect(r.recording).toBe(true);
    r.tick(16, false, false);
    expect(r.recording).toBe(false);
    expect(await r.take()).toBeNull();
  });

  test('without a recorder in the browser it quietly does nothing', async () => {
    const r = createBugClipRecorder(canvas(), () => null);
    expect(r.supported).toBe(false);
    play(r, 5);
    expect(await r.take()).toBeNull();
  });

  test('names the file so a player can find it in Downloads', () => {
    expect(clipFileName('mp4', new Date(2026, 11, 19, 0, 42, 7))).toBe(
      'paid-leave-bug-2026-12-19-004207.mp4',
    );
  });
});

describe('the film of a whole call (Rate the calls)', () => {
  const film = (seconds: number, paused = 0) => {
    fakeBrowser();
    const r = createCallRecorder(canvas(), () => null);
    for (let i = 0; i < seconds * 60; i++) r.tick(1000 / 60, false);
    for (let i = 0; i < paused * 60; i++) r.tick(1000 / 60, true);
    return r;
  };
  test('is one file from the first frame to the last, without the pauses', async () => {
    const r = film(80, 30);
    const got = await r.take();
    expect(got.map((c) => Math.round(c.seconds))).toEqual([80]);
    expect(FakeRecorder.made).toBe(1);
    expect(await r.take()).toEqual([]);
  });
  test('a very long call becomes several files, in order', async () => {
    const got = await film(PART_S * 2 + 10).take();
    expect(got.map((c) => Math.round(c.seconds))).toEqual([PART_S, PART_S, 10]);
  });
  test('a call left halfway is thrown away', async () => {
    const r = film(20);
    r.stop();
    expect(await r.take()).toEqual([]);
  });
});
