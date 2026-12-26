import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { buildSky, DAY_SKY, DUSK_SKY, NIGHT_SKY, skyFor } from '../src/render/sky';
import { lampLevel, litLevel, setRenderTime, shownClock } from '../src/render/timeOfDay';
import { NIGHT_LOOKS } from '../src/render/style';

describe('night sky', () => {
  test('the haze matches the horizon, so the town fades into the sky and not into black', () => {
    const { mesh, fog } = buildSky(NIGHT_SKY, { x: -30, y: 40, z: -20 });
    const horizon = new THREE.Color(NIGHT_SKY.horizon);
    expect(
      Math.abs(fog.r - horizon.r) + Math.abs(fog.g - horizon.g) + Math.abs(fog.b - horizon.b),
    ).toBeLessThan(0.1);
    expect(fog.getHSL({ h: 0, s: 0, l: 0 }).l).toBeGreaterThan(
      new THREE.Color(0x05070c).getHSL({ h: 0, s: 0, l: 0 }).l * 4,
    );
    expect(mesh.frustumCulled).toBe(false);
  });

  test('a rain night hides the stars and the moon; the usual night has both', () => {
    expect(skyFor(null)).toEqual(NIGHT_SKY);
    const rain = skyFor(NIGHT_LOOKS.rain);
    expect(rain.stars).toBe(0);
    expect(rain.moonGain).toBeLessThan(0.5);
    expect(skyFor(NIGHT_LOOKS.moon).moonGain).toBeGreaterThan(1);
  });
});

describe('day and dusk', () => {
  const light = (hex: number) => new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l;

  test('the day sky is bright with a sun and no stars; dusk sits between day and night', () => {
    expect(DAY_SKY.stars).toBe(0);
    expect(DAY_SKY.sun).toBe(true);
    expect(DAY_SKY.lit).toBe(0);
    expect(light(DAY_SKY.horizon)).toBeGreaterThan(light(DUSK_SKY.horizon) - 0.05);
    expect(light(DUSK_SKY.zenith)).toBeGreaterThan(light(NIGHT_SKY.zenith));
    // By day the haze is the horizon colour itself (no warm town glow mixed in).
    const { fog } = buildSky(DAY_SKY, { x: -40, y: 70, z: -25 });
    expect(fog.getHex()).toBe(new THREE.Color(DAY_SKY.horizon).getHex());
  });

  test('lamps and signs glow by time of day, and the bodycam clock follows', () => {
    setRenderTime('day');
    expect(litLevel()).toBe(0);
    expect(shownClock('02:14:07')).toBe('14:14:07');
    setRenderTime('dusk');
    expect(litLevel()).toBeGreaterThan(0);
    expect(litLevel()).toBeLessThan(1);
    expect(shownClock('23:05:10')).toBe('19:05:10');
    setRenderTime('night');
    expect(shownClock('23:05:10')).toBe('23:05:10');
    setRenderTime(null);
    expect(litLevel()).toBe(1);
    expect(shownClock(undefined)).toBeUndefined();
  });
});

describe('the patrol car by day', () => {
  test('its white lamps are dimmed in sunlight and at full strength at night', () => {
    setRenderTime('day');
    expect(lampLevel()).toBeLessThan(0.3);
    setRenderTime('night');
    expect(lampLevel()).toBe(1);
    setRenderTime(null);
    expect(lampLevel()).toBe(1);
  });
});

test('the sky closes up all the way round: no straight cut through the clouds or the tree line', () => {
  const { mesh } = buildSky(DAY_SKY, { x: -40, y: 70, z: -25 });
  const frag = (mesh.material as THREE.ShaderMaterial).fragmentShader;
  // The name the shader gives to the direction we look in.
  const name = /float (\w+) = atan\(d\.z, d\.x\)( \/ 6\.283\d* \+ 0\.5)?;/.exec(frag)!;
  const perRound = name[2] ? 1 : 2 * Math.PI;
  const uses = [...frag.matchAll(new RegExp(`\\b${name[1]} \\* ([\\d.]+)`, 'g'))];
  expect(uses.length).toBeGreaterThan(5);
  for (const [text, n] of uses) {
    const times = Number(n) * perRound;
    expect(Math.abs(times - Math.round(times)), text).toBeLessThan(1e-6);
  }
  // The noise has to start again after exactly as many cells as it is stretched over.
  for (const [text, n, laps] of frag.matchAll(/noise1\(\w+ \* ([\d.]+), ([\d.]+)\)/g))
    expect(laps, text).toBe(n);
  for (const [text, n, laps] of frag.matchAll(/vnoise\(vec2\(\w+ \* ([\d.]+)[^;]*?, ([\d.]+)\) \* 0\.\d/g))
    expect(laps, text).toBe(n);
});
