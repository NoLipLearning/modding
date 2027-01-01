import type { World } from '@ci/sim';
import { addMicToClip, audioGraph, friendGraph, sfx } from '../audio/sfx';
import type { Coop } from './coop';
import {
  callsFirst,
  clampVolume,
  FAR,
  iceConfig,
  OPEN_CUTOFF,
  teammateMix,
  voiceTrouble,
  walledOff,
  type MicState,
} from './voiceMix';

/**
 * Public STUN, plus a relay (TURN) only if one is set at build time with VITE_TURN_URL (and
 * VITE_TURN_USER, VITE_TURN_PASS). Unset, nothing changes. A relay costs money: Eric decides.
 */
const ICE: RTCConfiguration = iceConfig({
  url: import.meta.env.VITE_TURN_URL as string | undefined,
  user: import.meta.env.VITE_TURN_USER as string | undefined,
  pass: import.meta.env.VITE_TURN_PASS as string | undefined,
});
/** Hold to talk on the radio (everyone hears you, wherever they are). */
export const RADIO_KEY = 'KeyN';
/** Mutes or unmutes your microphone. */
export const MUTE_KEY = 'KeyM';

/** `n` names the ring a message belongs to: an answer to an older ring is not for this link. */
type Signal =
  | { kind: 'sdp'; sdp: RTCSessionDescriptionInit; n?: string }
  | { kind: 'ice'; c: RTCIceCandidateInit; n?: string }
  /** "My voice just started": whoever rings first rings (again), as the first ring may have found nobody. */
  | { kind: 'hello' }
  | { kind: 'radio'; on: boolean };

type Peer = {
  id: string;
  n: string;
  pc: RTCPeerConnection;
  el: HTMLAudioElement | null;
  src: MediaStreamAudioSourceNode | null;
  prox: GainNode | null;
  /** Low-pass on the in-the-air voice: open normally, muffled through a wall. */
  muffle: BiquadFilterNode | null;
  pan: PannerNode | null;
  radio: GainNode | null;
  radioOn: boolean;
  /** Last mix applied (tests read it). */
  mix: { prox: number; radio: number; cutoff: number };
};

export type { MicState };

/**
 * Voice between the players on a co-op call: a WebRTC audio link to each teammate, set up
 * through the game server. Their voice comes from where their officer stands and fades with
 * distance; while they hold the radio key it also comes over your shoulder radio, at full
 * volume, with the radio's squelch and filter.
 */
