import { expect, test } from 'vitest';
import { CAR_TYPES, carGeometry } from '../src/render/carShapes';

test('civilian details stay batched and share the cached body, including with a moving door', () => {
  for (const type of CAR_TYPES) {
    const { body, door } = carGeometry(type, false);
    expect(carGeometry(type, false).body).toBe(body);
    expect(body.details).toBeDefined();
    expect(body['R:lining']).toBeDefined();
    expect(door.lining).toBeDefined();
    expect(Object.keys(body).length).toBeLessThanOrEqual(32);
    const triangles = Object.values(body).reduce((n, g) => n + g.getAttribute('position').count / 3, 0);
    expect(triangles).toBeLessThan(2800);
    const uv = body.details!.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
      expect(Math.max(uv.getX(i), uv.getY(i))).toBeLessThanOrEqual(1);
      expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
    }
  }
});
test('cruiser keeps its separate shell, wheels and door', () => {
  const { body, door } = carGeometry('sedan', true);
  expect(body['F:rim']).toBeDefined();
  expect(body['B:rim']).toBeDefined();
  expect(body.details).toBeUndefined();
  expect(body.fabric).toBeUndefined();
  expect(door.lining).toBeUndefined();
});
