import type { SimEvent, Vec3 } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { CRITTER_POSE, CRITTER_STRIDE } from '@ci/sim';
import { synth } from './sfx';

/**
 * What raccoons sound like, made on the spot: chitters (a quick purring rattle), a scream when they
 * jump or get hit, claws and leaves underfoot when there are a lot of them.
 */
const noiseHit: typeof synth.noiseHit = (...a) => synth.noiseHit(...a);
const tone: typeof synth.tone = (...a) => synth.tone(...a);
const log: typeof synth.log = (...a) => synth.log(...a);
const out: typeof synth.out = (...a) => synth.out(...a);
const r = (a: number, b: number) => a + Math.random() * (b - a);

function chitter(at: Vec3, vol = 0.09): void {
  const d = out(at);
  const f = r(620, 980);
  const n = Math.round(r(4, 9));
  for (let i = 0; i < n; i++) {
    tone(d, f * r(0.92, 1.1), 0.035, vol, 'sawtooth', f * 0.7, i * 0.052);
    noiseHit(d, 0.025, 2600, 1500, vol * 0.7, 'bandpass', 2, i * 0.052);
  }
}
function scream(at: Vec3, vol = 0.16, long = 0.3): void {
  const d = out(at);
  const f = r(850, 1250);
  tone(d, f, long, vol, 'sawtooth', f * 0.5);
  tone(d, f * 1.51, long * 0.8, vol * 0.5, 'square', f * 0.8, 0.02);
  noiseHit(d, long * 0.9, 3400, 1200, vol * 0.9, 'bandpass', 1.6);
}
function splat(at: Vec3, big: boolean): void {
  const d = out(at);
  noiseHit(d, big ? 0.22 : 0.1, big ? 900 : 700, 120, big ? 0.5 : 0.32);
  tone(d, big ? 95 : 130, 0.1, 0.35, 'sine', 45);
  if (big)
    for (let i = 0; i < 4; i++) noiseHit(d, 0.05, 1400, 300, 0.14, 'lowpass', 1, 0.14 + i * r(0.05, 0.09));
}

/** The K9: one high cry, and a couple of smaller ones after it if he is still with us. */
function yelp(at: Vec3, dead: boolean): void {
  const d = out(at);
  const f = r(980, 1180);
  for (let i = 0; i < (dead ? 1 : 3); i++) {
    const from = i ? i * 0.24 + 0.1 : 0;
    const vol = i ? 0.09 : 0.2;
    tone(d, f * (1 - i * 0.08), i ? 0.13 : 0.2, vol, 'triangle', f * 0.52, from);
    tone(d, f * 2.02 * (1 - i * 0.08), i ? 0.1 : 0.15, vol * 0.35, 'sawtooth', f * 1.1, from);
    noiseHit(d, 0.05, 2400, 1200, vol * 0.5, 'bandpass', 1.4, from);
  }
}

let screamAt = 0;
let nextChat = 0;

/** The noise of one event. Many can die in one round, so only a few of them get to scream. */
export function raccoonEvent(e: SimEvent): void {
  const now = performance.now() / 1000;
  if (e.type === 'critterHit') {
    log(`raccoon:${e.dead ? 'dead' : 'hurt'}`);
    splat(e.p, !!e.burst);
    if (e.body) return;
    if (now - screamAt > 0.12) {
      screamAt = now;
      scream(e.p, e.dead ? 0.13 : 0.17, e.dead ? 0.18 : 0.34);
    }
  } else if (e.type === 'k9Hit') {
    log(`k9:${e.dead ? 'dead' : e.body ? 'body' : 'hurt'}`);
    if (e.by !== 'taser') splat(e.p, false);
    if (!e.body && now - screamAt > 0.12) {
      screamAt = now;
      yelp(e.p, e.dead);
    }
  } else if (e.type === 'critterBite') {
    log('raccoon:bite');
    const at = { x: e.at.x, y: 0.7, z: e.at.z };
    scream(at, 0.2, 0.26);
    noiseHit(out(at), 0.05, 1900, 500, 0.4, 'bandpass', 1.5);
  } else if (e.type === 'critterWave' && e.n === 1) {
    log('raccoon:flood');
  } else if (e.type === 'critterFood') {
    log('raccoon:food');
    const d = out(e.at);
    for (let i = 0; i < 14; i++)
      noiseHit(d, 0.02, 4200, 2200, r(0.05, 0.12), 'bandpass', 3, i * r(0.015, 0.035));
  }
}

/** The crowd of them: chatter from whoever is nearest, more of it the more there are. */
export function raccoonChatter(c: Frame['critters'], t: number, ear: { x: number; z: number }): void {
  if (!c || !c.up.length) return;
  if (t < nextChat && nextChat - t < 5) return;
  const n = c.up.length / CRITTER_STRIDE;
  const i = Math.floor(Math.random() * n) * CRITTER_STRIDE;
  const at = { x: c.up[i + 1]!, y: 0.3, z: c.up[i + 3]! };
  const wild = c.up[i + 5] === CRITTER_POSE.run || c.up[i + 5] === CRITTER_POSE.wind;
  nextChat = t + r(0.5, 1.4) * (wild ? 0.5 : 1.6) * (n > 20 ? 0.6 : 1);
  if (Math.hypot(at.x - ear.x, at.z - ear.z) > 22) return;
  chitter(at, wild ? 0.11 : 0.06);
  noiseHit(out(at), 0.12, 2200, 700, 0.04, 'bandpass', 0.8);
}