export function createVoice(coop: Coop, world: () => World | null) {
  const peers = new Map<string, Peer>();
  let mic: MediaStream | null = null;
  let micState: MicState = 'off';
  let selfMuted = false;
  let talking = false;
  let active = false;
  let ready = false;
  const early: { from: string; data: Signal }[] = [];
  /** Your volume for each teammate, by name (ids change when someone rejoins). */
  const volumes = new Map<string, number>();
  const nameOf = (id: string) => coop.players.find((x) => x.id === id)?.name ?? id;
  /** Teammates you muted, by name. */
  const mutedNames = new Set<string>();
  const isMuted = (id: string) => mutedNames.has(nameOf(id));

  const send = (to: string, s: Signal) => coop.signal(to, s);

  function peer(id: string, n: string = Math.random().toString(36).slice(2)): Peer {
    const had = peers.get(id);
    if (had) return had;
    const pc = new RTCPeerConnection(ICE);
    const p: Peer = {
      id,
      n,
      pc,
      el: null,
      src: null,
      prox: null,
      muffle: null,
      pan: null,
      radio: null,
      radioOn: false,
      mix: { prox: 0, radio: 0, cutoff: OPEN_CUTOFF },
    };
    peers.set(id, p);
    if (mic) for (const t of mic.getTracks()) pc.addTrack(t, mic);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (e) => {
      if (e.candidate) send(id, { kind: 'ice', c: e.candidate.toJSON(), n });
    };
    pc.ontrack = (e) => attach(p, e.streams[0] ?? new MediaStream([e.track]));
    return p;
  }

  /** Routes a teammate's audio to the speakers, in the air and on the radio, past everything that films. */
  function attach(p: Peer, stream: MediaStream): void {
    const g = friendGraph();
    if (!g || p.src) return;
    // Chrome only feeds a remote WebRTC stream to Web Audio while a media element plays it.
    const el = new Audio();
    el.srcObject = stream;
    el.muted = true;
    void el.play().catch(() => {});
    p.el = el;
    p.src = g.ctx.createMediaStreamSource(stream);
    p.prox = g.ctx.createGain();
    p.prox.gain.value = 0;
    p.pan = g.ctx.createPanner();
    p.pan.panningModel = 'HRTF';
    p.pan.distanceModel = 'linear';
    p.pan.rolloffFactor = 0; // distance is in the gain; the panner only gives direction
    p.muffle = g.ctx.createBiquadFilter();
    p.muffle.type = 'lowpass';
    p.muffle.frequency.value = OPEN_CUTOFF;
    p.muffle.Q.value = 0.7;
    p.radio = g.ctx.createGain();
    p.radio.gain.value = 0;
    p.src.connect(p.prox).connect(p.muffle).connect(p.pan).connect(g.sfx);
    p.src.connect(p.radio).connect(g.radio);
  }

  async function call(p: Peer): Promise<void> {
    const offer = await p.pc.createOffer();
    await p.pc.setLocalDescription(offer);
    if (peers.get(p.id) === p) send(p.id, { kind: 'sdp', sdp: p.pc.localDescription!.toJSON(), n: p.n });
  }

  /** Ends the link to a teammate, so the next one starts clean. */
  function drop(id: string): void {
    const p = peers.get(id);
    if (!p) return;
    close(p);
    peers.delete(id);
  }

  const ring = (id: string) => void call(peer(id)).catch(() => {});

  async function onSignal(from: string, s: Signal): Promise<void> {
    if (!active) return;
    if (!ready) {
      early.push({ from, data: s });
      return;
    }
    if (s.kind === 'hello') {
      if (!callsFirst(coop.id, from)) return;
      drop(from);
      return ring(from);
    }
    if (s.kind === 'radio') {
      const p = peer(from);
      if (s.on !== p.radioOn && !isMuted(p.id)) sfx.squelch(s.on);
      p.radioOn = s.on;
      return;
    }
    if (s.kind === 'sdp' && s.sdp.type === 'offer') {
      // A new ring (they came back, or rang again): the link from the old one is dead.
      drop(from);
      const p = peer(from, s.n);
      await p.pc.setRemoteDescription(s.sdp);
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      if (peers.get(from) === p) send(from, { kind: 'sdp', sdp: p.pc.localDescription!.toJSON(), n: s.n });
      return;
    }
    const p = peers.get(from);
    if (!p || p.n !== s.n) return;
    if (s.kind === 'sdp') await p.pc.setRemoteDescription(s.sdp);
    else await p.pc.addIceCandidate(s.c).catch(() => {});
  }

  /** Links to every teammate in the room, and drops links to anyone who left. */
  function sync(): void {
    if (!active || !ready) return;
    const others = coop.players.filter((x) => x.id !== coop.id).map((x) => x.id);
    for (const id of [...peers.keys()]) if (!others.includes(id)) drop(id);
    for (const id of others)
      if (!peers.has(id)) {
        if (callsFirst(coop.id, id)) ring(id);
        else peer(id);
      }
  }

  function close(p: Peer): void {
    p.pc.close();
    p.src?.disconnect();
    p.prox?.disconnect();
    p.muffle?.disconnect();
    p.pan?.disconnect();
    p.radio?.disconnect();
    if (p.el) p.el.srcObject = null;
  }

  function setTalking(on: boolean): void {
    if (on === talking || !active) return;
    talking = on;
    sfx.squelch(on);
    for (const id of peers.keys()) send(id, { kind: 'radio', on });
  }

  const typing = () => {
    const el = document.activeElement;
    return el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement;
  };
  window.addEventListener('keydown', (e) => {
    if (!active || typing() || e.repeat) return;
    if (e.code === RADIO_KEY) setTalking(true);
    if (e.code === MUTE_KEY) {
      selfMuted = !selfMuted;
      mic?.getTracks().forEach((t) => (t.enabled = !selfMuted));
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === RADIO_KEY) setTalking(false);
  });
  window.addEventListener('blur', () => setTalking(false));

  return {
    onSignal: (from: string, data: unknown) => void onSignal(from, data as Signal).catch(() => {}),
    /** Starts voice for a co-op call: asks for the microphone once, then links to everyone. */
    async start(): Promise<void> {
      if (active) return sync();
      active = true;
      if (!mic && micState !== 'denied') {
        if (!navigator.mediaDevices?.getUserMedia) micState = 'unsupported';
        else {
          micState = 'asking';
          try {
            mic = await navigator.mediaDevices.getUserMedia({
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            });
            micState = 'on';
            mic.getTracks().forEach((t) => (t.enabled = !selfMuted));
            // The bug clip hears you whenever your teammates can (not while you are muted).
            const m = mic;
            addMicToClip(m, () => m.getAudioTracks().some((t) => t.enabled));
          } catch {
            micState = 'denied';
          }
        }
      }
      if (!active) return;
      ready = true;
      sync();
      const waiting = early.splice(0);
      // Whoever rang before this voice was on is not going to ring again by themselves: say hello.
      const rang = new Set(waiting.filter((s) => s.data.kind === 'sdp').map((s) => s.from));
      for (const x of coop.players)
        if (x.id !== coop.id && !rang.has(x.id) && !callsFirst(coop.id, x.id)) send(x.id, { kind: 'hello' });
      for (const s of waiting) await onSignal(s.from, s.data).catch(() => {});
    },
    /** The room changed: link to newcomers, drop leavers. */
    sync,
    /** Per frame: each teammate's volume from where their officer is and whether they are on the radio. */
    update(): void {
      const w = world();
      const g = audioGraph();
      if (!w || !g || !active) return;
      const me = w.officer;
      for (const p of peers.values()) {
        const oi = coop.players.find((x) => x.id === p.id)?.oi ?? -1;
        const o = oi >= 0 ? w.officers[oi] : undefined;
        const dist = o ? Math.hypot(o.pos.x - me.pos.x, o.pos.z - me.pos.z) : Infinity;
        // Only worth a ray when they are close enough to hear at all.
        const walled = !!o && dist < FAR && walledOff(w, me, o);
        p.mix = teammateMix({
          dist,
          radio: p.radioOn,
          muted: isMuted(p.id),
          alive: o?.alive ?? true,
          walled,
          volume: volumes.get(nameOf(p.id)) ?? 1,
        });
        const t = g.ctx.currentTime;
        p.prox?.gain.setTargetAtTime(p.mix.prox, t, 0.05);
        // A gentle slide, so stepping through a doorway opens the voice up instead of clicking.
        p.muffle?.frequency.setTargetAtTime(p.mix.cutoff, t, 0.12);
        p.radio?.gain.setTargetAtTime(p.mix.radio, t, 0.02);
        if (o && p.pan) {
          p.pan.positionX.value = o.pos.x;
          p.pan.positionY.value = o.crouch ? 1.0 : 1.6;
          p.pan.positionZ.value = o.pos.z;
        }
      }
    },
    stop(): void {
      active = false;
      ready = false;
      setTalking(false);
      for (const p of peers.values()) close(p);
      peers.clear();
      early.length = 0;
    },
    /** Mutes or unmutes one teammate for you (by name, so it holds before the call and after a rejoin). */
    mute(id: string, on: boolean): void {
      if (on) mutedNames.add(nameOf(id));
      else mutedNames.delete(nameOf(id));
    },
    /** Your volume for one teammate, 0 to 2 (kept by name for the rest of the session). */
    setVolume(id: string, v: number): void {
      volumes.set(nameOf(id), clampVolume(v));
    },
    volume(id: string): number {
      return volumes.get(nameOf(id)) ?? 1;
    },
    /** What is wrong with voice right now, in words ('' when nothing is). */
    trouble(): string {
      if (!active) return '';
      return voiceTrouble(
        micState,
        [...peers.values()].map((p) => ({ name: nameOf(p.id), state: p.pc.connectionState })),
      );
    },
    muted(id: string): boolean {
      return isMuted(id);
    },
    get micState() {
      return micState;
    },
    get selfMuted() {
      return selfMuted;
    },
    get talking() {
      return talking;
    },
    info() {
      return {
        mic: micState,
        selfMuted,
        talking,
        peers: [...peers.values()].map((p) => ({
          id: p.id,
          state: p.pc.connectionState,
          audio: !!p.src,
          radioOn: p.radioOn,
          muted: isMuted(p.id),
          volume: volumes.get(nameOf(p.id)) ?? 1,
          mix: { ...p.mix },
        })),
      };
    },
  };
}
export type Voice = ReturnType<typeof createVoice>;
