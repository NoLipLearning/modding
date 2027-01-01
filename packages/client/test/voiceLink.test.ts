import { beforeEach, describe, expect, test, vi } from 'vitest';

/**
 * The co-op voice link (Dec 26): the first player on the call rang once, and a friend who was not on
 * it yet (still in the lobby, joining late, reloading) never heard the ring, so they never heard
 * each other. The browser test failed on it whenever one of the two machines started slower.
 */
vi.mock('../src/audio/sfx', () => ({
  addMicToClip: () => {},
  audioGraph: () => null,
  friendGraph: () => null,
  sfx: { squelch: () => {} },
}));

type Desc = { type: string; sdp: string };
let made = 0;
/** A link that connects only when an answer matches the offer it made, like the real one. */
class FakePC {
  id = ++made;
  connectionState = 'new';
  localDescription: (Desc & { toJSON(): Desc }) | null = null;
  remoteDescription: Desc | null = null;
  onicecandidate: unknown = null;
  ontrack: unknown = null;
  addTrack() {}
  addTransceiver() {}
  close() {
    this.connectionState = 'closed';
  }
  async createOffer(): Promise<Desc> {
    return { type: 'offer', sdp: `offer ${this.id}` };
  }
  async createAnswer(): Promise<Desc> {
    return { type: 'answer', sdp: `answer to ${this.remoteDescription!.sdp}` };
  }
  async setLocalDescription(d: Desc) {
    this.localDescription = { ...d, toJSON: () => d };
    if (d.type === 'answer') this.connectionState = 'connected';
  }
  async setRemoteDescription(d: Desc) {
    if (d.type === 'answer' && d.sdp !== `answer to offer ${this.id}`)
      throw new Error('answer to another offer');
    if (d.type === 'offer' && this.localDescription) throw new Error('already on another call');
    this.remoteDescription = d;
    if (d.type === 'answer') this.connectionState = 'connected';
  }
  async addIceCandidate() {}
}

const settle = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 5));
};

async function pair() {
  const { createVoice } = await import('../src/net/voice');
  type V = ReturnType<typeof createVoice>;
  const players = [
    { id: 'p1', name: 'Eric' },
    { id: 'p2', name: 'Sam' },
  ];
  const at: Record<string, V> = {};
  const make = (id: string) => {
    const coop = {
      id,
      players,
      signal: (to: string, data: unknown) => {
        const copy: unknown = JSON.parse(JSON.stringify(data));
        queueMicrotask(() => at[to]?.onSignal(id, copy));
      },
    };
    at[id] = createVoice(coop as never, () => null);
  };
  make('p1');
  make('p2');
  const states = () => ['p1', 'p2'].map((id) => at[id]!.info().peers.map((p) => p.state));
  return { at, make, states };
}

describe('co-op voice link', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { addEventListener: () => {} });
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('RTCPeerConnection', FakePC);
  });
  const LINKED = [['connected'], ['connected']];

  test('both start together', async () => {
    const { at, states } = await pair();
    void at.p1!.start();
    void at.p2!.start();
    await settle();
    expect(states()).toEqual(LINKED);
  });

  for (const [first, late] of [
    ['p1', 'p2'],
    ['p2', 'p1'],
  ] as const)
    test(`${late} gets on the call after ${first}`, async () => {
      const { at, states } = await pair();
      await at[first]!.start();
      await settle();
      await at[late]!.start();
      await settle();
      expect(states()).toEqual(LINKED);
    });

  for (const id of ['p1', 'p2'] as const)
    test(`${id} reloads the page and takes the same seat again`, async () => {
      const { at, make, states } = await pair();
      await at.p1!.start();
      await at.p2!.start();
      await settle();
      make(id);
      await at[id]!.start();
      await settle();
      expect(states()).toEqual(LINKED);
    });
});
