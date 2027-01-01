/**
 * Friends' voices. client/src/net/voice.ts asks a web browser for a link to each friend and for something to hear them with;
 * build/said.mjs gives it what is exported here under the names a browser has for it. The links themselves are Unity's side,
 * `globalThis.hosts.voice` (Assets/Scripts/Net/VoiceUnity.cs), and what comes in goes to the mixer by itself: `line` is its number.
 */
import { navigator as mics } from './mic';

type Host = {
  Open(id: number, servers: string): void;
  Talk(id: number): void;
  Listen(id: number): void;
  Say(pcm: Float32Array, rate: number): void;
  Offer(id: number, ask: number): void;
  Answer(id: number, ask: number): void;
  Local(id: number, ask: number, type: string, sdp: string): void;
  Remote(id: number, ask: number, type: string, sdp: string): void;
  Ice(id: number, candidate: string, mid: string | null, line: number): boolean;
  Take(): string | null;
  Close(id: number): void;
};
type Hosts = { hosts?: { voice?: Host; mic?: { readonly Rate: number } } };
const hosts = () => (globalThis as unknown as Hosts).hosts;
const host = () => hosts()?.voice;

type Said = { type: string; sdp: string };
type Candidate = { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
/** With a `toJSON` that nobody else sees, as a browser has it. */
const plain = <T extends object>(x: T): T & { toJSON(): T } =>
  Object.defineProperty({ ...x }, 'toJSON', { value: () => ({ ...x }) }) as T & { toJSON(): T };

/** A friend's voice: only something to hand on to the mixer. */
export class MediaStream {
  line = 0;
  getTracks = () => [];
  getAudioTracks = () => [];
}
/** Chrome needs something that plays a voice before it can be mixed. Here nothing does. */
export class Audio {
  srcObject: unknown = null;
  muted = false;
  play = async () => {};
}

let ids = 0;
let asks = 0;
const links = new Map<number, RTCPeerConnection>();
export class RTCPeerConnection {
  connectionState = 'new';
  localDescription: (Said & { toJSON(): Said }) | null = null;
  onicecandidate: ((e: { candidate: ReturnType<typeof plain<Candidate>> | null }) => void) | null = null;
  ontrack: ((e: { streams: MediaStream[]; track: object }) => void) | null = null;
  private readonly id = ++ids;
  private readonly waits = new Map<number, { yes: (d: Said) => void; no: (e: Error) => void }>();
  constructor(set: { iceServers?: object[] }) {
    host()!.Open(this.id, JSON.stringify(set.iceServers ?? []));
    links.set(this.id, this);
  }
  private ask(how: (ask: number) => void): Promise<Said> {
    return new Promise((yes, no) => {
      if (this.connectionState === 'closed') return no(new Error('this link is closed'));
      const ask = ++asks;
      this.waits.set(ask, { yes, no });
      how(ask);
    });
  }
  addTrack(): void {
    host()!.Talk(this.id);
  }
  addTransceiver(): void {
    host()!.Listen(this.id);
  }
  createOffer = () => this.ask((ask) => host()!.Offer(this.id, ask));
  createAnswer = () => this.ask((ask) => host()!.Answer(this.id, ask));
  async setLocalDescription(d: Said): Promise<void> {
    // Its first addresses may be there before Unity says that it is done.
    this.localDescription = plain({ type: d.type, sdp: d.sdp });
    await this.ask((ask) => host()!.Local(this.id, ask, d.type, d.sdp));
  }
  async setRemoteDescription(d: Said): Promise<void> {
    await this.ask((ask) => host()!.Remote(this.id, ask, d.type, d.sdp));
  }
  async addIceCandidate(c: Candidate): Promise<void> {
    if (this.connectionState === 'closed') return;
    if (!host()!.Ice(this.id, c.candidate, c.sdpMid, c.sdpMLineIndex ?? 0)) throw new Error('no such address');
  }
  close(): void {
    if (this.connectionState === 'closed') return;
    this.connectionState = 'closed';
    links.delete(this.id);
    this.waits.clear();
    host()!.Close(this.id);
  }
  hear(what: string, more: unknown): void {
    if (what === 'ice') this.onicecandidate?.({ candidate: plain(more as Candidate) });
    else if (what === 'state') this.connectionState = more as string;
    else if (what === 'track') {
      const s = new MediaStream();
      s.line = this.id;
      this.ontrack?.({ streams: [s], track: {} });
    } else {
      const { ask, why, type = '', sdp = '' } = more as { ask: number; why?: string } & Partial<Said>;
      const w = this.waits.get(ask);
      this.waits.delete(ask);
      if (what === 'yes') w?.yes({ type, sdp });
      else w?.no(new Error(why));
    }
  }
}

export const navigator = {
  mediaDevices: {
    async getUserMedia() {
      const mic = await mics.mediaDevices.getUserMedia();
      const [track] = mic.getTracks();
      const quiet = new Float32Array(8192);
      mic.heard.add((pcm) => {
        if (links.size) host()!.Say(track!.enabled ? pcm : quiet.subarray(0, pcm.length), hosts()!.mic!.Rate);
      });
      return mic;
    },
  },
};

/** At the start of a picture: what became of the links. */
export function voices(): void {
  const h = host();
  if (!h || !links.size) return;
  for (let s = h.Take(); s; s = h.Take()) {
    const { id, what, more } = JSON.parse(s) as { id: number; what: string; more: unknown };
    links.get(id)?.hear(what, more);
  }
}
