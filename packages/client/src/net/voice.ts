import type { World } from '@ci/sim';
import { audioGraph, sfx } from '../audio/sfx';
import type { Coop } from './coop';
import { callsFirst, FAR, OPEN_CUTOFF, teammateMix, walledOff } from './voiceMix';

/** Public STUN only: fine on most home networks. A TURN relay comes with hosted playtests. */
const ICE: RTCConfiguration = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
/** Hold to talk on the radio (everyone hears you, wherever they are). */
export const RADIO_KEY = 'KeyN';
/** Mutes or unmutes your microphone. */
export const MUTE_KEY = 'KeyM';

type Signal =
  | { kind: 'sdp'; sdp: RTCSessionDescriptionInit }
  | { kind: 'ice'; c: RTCIceCandidateInit }
  | { kind: 'radio'; on: boolean };

type Peer = {
  id: string;
  pc: RTCPeerConnection;
  el: HTMLAudioElement | null;
  src: MediaStreamAudioSourceNode | null;
  prox: GainNode | null;
  /** Low-pass on the in-the-air voice: open normally, muffled through a wall. */
  muffle: BiquadFilterNode | null;
  pan: PannerNode | null;
  radio: GainNode | null;
  radioOn: boolean;
  /** Muted by you (you don't hear them). */
  muted: boolean;
  /** Last mix applied (tests read it). */
  mix: { prox: number; radio: number; cutoff: number };
};

export type MicState = 'off' | 'asking' | 'on' | 'denied' | 'unsupported';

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

  const send = (to: string, s: Signal) => coop.signal(to, s);

  function peer(id: string): Peer {
    const had = peers.get(id);
    if (had) return had;
    const pc = new RTCPeerConnection(ICE);
    const p: Peer = {
      id,
      pc,
      el: null,
      src: null,
      prox: null,
      muffle: null,
      pan: null,
      radio: null,
      radioOn: false,
      muted: false,
      mix: { prox: 0, radio: 0, cutoff: OPEN_CUTOFF },
    };
    peers.set(id, p);
    if (mic) for (const t of mic.getTracks()) pc.addTrack(t, mic);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    pc.onicecandidate = (e) => {
      if (e.candidate) send(id, { kind: 'ice', c: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => attach(p, e.streams[0] ?? new MediaStream([e.track]));
    return p;
  }

  /** Routes a teammate's audio into the game's sound: in the air, and on the radio bus. */
  function attach(p: Peer, stream: MediaStream): void {
    const g = audioGraph();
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
    send(p.id, { kind: 'sdp', sdp: p.pc.localDescription!.toJSON() });
  }

  async function onSignal(from: string, s: Signal): Promise<void> {
    if (!active) return;
    if (!ready) {
      early.push({ from, data: s });
      return;
    }
    const p = peer(from);
    if (s.kind === 'radio') {
      if (s.on !== p.radioOn && !p.muted) sfx.squelch(s.on);
      p.radioOn = s.on;
    } else if (s.kind === 'sdp') {
      await p.pc.setRemoteDescription(s.sdp);
      if (s.sdp.type === 'offer') {
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        send(from, { kind: 'sdp', sdp: p.pc.localDescription!.toJSON() });
      }
    } else if (s.kind === 'ice') {
      await p.pc.addIceCandidate(s.c).catch(() => {});
    }
  }

  /** Links to every teammate in the room, and drops links to anyone who left. */
  function sync(): void {
    if (!active || !ready) return;
    const others = coop.players.filter((x) => x.id !== coop.id).map((x) => x.id);
    for (const [id, p] of peers)
      if (!others.includes(id)) {
        close(p);
        peers.delete(id);
      }
    for (const id of others)
      if (!peers.has(id)) {
        const p = peer(id);
        if (callsFirst(coop.id, id)) void call(p);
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
    onSignal: (from: string, data: unknown) => void onSignal(from, data as Signal),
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
          } catch {
            micState = 'denied';
          }
        }
      }
      if (!active) return;
      ready = true;
      sync();
      for (const s of early.splice(0)) await onSignal(s.from, s.data);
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
        p.mix = teammateMix({ dist, radio: p.radioOn, muted: p.muted, alive: o?.alive ?? true, walled });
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
    /** Mutes or unmutes one teammate for you. */
    mute(id: string, on: boolean): void {
      const p = peers.get(id);
      if (p) p.muted = on;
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
          muted: p.muted,
          mix: { ...p.mix },
        })),
      };
    },
  };
}
export type Voice = ReturnType<typeof createVoice>;
