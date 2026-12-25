import type { SimEvent, Vec3 } from '@ci/shared';
import { SWARM_STRIDE, type Frame } from '@ci/sim';
import { sfx, synth } from './sfx';

/**
 * The swarm: the closest few buzz (higher coming at you, lower going away), one going overhead rips past, and one
 * that is about to dive beeps and then howls. Everything stops by itself when no frame asks for it.
 */
export function createSwarmSound(): { event(e: SimEvent): void; update(f: Frame, ear: Vec3): void } {
  let beat = -1;
  /** When each one was last heard going past or diving, by id. */
  const passed = new Map<number, number>();
  const dived = new Set<number>();
  let locks = 0;
  return {
    event(e) {
      if (e.type === 'swarmHit') {
        const d = synth.out(e.p);
        synth.noiseHit(d, 0.05, 4200, 1800, 0.5, 'bandpass', 3);
        synth.tone(d, 1500, 0.09, 0.2, 'triangle', 700);
        if (e.dead) sfx.clatter(e.p);
      } else if (e.type === 'swarmBoom') {
        const d = synth.out(e.at);
        const big = e.what === 'scrap' ? 0.45 : e.kind === 2 ? 1.5 : 1;
        synth.noiseHit(d, 0.09, 3000, 500, 0.7 * big, 'lowpass', 0.8);
        synth.noiseHit(d, 0.75 * big, 900, 60, 1.1 * big, 'lowpass', 0.7, 0.01);
        synth.tone(d, 95, 0.4, 0.7 * big, 'sine', 34);
        if (e.what === 'tank') synth.noiseHit(d, 1.2, 1800, 500, 0.4, 'bandpass', 0.8, 0.12);
        if (e.what === 'generator' || e.what === 'chiller')
          synth.tone(d, 210, 0.7, 0.3, 'triangle', 150, 0.03);
      } else if (e.type === 'swarmWave') {
        locks = 0;
        passed.clear();
        dived.clear();
        // The site's own alarm, which was the cheapest one.
        const d = synth.out(undefined);
        for (let i = 0; i < 3; i++) {
          synth.tone(d, 620, 0.2, 0.09, 'square', 620, i * 0.5);
          synth.tone(d, 465, 0.2, 0.09, 'square', 465, i * 0.5 + 0.23);
        }
      } else if (e.type === 'swarmClear') {
        const d = synth.out(undefined);
        // The trial ends the way software does.
        (e.n === 1 ? [660, 520, 390, 260] : [523, 659, 784]).forEach((n, i) =>
          synth.tone(d, n, 0.13, 0.08, 'triangle', n, i * 0.12),
        );
      } else if (e.type === 'swarmSupply' && !e.oi) {
        synth.noiseHit(synth.out(undefined), 0.06, 2600, 1400, 0.3, 'bandpass', 3);
        synth.noiseHit(synth.out(undefined), 0.06, 1900, 900, 0.3, 'bandpass', 3, 0.12);
      } else if (e.type === 'swarmUnplug')
        // Somebody pulled the plug on a very large computer.
        synth.tone(synth.out(undefined), 700, 1.5, 0.16, 'sawtooth', 38);
      else if (e.type === 'swarmEnd' && !e.held) {
        synth.tone(synth.out(undefined), 220, 2.6, 0.2, 'sawtooth', 28);
        synth.noiseHit(synth.out(undefined), 2.2, 700, 50, 0.4, 'lowpass', 0.7);
      }
    },
    update(f, ear) {
      const k = f.swarm;
      if (!k) return;
      const near: { d: number; close: number; kind: number; at: Vec3 }[] = [];
      for (let i = 0; i < k.list.length; i += SWARM_STRIDE) {
        const [id, kind, x, y, z, vx, vy, vz, st] = k.list.slice(i, i + 9) as [
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
          number,
        ];
        if (kind === 3 || st === 6) continue;
        const [dx, dy, dz] = [ear.x - x, ear.y - y, ear.z - z];
        const d = Math.hypot(dx, dy, dz) || 1;
        const close = (vx * dx + vy * dy + vz * dz) / d;
        const at = { x, y, z };
        near.push({ d, close, kind, at });
        if (kind === 0 && d < 8 && f.t - (passed.get(id) ?? -9) > 1.6 && Math.hypot(vx, vz) > 12) {
          passed.set(id, f.t);
          const o = synth.out(at);
          synth.noiseHit(o, 0.42, 2400, 420, 0.75, 'bandpass', 1.2);
          synth.tone(o, 920, 0.4, 0.14, 'sawtooth', 380);
        }
        if (st === 3 && !dived.has(id) && d < 60) {
          dived.add(id);
          for (let n = 0; n < 4; n++) synth.tone(synth.out(at), 1650, 0.05, 0.22, 'square', 1650, n * 0.12);
          synth.tone(synth.out(at), 420, 0.9, 0.2, 'sawtooth', 1250, 0.6);
        }
      }
      // The free trial finds them one by one, and is very proud of it.
      if (k.phase === 'wave' && k.n === 1) {
        const n = Math.min(6, Math.floor((f.t - k.at - 1) / 0.42));
        if (n > locks) {
          locks = n;
          synth.tone(synth.out(undefined), 1180 + n * 90, 0.06, 0.07, 'square');
        }
      }
      const b = Math.floor(f.t * 4);
      if (b === beat) return;
      beat = b;
      near.sort((p, q) => p.d - q.d);
      near.slice(0, 5).forEach((n, i) => {
        const o = synth.out(n.at);
        const hz = [410, 230, 128][n.kind]! * (1 + Math.max(-0.35, Math.min(0.45, n.close / 55)));
        synth.noiseSwell(o, hz, 'bandpass', 14, 0.75 - i * 0.1);
        synth.noiseSwell(o, hz * 2.03, 'bandpass', 13, 0.42 - i * 0.06);
        if (n.d < 25) synth.noiseSwell(o, hz * 4.1, 'bandpass', 8, 0.18);
      });
      if (k.gens) synth.noiseSwell(synth.out({ x: 23.5, y: 2, z: -3 }), 85, 'lowpass', 2, 0.5);
      if (k.deluge) synth.noiseSwell(synth.out({ x: -20, y: 9, z: -12 }), 1500, 'bandpass', 0.6, 0.35);
      if (k.phase === 'wave' && k.hp <= 25 && b % 4 === 0)
        synth.tone(synth.out(undefined), 880, 0.12, 0.05, 'square');
    },
  };
}
