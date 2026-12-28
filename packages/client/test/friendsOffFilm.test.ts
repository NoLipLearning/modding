import { expect, test, vi } from 'vitest';

/**
 * A bug video is sent to the developers, and a friend on the call never pressed Send (Dec 28): what the films hear has the game
 * in it, and no friend's voice. The friend still has to reach the speakers, in the air and on the radio.
 */
type Part = { kind: string; to: Part[]; [more: string]: unknown };
const knob = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }); // prettier-ignore
const parts: Part[] = [];
function part(kind: string): Part {
  const knobs: Record<string, unknown> = {};
  const p = new Proxy({ kind, to: [] as Part[] } as Part, {
    get(o, k: string) {
      if (k in o) return o[k];
      if (k === 'connect') return (x: Part) => (o.to.push(x), x);
      if (['disconnect', 'start', 'stop'].includes(k)) return () => {};
      if (k === 'stream') return (knobs[k] ??= {});
      return typeof k === 'string' ? (knobs[k] ??= knob()) : undefined;
    },
  });
  parts.push(p);
  return p;
}
const speakers = part('speakers');
class FakeContext {
  currentTime = 0;
  sampleRate = 48000;
  state = 'running';
  destination = speakers;
  constructor() {
    return new Proxy(this, {
      get(o, k: string) {
        if (k in o) return (o as unknown as Record<string, unknown>)[k];
        if (k === 'createBuffer')
          return (_: number, n: number) => ({
            duration: 1,
            length: n,
            getChannelData: () => new Float32Array(n),
          });
        if (k === 'decodeAudioData') return () => new Promise(() => {});
        return String(k).startsWith('create') ? () => part(String(k).slice(6)) : () => {};
      },
    });
  }
}
const reaches = (from: Part, to: Part, seen = new Set<Part>()): boolean =>
  from === to || (!seen.has(from) && (seen.add(from), from.to.some((p) => reaches(p, to, seen))));

test('a friend is heard, and is on no film', async () => {
  const links: { ontrack?: (e: unknown) => void }[] = [];
  vi.stubGlobal('window', { addEventListener: () => {} });
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('document', { baseURI: 'http://localhost/' });
  vi.stubGlobal('fetch', () => new Promise(() => {}));
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('Audio', class { play = async () => {}; }); // prettier-ignore
  vi.stubGlobal('RTCPeerConnection', class {
    connectionState = 'new';
    constructor() { links.push(this as never); }
    addTransceiver() {}
    close() {}
    createOffer = async () => ({ type: 'offer', sdp: '' });
    localDescription = { toJSON: () => ({}) };
    setLocalDescription = async () => {};
  }); // prettier-ignore
  const { initAudio, gameAudioStream, audioGraph } = await import('../src/audio/sfx');
  const { createVoice } = await import('../src/net/voice');
  initAudio();
  expect(gameAudioStream()).not.toBeNull();
  const film = parts.find((p) => p.kind === 'MediaStreamDestination')!;

  const players = [{ id: 'p1', name: 'Eric' }, { id: 'p2', name: 'Sam' }]; // prettier-ignore
  const voice = createVoice({ id: 'p1', players, signal() {} } as never, () => null);
  await voice.start();
  await vi.waitFor(() => expect(links.length).toBeGreaterThan(0));
  links[0]!.ontrack!({ streams: [{}] });
  const friend = parts.find((p) => p.kind === 'MediaStreamSource')!;

  expect(friend.to).toHaveLength(2);
  for (const way of friend.to) {
    expect(reaches(way, speakers)).toBe(true);
    expect(reaches(way, film)).toBe(false);
  }
  // The game itself is on the film as before.
  const g = audioGraph()!;
  for (const bus of [g.sfx, g.radio, g.dry]) expect(reaches(bus as never, film)).toBe(true);
});
