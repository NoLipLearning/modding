import { afterEach, expect, it, vi } from 'vitest';
import { createCapture } from '../src/mic/capture';

/** A microphone that hears `now`, a loudness from 0 to 1, whenever the test says so. */
let hear: (now: number) => void = () => {};
class Node {
  gain = { value: 1 };
  fftSize = 2048;
  onaudioprocess: ((e: unknown) => void) | null = null;
  connect = (to: Node) => to;
}
class Context {
  sampleRate = 48000;
  destination = new Node();
  createMediaStreamSource = () => new Node();
  createGain = () => new Node();
  createAnalyser = () => new Node();
  createScriptProcessor = () => {
    const n = new Node();
    hear = (v) =>
      n.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array(2048).fill(v) } });
    return n;
  };
  resume = async () => {};
  close = async () => {};
}
afterEach(() => vi.unstubAllGlobals());

it('a mic test right after a loud one does not still hear the loud one', async () => {
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('navigator', {
    mediaDevices: { getUserMedia: async () => ({ getTracks: () => [], getAudioTracks: () => [] }) },
  });
  const cap = createCapture();
  expect(await cap.open()).toBe(true);
  hear(0.5);
  expect(cap.level).toBeGreaterThan(0.5);
  cap.close();
  expect(await cap.open()).toBe(true);
  expect(cap.level).toBe(0);
});
