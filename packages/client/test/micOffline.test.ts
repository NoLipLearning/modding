import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOfflineListener, type Listener } from '../src/mic/offline';
import { createMic } from '../src/mic/mic';

/** A pretend worker: records what it was sent, and the test answers for it. */
function fakeWorker() {
  const sent: { type: string; id?: number }[] = [];
  const w = {
    onmessage: null as ((e: { data: unknown }) => void) | null,
    onerror: null as (() => void) | null,
    postMessage: (m: { type: string; id?: number }) => sent.push(m),
    reply: (data: unknown) => w.onmessage?.({ data }),
  };
  return { w, sent };
}

const clip = { samples: new Float32Array(16000).fill(0.2), rate: 16000, seconds: 1 };

describe('offline mic listener', () => {
  it('downloads once, reports progress, then hears', async () => {
    const { w, sent } = fakeWorker();
    const l = createOfflineListener(() => w as unknown as Worker);
    expect(l.state).toBe('idle');
    l.warm();
    l.warm();
    expect(sent.filter((m) => m.type === 'load')).toHaveLength(1);
    expect(l.state).toBe('loading');
    w.reply({ type: 'progress', pct: 40 });
    expect(l.progress).toBe(40);
    w.reply({ type: 'ready' });
    expect(l.state).toBe('ready');
    const p = l.hear(clip);
    const ask = sent.find((m) => m.type === 'hear')!;
    w.reply({ type: 'heard', id: ask.id, text: 'Show me your hands.' });
    expect(await p).toBe('Show me your hands.');
  });

  it('gives up cleanly when the download fails', async () => {
    const { w, sent } = fakeWorker();
    const l = createOfflineListener(() => w as unknown as Worker);
    const p = l.hear(clip);
    w.reply({ type: 'failed', id: sent.at(-1)!.id, why: 'offline' });
    expect(await p).toBeNull();
    expect(l.state).toBe('failed');
    expect(await l.hear(clip)).toBeNull();
  });
});

describe('mic mode picks a listener', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = (state: Listener['state']): Listener => ({
    state,
    progress: 25,
    warm: () => {},
    hear: async () => '',
  });
  const mic = (l: Listener, want: 'offline' | 'browser' = 'offline') => {
    vi.stubGlobal('window', { addEventListener: () => {} });
    return createMic({
      enabled: () => true,
      key: () => 'KeyN',
      allowed: () => true,
      label: (a) => a,
      act: () => {},
      blocked: () => false,
      listener: () => want,
      offline: l,
    });
  };
  // No browser speech service in this test, like Firefox or Safari.
  it('uses the offline listener once it is ready', () => {
    expect(mic(stub('ready')).route).toBe('offline');
  });
  it('waits for the download and shows its progress instead of saying "...what?"', () => {
    const m = mic(stub('loading'));
    expect(m.route).toBe('wait');
    expect(m.hud().loading).toBe(25);
    expect(m.hud().problem).toBeUndefined();
  });
  it('says the browser cannot hear only when nothing can', () => {
    expect(mic(stub('failed')).hud().problem).toBe('unsupported');
    expect(mic(stub('ready'), 'browser').hud().problem).toBe('unsupported');
  });
});
