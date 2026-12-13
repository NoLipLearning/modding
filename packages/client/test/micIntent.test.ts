import { describe, expect, it } from 'vitest';
import { guesses, interpret, SCARY } from '../src/mic/intent';
import { claim, deleteAll, saidCount, stage, voiceFor } from '../src/mic/store';
import { downsample } from '../src/mic/capture';

const all = () => true;

describe('mic intent ladder', () => {
  it('understands exact phrases at once', () => {
    expect(interpret('show me your hands', all, 0)).toEqual({ kind: 'match', action: 'hands', guess: false });
    expect(interpret('license and registration', all, 0)).toMatchObject({ kind: 'match', action: 'license' });
  });
  it('accepts a near miss for a safe order', () => {
    expect(interpret('step out of the car', all, 0)).toMatchObject({ kind: 'match' });
    const v = interpret('turn off engine', (a) => a === 'engine', 0);
    expect(v).toMatchObject({ kind: 'match', action: 'engine' });
  });
  it('says "what" first, then offers a menu, for mumbles', () => {
    expect(interpret('uh the cars purple', all, 0).kind).toBe('what');
    expect(interpret('hands uh please', all, 0).kind).toBe('what');
    expect(interpret('hands uh please', all, 1).kind).toBe('menu');
    expect(interpret('uh the cars purple', all, 1).kind).toBe('what');
  });
  it('never lets a guess alone pick a scary order', () => {
    const only = (a: string) => SCARY.has(a as never);
    for (const g of guesses('put you on the ground', only)) expect(SCARY.has(g.action)).toBe(true);
    const v = interpret('under a rest', only, 0);
    expect(v.kind === 'match' && v.guess).toBe(false);
  });
  it('skips orders the game does not allow right now', () => {
    expect(interpret('show me your hands', (a) => a !== 'hands', 0).kind).not.toBe('match');
  });
});

describe('mic voice store', () => {
  const clip = { samples: new Float32Array(160), rate: 16000, seconds: 0.01 };
  it('hands the staged voice over once and keeps it for the replay', () => {
    deleteAll();
    stage('hands', clip, 'show me your hands', 1000);
    expect(claim('hands', 12.5, 1500)?.heard).toBe('show me your hands');
    expect(claim('hands', 12.5, 1500)).toBeNull();
    expect(voiceFor('hands', 12.5)).not.toBeNull();
    expect(voiceFor('hands', 20)).toBeNull();
    deleteAll();
    expect(saidCount()).toBe(0);
  });
  it('drops a staged voice that never went out', () => {
    stage('stop', clip, 'stop', 1000);
    expect(claim('stop', 3, 6000)).toBeNull();
  });
});

describe('mic capture helpers', () => {
  it('downsamples 48 kHz to 16 kHz', () => {
    const out = downsample([new Float32Array(4800).fill(0.5)], 48000);
    expect(out.length).toBe(1600);
    expect(out[10]).toBeCloseTo(0.5);
  });
});
