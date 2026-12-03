import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld } from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { crosshairGap } from '../src/hud/crosshair';
import { IMPULSE, WET } from '../src/audio/reverb';
import { AMBIENCE_LEVEL, OUTPUT_TRIM } from '../src/audio/sfx';

const level = loadLevel(levelJson);
const incident = IncidentSchema.parse(incidentJson);
const world = () => createWorld(level, incident, { seed: 3, driverMode: 'comply', twists: 'none' });

describe('crosshair', () => {
  test('tightens when aimed and opens up on the move', () => {
    const w = world();
    const o = w.officer;
    o.weapon = 1;
    o.recoil = 0;
    o.vel = { x: 0, y: 0, z: 0 };
    o.aimBlend = 1;
    const aimed = crosshairGap(w);
    o.aimBlend = 0;
    const hip = crosshairGap(w);
    o.vel = { x: 2.4, y: 0, z: 0 };
    const running = crosshairGap(w);
    expect(aimed).toBeLessThan(hip);
    expect(hip).toBeLessThan(running);
    o.weapon = 0;
    expect(crosshairGap(w)).toBe(0);
  });
});

describe('mix (playtest: too loud, crickets, weird echo)', () => {
  test('outdoors has no slap-back echo taps and only a light wet level', () => {
    expect(IMPULSE.outdoors[2]).toBe(0);
    expect(WET.outdoors).toBeLessThanOrEqual(0.3);
  });
  test('crickets and the overall output sit well down', () => {
    expect(AMBIENCE_LEVEL).toBeLessThanOrEqual(0.2);
    expect(OUTPUT_TRIM).toBeLessThan(0.75);
  });
});
