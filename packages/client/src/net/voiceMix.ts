import { lineOfSight, type World } from '@ci/sim';

/**
 * How loud a teammate is, without the WebRTC and Web Audio plumbing (so it can be unit tested).
 */

/** Full volume within this many metres of a teammate. */
export const NEAR = 2.5;
/** Silent past this many metres (unless they key the radio). */
export const FAR = 22;

/** Proximity voice: full up close, fading with distance, gone across the scene. */
export function proximityGain(dist: number): number {
  if (dist <= NEAR) return 1;
  if (dist >= FAR) return 0;
  const k = (dist - NEAR) / (FAR - NEAR);
  return (1 - k) * (1 - k);
}

/** Which side of a pair of players sends the WebRTC offer (the other answers), so they never both do. */
export function callsFirst(myId: string, theirId: string): boolean {
  const n = (id: string) => Number(id.replace(/\D/g, '')) || 0;
  return n(myId) < n(theirId) || (n(myId) === n(theirId) && myId < theirId);
}

/** Through a wall or a closed door a voice drops to this share of its volume... */
export const MUFFLED_GAIN = 0.45;
/** ...and loses everything above this pitch (Hz): you hear that someone talks, not every word. */
export const MUFFLED_CUTOFF = 650;
/** The low-pass filter's setting in the open: wide enough to change nothing. */
export const OPEN_CUTOFF = 20_000;

/** `cutoff` is the low-pass filter on the in-the-air voice (the radio is never muffled). */
export type Mix = { prox: number; radio: number; cutoff: number };

/**
 * One teammate's mix: their voice in the air by distance, quieter and muffled with a wall in the
 * way, and on the radio while they hold the key. A muted player, or one who is down, is silent on both.
 */
export function teammateMix(o: {
  dist: number;
  radio: boolean;
  muted: boolean;
  alive: boolean;
  walled?: boolean;
  /** Your own volume for this teammate (see `clampVolume`); 1 when left out. */
  volume?: number;
}): Mix {
  const cutoff = o.walled ? MUFFLED_CUTOFF : OPEN_CUTOFF;
  if (o.muted || !o.alive) return { prox: 0, radio: 0, cutoff };
  const v = clampVolume(o.volume ?? 1);
  return {
    prox: proximityGain(o.dist) * (o.walled ? MUFFLED_GAIN : 1) * v,
    radio: o.radio ? v : 0,
    cutoff,
  };
}

type Head = { pos: { x: number; z: number }; crouch?: boolean };
/** True when a wall, a closed door or a car stands between two officers' heads. */
export function walledOff(world: World, a: Head, b: Head): boolean {
  const at = (h: Head) => ({ x: h.pos.x, y: h.crouch ? 1.0 : 1.6, z: h.pos.z });
  return !lineOfSight(world, at(a), at(b));
}

/** A free public STUN server: enough for most home networks. */
export const STUN = 'stun:stun.l.google.com:19302';

/**
 * The address book WebRTC uses to find a path between two players. STUN only, unless a relay
 * (TURN) address is set at build time: strict networks (some offices, some mobile carriers) need
 * one, and it costs money to run, so it stays off until Eric picks a service (plan O7).
 */
export function iceConfig(relay: { url?: string; user?: string; pass?: string }): RTCConfiguration {
  const servers: RTCIceServer[] = [{ urls: STUN }];
  const url = relay.url?.trim();
  if (url)
    servers.push({
      urls: url
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean),
      ...(relay.user ? { username: relay.user } : {}),
      ...(relay.pass ? { credential: relay.pass } : {}),
    });
  return { iceServers: servers };
}

/** A teammate's volume as you set it: 0 (silent) to 2 (twice as loud). */
export const clampVolume = (v: number): number => (Number.isFinite(v) ? Math.min(2, Math.max(0, v)) : 1);

/** How loud the mic is from an analyser's time-domain bytes (128 = silence): 0 to 1. */
export function micLevel(bytes: ArrayLike<number>): number {
  if (!bytes.length) return 0;
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    const v = (bytes[i]! - 128) / 128;
    sum += v * v;
  }
  // Speech sits around 0.05 to 0.2 RMS: stretch it so talking fills most of the bar.
  return Math.min(1, Math.sqrt(sum / bytes.length) * 4);
}

/** Above this level the mic test says it hears you. */
export const HEARD_LEVEL = 0.12;

export type MicState = 'off' | 'asking' | 'on' | 'denied' | 'unsupported';

/**
 * What is wrong with voice, in words, or '' when nothing is. Shown instead of silence (plan O7).
 * `peers`: each teammate's name and WebRTC connection state.
 */
export function voiceTrouble(mic: MicState, peers: readonly { name: string; state: string }[]): string {
  if (mic === 'denied') return 'Mic blocked: allow it in the address bar, then rejoin';
  if (mic === 'unsupported')
    return 'This browser can’t use a microphone: you can hear your team, they can’t hear you';
  const failed = peers.filter((p) => p.state === 'failed').map((p) => p.name);
  if (failed.length)
    return `No voice link to ${failed.join(', ')}: a network is blocking it. Try another network or a voice app`;
  return '';
}
