import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { buildSky, NIGHT_SKY, skyFor } from '../src/render/sky';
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
