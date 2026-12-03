import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld } from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { ARRIVED_M, waypointFor, waypointScreen } from '../src/hud/waypoint';
import { W, H } from '../src/render/renderer';

const world = () =>
  createWorld(loadLevel(levelJson), IncidentSchema.parse(incidentJson), {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
  });

describe('waypoint (playtest round 2)', () => {
  test('marks the scene until you get there, then goes for good', () => {
    const w = world();
    const o = w.officer;
    const scene = { ...w.driver.pos };
    o.pos = { x: scene.x + 30, y: 0, z: scene.z };
    expect(waypointFor(w)).toMatchObject({ label: 'SCENE', pos: scene });
    o.pos = { x: scene.x + ARRIVED_M - 1, y: 0, z: scene.z };
    expect(waypointFor(w)).toBeNull();
    o.pos = { x: scene.x + 30, y: 0, z: scene.z };
    expect(waypointFor(w)).toBeNull();
  });
  test('sits on the spot when in view and pins to the edge when not', () => {
    expect(waypointScreen({ x: W / 2, y: H / 2 }, false, 1)).toEqual({ x: W / 2, y: H / 2, edge: false });
    expect(waypointScreen(null, true, -1)).toMatchObject({ x: 60, edge: true });
    expect(waypointScreen({ x: W / 2, y: H / 2 }, true, 1)).toMatchObject({ x: W - 60, edge: true });
  });
});
