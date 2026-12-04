import { lineKey, type VoiceId } from '@ci/shared';
import { audioGraph, audioLog, getVolumes, whenAudioReady } from './sfx';

/**
 * Recorded voice lines (see tools/voices.ts). `voice/index.json` lists every clip on disk, your
 * own recordings already taking the place of the AI ones. Clips load in the background after the
 * first click; a line whose clip isn't ready yet is spoken by the browser's voice instead.
 */
type Index = { clips: Record<string, string> };

let index: Record<string, string> | null = null;
const buffers = new Map<string, AudioBuffer>();
const loading = new Set<string>();
const playing = new Set<AudioBufferSourceNode>();
let started = false;

const base = () => new URL('voice/', document.baseURI).href;

/** Starts loading the clip list and then every clip, a few at a time. Safe to call repeatedly. */
export function preloadClips(): void {
  if (started || typeof fetch === 'undefined') return;
  started = true;
  fetch(`${base()}index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : null))
    .then((data) => {
      index = data?.clips ?? {};
      const ids = Object.keys(index);
      let next = 0;
      const worker = async () => {
        while (next < ids.length) await load(ids[next++]!);
      };
      for (let i = 0; i < 4; i++) void worker();
    })
    .catch(() => {
      index = {};
    });
}

async function load(id: string): Promise<void> {
  const g = audioGraph();
  const file = index?.[id];
  if (!g || !file || buffers.has(id) || loading.has(id)) return;
  loading.add(id);
  try {
    const res = await fetch(base() + file.split('/').map(encodeURIComponent).join('/'));
    if (res.ok) buffers.set(id, await g.ctx.decodeAudioData(await res.arrayBuffer()));
  } catch {
    /* a broken clip falls back to the browser voice */
  } finally {
    loading.delete(id);
  }
}

/** How many clips are listed and how many are ready (for tests). */
export function clipStats(): { listed: number; ready: number } {
  return { listed: index ? Object.keys(index).length : 0, ready: buffers.size };
}

/** True when a recorded clip for this line is loaded and would play. */
export function hasClip(text: string, voice: VoiceId): boolean {
  return !!audioGraph() && buffers.has(`${voice}/${lineKey(text)}`);
}

const radioGains = new Map<GainNode, number>();
let radioDuck = 1;

/** Turns the dispatch clips down (1 = normal) while someone at the scene speaks; they keep playing. */
export function duckRadio(factor: number): void {
  radioDuck = factor;
  for (const [g, base] of radioGains) g.gain.value = base * radioDuck;
}

/**
 * Plays the recorded clip of a line if there is one ready: its length in seconds and a way to cut
 * it off, or null when there is no clip so the caller falls back to the browser voice. Dispatch
 * goes through the shoulder-radio sound; everyone else through the bodycam mic.
 */
export function playClip(
  text: string,
  voice: VoiceId,
  volume: number,
  /**
   * For a voice placed in the world: the low-pass cutoff in Hz when heard through a wall (0 = clear).
   * Left out, the officer's own voice stays dry.
   */
  muffle?: number,
): { seconds: number; stop: () => void } | null {
  const g = audioGraph();
  if (!g) return null;
  const id = `${voice}/${lineKey(text)}`;
  const buf = buffers.get(id);
  if (!buf) {
    if (index?.[id]) void load(id);
    return null;
  }
  const src = g.ctx.createBufferSource();
  src.buffer = buf;
  const gain = g.ctx.createGain();
  const base = Math.max(0, Math.min(1.5, volume * getVolumes().voice));
  const radio = voice === 'dispatch';
  gain.gain.value = radio ? base * radioDuck : base;
  // The officer's own voice stays dry (no room reverb); everyone else sits in the room's space.
  const dest = radio ? g.radio : voice === 'officer' && muffle === undefined ? g.dry : g.sfx;
  if (muffle) {
    const lp = g.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = muffle;
    src.connect(lp).connect(gain).connect(dest);
  } else src.connect(gain).connect(dest);
  if (radio) radioGains.set(gain, base);
  src.onended = () => {
    playing.delete(src);
    radioGains.delete(gain);
  };
  playing.add(src);
  src.start();
  audioLog.push(`clip:${id}`);
  if (audioLog.length > 60) audioLog.shift();
  return {
    seconds: buf.duration,
    // A quick fade, so a voice that is cut off stops like a person does, not like a switch.
    stop: () => {
      try {
        gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.025);
        src.stop(g.ctx.currentTime + 0.12);
      } catch {
        /* already stopped */
      }
    },
  };
}

export function stopClips(): void {
  for (const s of playing) {
    try {
      s.stop();
    } catch {
      /* already stopped */
    }
  }
  playing.clear();
}

whenAudioReady(preloadClips);
