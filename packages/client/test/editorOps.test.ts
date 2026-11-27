import { describe, expect, test } from 'vitest';
import { levelGeometry, loadLevel, saveLevel } from '@ci/shared';
import aptJson from '../../../content/levels/apartment.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import {
  addBlock,
  addFurniture,
  editState,
  movePick,
  pickAt,
  pickPos,
  removePick,
  rotatePick,
  undo,
} from '../src/editor/ops';

const apt = loadLevel(aptJson);
const hood = loadLevel(hoodJson);

describe('level editor', () => {
  test('a level saved untouched comes out as the same file', () => {
    expect(saveLevel(editState(hood).level)).toBe(saveLevel(hood));
  });

  test('picks furniture under the cursor, moves it, turns it, and undo puts it back', () => {
    const s = editState(apt);
    const f = apt.interior!.furniture[0]!;
    const p = pickAt(s.level, f.pos.x, f.pos.z);
    expect(p).toEqual({ t: 'furniture', i: 0 });
    movePick(s, p!, 1, -0.5);
    expect(pickPos(s.level, p!)).toMatchObject({ x: f.pos.x + 1, z: f.pos.z - 0.5 });
    // The moved piece blocks where it now stands.
    const g = levelGeometry(s.level).colliders.find((c) => c.tag.startsWith('furniture:'))!;
    expect(g.center.x).toBeCloseTo(f.pos.x + 1);
    rotatePick(s, p!);
    expect(s.level.interior!.furniture[0]!.rotY).toBeCloseTo(
      ((Math.round((f.rotY ?? 0) / (Math.PI / 2)) + 1) % 4) * (Math.PI / 2),
    );
    expect(undo(s)).toBe(true);
    expect(undo(s)).toBe(true);
    expect(s.level).toEqual(apt);
    expect(undo(s)).toBe(false);
  });

  test('named points (level and site) can be dragged but not removed', () => {
    const s = editState(hood);
    const site = hood.sites!.find((x) => x.id === 'gas-station')!;
    const at = site.points!.clerkStart!;
    const p = pickAt(s.level, at.x, at.z)!;
    expect(p).toEqual({ t: 'point', name: 'clerkStart', site: 'gas-station' });
    movePick(s, p, 0.5, 0);
    expect(s.level.sites!.find((x) => x.id === 'gas-station')!.points!.clerkStart!.x).toBeCloseTo(at.x + 0.5);
    expect(removePick(s, p)).toBe(false);
  });

  test('a moved greybox block takes its collider and solid along', () => {
    const s = editState(hood);
    const i = s.level.props.findIndex((p) => p.kind === 'block' && p.pos.x === 17 && p.pos.z === -27);
    const p = { t: 'prop' as const, i };
    movePick(s, p, 2, 1);
    expect(s.level.colliders.some((c) => c.tag === 'pump' && c.center.x === 19 && c.center.z === -26)).toBe(
      true,
    );
    expect(s.level.colliders.some((c) => c.tag === 'pump' && c.center.x === 17 && c.center.z === -27)).toBe(
      false,
    );
  });

  test('placed buildings move by their anchor', () => {
    const s = editState(hood);
    const b = hood.place![0]!;
    const p = pickAt(s.level, b.at.x, b.at.z)!;
    expect(p).toEqual({ t: 'place', i: 0 });
    movePick(s, p, 0, 3);
    expect(s.level.place![0]!.at).toEqual({ x: b.at.x, z: b.at.z + 3 });
  });

  test('added pieces save as a valid level and can be removed', () => {
    const s = editState(apt);
    const n = apt.interior!.furniture.length;
    const f = addFurniture(s, 'sofa', { x: 1, z: 1 });
    addBlock(s, { x: 4, z: 4 });
    expect(s.level.interior!.furniture).toHaveLength(n + 1);
    expect(() => loadLevel(JSON.parse(saveLevel(s.level)))).not.toThrow();
    expect(removePick(s, f)).toBe(true);
    expect(s.level.interior!.furniture).toHaveLength(n);
  });
});
