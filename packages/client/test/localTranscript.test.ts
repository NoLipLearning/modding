import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createMic, type LocalRecognizer } from '../src/mic/mic';
vi.mock('../src/mic/capture', () => ({
  rms: () => 0.18,
  createCapture: () => ({
    state: 'ready',
    holding: false,
    open: async () => true,
    decay() {},
    close() {},
    begin() {
      this.holding = true;
    },
    end() {
      this.holding = false;
      return { rate: 16000, seconds: 0.6, samples: new Float32Array(9600) };
    },
  }),
}));
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal(
    'SpeechRecognition',
    vi.fn(() => {
      throw Error('unexpected browser fallback');
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
function setup(recognize: LocalRecognizer, builtIn = false) {
  const act = vi.fn();
  let world = 1,
    blocked = false;
  const mic = createMic({
    offline: {
      state: 'ready',
      progress: 100,
      warm() {},
      hear: async (clip) => recognize(clip, new AbortController().signal),
    },
    enabled: () => true,
    session: () => world,
    blocked: () => blocked,
    allowed: () => true,
    label: (a) => a,
    context: (s) => (s === 'go on' ? 'ask:check:listen' : null),
    act,
    key: () => 'KeyN',
  });
  if (!builtIn) mic.setLocalRecognizer(recognize);
  const tap = async () => {
    await vi.advanceTimersByTimeAsync(20);
    window.dispatchEvent(Object.assign(new Event('keydown'), { code: 'KeyN' }));
    await vi.advanceTimersByTimeAsync(600);
    window.dispatchEvent(Object.assign(new Event('keyup'), { code: 'KeyN' }));
    await vi.advanceTimersByTimeAsync(1);
  };
  return {
    act,
    tap,
    mic,
    newCall: () => world++,
    pause: () => {
      blocked = true;
    },
  };
}
it('accepts a final offline result once, and never calls browser recognition', async () => {
  const { act, tap, mic } = setup(async (clip) => (clip.rate === 16000 ? 'go on' : ''));
  await tap();
  await vi.advanceTimersByTimeAsync(1200);
  expect(act).toHaveBeenCalledTimes(1);
  expect(act.mock.calls[0]![0]).toBe('ask:check:listen');
  expect(Reflect.get(globalThis, 'SpeechRecognition')).not.toHaveBeenCalled();
  mic.close();
});
it('drops stale results on pause, timeout, call changes and closure', async () => {
  for (const reason of ['pause', 'timeout', 'newCall', 'close']) {
    let done: (s: string) => void = () => {};
    const s = setup(
      () =>
        new Promise<string>((resolve) => {
          done = resolve;
        }),
    );
    await s.tap();
    if (reason === 'pause') s.pause();
    if (reason === 'newCall') s.newCall();
    if (reason === 'close') s.mic.close();
    if (reason === 'timeout') await vi.advanceTimersByTimeAsync(950);
    done('go on');
    await vi.advanceTimersByTimeAsync(10);
    expect(s.act).not.toHaveBeenCalled();
    s.mic.close();
  }
});
it('uses the newest turn and ignores late responses to a superseded one', async () => {
  const waiting: ((s: string) => void)[] = [];
  const s = setup(() => new Promise<string>((r) => waiting.push(r)));
  await s.tap();
  await s.tap();
  waiting[0]!('go on');
  waiting[1]!('go on');
  await vi.advanceTimersByTimeAsync(10);
  expect(s.act).toHaveBeenCalledTimes(1);
});
it('lets an external recognizer own the key without a second capture', async () => {
  const decode = vi.fn(() => 'go on');
  const { act, tap, mic } = setup(decode);
  mic.setExternalInput(true);
  await tap();
  expect(decode).not.toHaveBeenCalled();
  mic.acceptTranscript('go on');
  expect(act).toHaveBeenCalledTimes(1);
  expect(Reflect.get(globalThis, 'SpeechRecognition')).not.toHaveBeenCalled();
  mic.close();
});

it('routes built-in offline results to the current turn and discards stale calls', async () => {
  const s = setup(async () => 'go on', true);
  await s.tap();
  expect(s.act).toHaveBeenCalledTimes(1);
  expect(s.act.mock.calls[0]![0]).toBe('ask:check:listen');
  s.mic.close();
  let finish = (value: string) => {
    void value;
  };
  const late = setup(
    () =>
      new Promise<string>((resolve) => {
        finish = resolve;
      }),
    true,
  );
  await late.tap();
  late.newCall();
  finish('go on');
  await vi.advanceTimersByTimeAsync(10);
  expect(late.act).not.toHaveBeenCalled();
  late.mic.close();
});
