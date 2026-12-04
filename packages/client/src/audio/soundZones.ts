import type { Level } from '@ci/shared';
import { audioGraph, sceneLevels } from './sfx';

type Zone = NonNullable<Level['sounds']>[number];

/** At most this many zones play at once, nearest first. */
const MAX_ZONES = 4;
/** How loud a zone is at its centre, before the sfx volume. */
const ZONE_LEVEL = 0.22;

type Live = { gain: GainNode; stop: () => void; quietFor: number };

/**
 * Ambient sound zones on the patrol map: each is a spot with a radius and a few made-in-code
 * loops (a hum, crickets, water, a far dog...), one set for day and one for night. Only the four
 * nearest the listener play; each fades with distance. Everything is synthesised here, so there
 * are no recordings to license.
 */
export function startSoundZones(
  level: Level,
  isDay: () => boolean,
): { update(dt: number): void; dispose(): void } {
  const zones = level.sounds ?? [];
  const live = new Map<Zone, Live>();
  let noise: AudioBuffer | null = null;

  const noiseBuffer = (ctx: AudioContext) => {
    if (noise) return noise;
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noise.getChannelData(0);
    // Pink-ish noise: white noise run through a gentle low-pass, so filtered loops sound soft.
    let last = 0;
    let seed = 12345;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      const white = (seed / 0x7fffffff) * 2 - 1;
      last = last * 0.92 + white * 0.08;
      d[i] = last * 3;
    }
    return noise;
  };

  /** Starts one loop into `out`; returns how to stop it. */
  const voice = (ctx: AudioContext, kind: string, out: AudioNode): (() => void) => {
    const nodes: AudioScheduledSourceNode[] = [];
    const timers: number[] = [];
    /** An oscillator into `to`: a node (heard) or a parameter (wobbling it, like a slow LFO). */
    const osc = (type: OscillatorType, f: number, g: number, to: AudioNode | AudioParam = out) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const v = ctx.createGain();
      v.gain.value = g;
      o.connect(v);
      if (to instanceof AudioParam) v.connect(to);
      else v.connect(to);
      o.start();
      nodes.push(o);
      return { o, v };
    };
    const hiss = (type: BiquadFilterType, f: number, q: number, g: number) => {
      const s = ctx.createBufferSource();
      s.buffer = noiseBuffer(ctx);
      s.loop = true;
      s.playbackRate.value = 0.9 + Math.random() * 0.2;
      const fl = ctx.createBiquadFilter();
      fl.type = type;
      fl.frequency.value = f;
      fl.Q.value = q;
      const v = ctx.createGain();
      v.gain.value = g;
      s.connect(fl).connect(v).connect(out);
      s.start(0, Math.random() * 2);
      nodes.push(s);
      return { fl, v };
    };
    /** A short tone now: `f` Hz falling to `f2`, `dur` seconds, at `g`. */
    const blip = (type: OscillatorType, f: number, f2: number, dur: number, g: number, at = 0) => {
      const t = ctx.currentTime + at;
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
      const v = ctx.createGain();
      v.gain.setValueAtTime(0.0001, t);
      v.gain.exponentialRampToValueAtTime(g, t + 0.01);
      v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(v).connect(out);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    /** Calls `fn` every `min` to `max` seconds while the loop lives. */
    const every = (min: number, max: number, fn: () => void) => {
      const go = () => {
        fn();
        timers.push(window.setTimeout(go, (min + Math.random() * (max - min)) * 1000));
      };
      timers.push(window.setTimeout(go, Math.random() * max * 1000));
    };
    switch (kind) {
      case 'hum': // mains hum: a transformer, a canopy, a fridge
        osc('sine', 60, 0.25);
        osc('sine', 120, 0.12);
        break;
      case 'buzz': // a neon sign or a yard lamp
        hiss('bandpass', 240, 8, 0.25);
        osc('sawtooth', 120, 0.02);
        break;
      case 'crickets': {
        const { v } = hiss('bandpass', 4600, 14, 0.0);
        every(0.4, 1.2, () => {
          const t = ctx.currentTime;
          v.gain.cancelScheduledValues(t);
          v.gain.setValueAtTime(0.9, t);
          v.gain.setTargetAtTime(0, t + 0.25, 0.05);
        });
        break;
      }
      case 'frog':
        every(3, 9, () => {
          blip('square', 140, 90, 0.12, 0.2);
          blip('square', 130, 85, 0.12, 0.18, 0.18);
        });
        break;
      case 'water': {
        const { fl, v } = hiss('lowpass', 420, 0.7, 0.6);
        osc('sine', 0.18, 160, fl.frequency);
        osc('sine', 0.11, 0.25, v.gain);
        break;
      }
      case 'buoy':
        every(5, 11, () => {
          for (const [f, g] of [
            [620, 0.22],
            [1480, 0.08],
          ] as const)
            blip('sine', f, f * 0.995, 3.5, g);
        });
        break;
      case 'bass': // music through a wall
        every(0.48, 0.52, () => blip('sine', 70, 45, 0.22, 0.5));
        hiss('lowpass', 180, 0.7, 0.15);
        break;
      case 'cheer':
        every(25, 60, () => {
          const { v } = hiss('bandpass', 900, 0.8, 0);
          const t = ctx.currentTime;
          v.gain.setValueAtTime(0, t);
          v.gain.linearRampToValueAtTime(0.5, t + 0.3);
          v.gain.linearRampToValueAtTime(0, t + 2.2);
        });
        break;
      case 'wind': {
        const { fl } = hiss('bandpass', 500, 0.9, 0.5);
        osc('sine', 0.07, 300, fl.frequency);
        break;
      }
      case 'dog':
        every(6, 20, () => {
          const n = 1 + Math.floor(Math.random() * 3);
          for (let i = 0; i < n; i++) blip('sawtooth', 520, 260, 0.14, 0.18, i * 0.3);
        });
        break;
      case 'tv': {
        const { fl } = hiss('bandpass', 1200, 1.5, 0.25);
        every(0.3, 0.9, () =>
          fl.frequency.setTargetAtTime(700 + Math.random() * 1500, ctx.currentTime, 0.05),
        );
        break;
      }
      case 'radio': // dispatch chatter behind glass
        every(4, 10, () => {
          const { v } = hiss('bandpass', 1800, 2, 0);
          const t = ctx.currentTime;
          v.gain.setValueAtTime(0.5, t);
          v.gain.setValueAtTime(0, t + 0.6 + Math.random());
        });
        break;
      case 'phone':
        every(12, 30, () => {
          for (let i = 0; i < 4; i++) blip('square', 880, 880, 0.08, 0.06, i * 0.12);
        });
        break;
      case 'birds':
        every(0.8, 3, () => {
          const f = 2500 + Math.random() * 1800;
          blip('sine', f, f * 1.4, 0.09, 0.08);
          blip('sine', f * 1.2, f * 0.9, 0.08, 0.06, 0.12);
        });
        break;
      case 'gulls':
        every(4, 12, () => {
          blip('triangle', 1300, 700, 0.35, 0.1);
          blip('triangle', 1250, 650, 0.3, 0.08, 0.45);
        });
        break;
      case 'ding': // a rail crossing bell
        every(0.48, 0.52, () => blip('triangle', 1650, 1640, 0.3, 0.12));
        break;
      case 'engine':
        hiss('lowpass', 120, 1, 0.35);
        osc('sawtooth', 38, 0.02);
        break;
      case 'kids':
        every(5, 14, () => {
          const f = 600 + Math.random() * 400;
          blip('triangle', f, f * 1.6, 0.25, 0.05);
        });
        break;
    }
    return () => {
      for (const t of timers) window.clearTimeout(t);
      for (const n of nodes)
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
    };
  };

  const startZone = (z: Zone, day: boolean): Live | null => {
    const g = audioGraph();
    if (!g) return null;
    const gain = g.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(g.sfx);
    const stops = (day ? z.day : z.night).map((k) => voice(g.ctx, k, gain));
    return {
      gain,
      quietFor: 0,
      stop: () => {
        stops.forEach((s) => s());
        gain.disconnect();
      },
    };
  };

  let lastDay: boolean | null = null;
  return {
    update(dt) {
      const g = audioGraph();
      if (!g || !zones.length) return;
      const l = g.ctx.listener;
      const lx = l.positionX ? l.positionX.value : 0;
      const lz = l.positionZ ? l.positionZ.value : 0;
      const day = isDay();
      if (day !== lastDay) {
        // The set changes at dusk and dawn: start again with the right loops.
        for (const v of live.values()) v.stop();
        live.clear();
        lastDay = day;
      }
      // Only out in the world: never under the menu or a quiet screen.
      const inWorld = sceneLevels().scene === 'world';
      const near = (inWorld ? zones : [])
        .map((z) => ({ z, d: Math.hypot(z.at.x - lx, z.at.z - lz) }))
        .filter((x) => x.d < x.z.r)
        .sort((a, b) => a.d - b.d)
        .slice(0, MAX_ZONES);
      const keep = new Set(near.map((x) => x.z));
      for (const { z, d } of near) {
        let v = live.get(z);
        if (!v) {
          const started = startZone(z, day);
          if (!started) continue;
          v = started;
          live.set(z, v);
        }
        const k = 1 - d / z.r;
        v.gain.gain.setTargetAtTime(ZONE_LEVEL * k * k, g.ctx.currentTime, 0.4);
        v.quietFor = 0;
      }
      for (const [z, v] of live) {
        if (keep.has(z)) continue;
        v.gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.4);
        v.quietFor += dt;
        if (v.quietFor > 3) {
          v.stop();
          live.delete(z);
        }
      }
    },
    dispose() {
      for (const v of live.values()) v.stop();
      live.clear();
    },
  };
}
