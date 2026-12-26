import { describe, expect, test } from 'vitest';
import { LEVEL_VERSION, loadLevel, saveLevel, surfaceAt } from '../src/index';

import route9 from '../../../content/levels/route9.json';
import apartment from '../../../content/levels/apartment.json';
import neighborhood from '../../../content/levels/neighborhood.json';
import house from '../../../content/levels/house.json';
import donutShop from '../../../content/levels/donut-shop.json';
import motelRoom from '../../../content/levels/motel-room.json';
import stationLobby from '../../../content/levels/station-lobby.json';
import bank from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelYard from '../../../content/levels/cartel-yard.json';

/** The file's text as written (the JSON import keeps key order and numbers). */
const text = `${JSON.stringify(route9, null, 1)}\n`;

describe('level file format', () => {
  test('saving a loaded level gives the exact same file back', () => {
    expect(saveLevel(loadLevel(JSON.parse(text)))).toBe(text);
  });

  test('every shipped level file is saved in the tidy format', () => {
    for (const raw of [
      apartment,
      neighborhood,
      house,
      donutShop,
      motelRoom,
      stationLobby,
      bank,
      courthouseJson,
      jailJson,
      cartelYard,
    ]) {
      const t = `${JSON.stringify(raw, null, 1)}\n`;
      expect(saveLevel(loadLevel(JSON.parse(t)))).toBe(t);
    }
  });

  test('old files without a version load as the current version', () => {
    const raw = JSON.parse(text) as Record<string, unknown>;
    delete raw.version;
    expect(loadLevel(raw).version).toBe(LEVEL_VERSION);
  });

  test('an editor can add things and the file stays valid and tidy', () => {
    const lv = loadLevel(JSON.parse(text));
    lv.props.push({ kind: 'model', pos: { x: 1.23456789, y: -0.0000001, z: 2 }, params: { model: 'X' } });
    lv.lights!.push({
      id: 'porch',
      kind: 'point',
      color: '#ffcc88',
      intensity: 20,
      range: 8,
      pos: { x: 0, y: 3, z: 0 },
    });
    const again = loadLevel(JSON.parse(saveLevel(lv)));
    expect(again.props.at(-1)!.pos).toEqual({ x: 1.234568, y: 0, z: 2 });
    expect(again.lights!.at(-1)!.id).toBe('porch');
    expect(saveLevel(again)).toBe(saveLevel(lv));
  });

  test('bad data is refused with a reason', () => {
    const raw = JSON.parse(text) as { lights: { color: string }[] };
    raw.lights[0]!.color = 'red';
    expect(() => loadLevel(raw)).toThrow(/color/);
    expect(() => loadLevel({ ...JSON.parse(text), version: 99 })).toThrow();
  });

  test('the shipped level has the lights the scene needs', () => {
    const lv = loadLevel(JSON.parse(text));
    expect(lv.lights!.filter((l) => l.strobe).map((l) => l.strobe)).toEqual(['red', 'blue']);
    expect(lv.lights!.some((l) => l.kind === 'spot' && l.shadow)).toBe(true);
    expect(lv.env).toBeDefined();
  });

  test('footstep surfaces: road, then gravel shoulders, else grass', () => {
    const lv = loadLevel(JSON.parse(text));
    expect(surfaceAt(lv, 0, 10)).toBe('road');
    expect(surfaceAt(lv, 5.5, 10)).toBe('gravel');
    expect(surfaceAt(lv, -5.5, 10)).toBe('gravel');
    expect(surfaceAt(lv, 12, 10)).toBe('grass');
  });
});
