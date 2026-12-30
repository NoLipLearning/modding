import * as T from 'three';
import { expect, it } from 'vitest';
import { POSES, type Frame } from '@ci/sim';
import { loadLevel, levelGeometry, heightAt } from '@ci/shared';
import bank from '../../../content/levels/bank.json';
import apartment from '../../../content/levels/apartment.json';
import hillside from '../../../content/levels/hillside.json';
import { createHumanView } from '../src/render/humanView';
import { createVisualAudit } from '../src/render/visualAudit';
import { LOOKS } from '../src/render/raccoonMesh';
import { createRaccoonFlock, Mover } from '../src/render/raccoonRig';

function fixture(source: unknown = bank) {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const driver = createHumanView({ skin: 1, top: 2, bottom: 3, hair: 4 }, scene);
  driver.applyPose(POSES.idle);
  const gun = new T.Mesh(new T.BoxGeometry(0.3, 0.04, 0.1));
  gun.position.set(-8, 0.02, -9);
  scene.add(gun);
  const knife = new T.Group();
  knife.visible = false;
  const views = {
    scene,
    camera,
    driver,
    extras: [],
    teammates: [],
    civilians: [],
    level: { groundGun: gun, groundKnife: knife, groundBig: {} },
  };
  const frame = { groundGun: { visible: true }, driver: {} } as Frame;
  const w = { level: loadLevel(source), frames: [frame], tick: 0 };
  camera.position.set(-7, 1.5, -9);
  driver.root.position.set(-8, 0, -8);
  const scan = createVisualAudit();
  function read(dt = 2) {
    w.tick += dt;
    scene.updateMatrixWorld(true);
    return scan(views, w);
  }
  function sample() {
    read();
    read();
    return read()!;
  }
  return { w, gun, scene, driver, camera, frame, read, sample };
}
it('measures posed shoes, filters one-frame motion and resets on seeks', () => {
  const { driver, read, sample, w, frame } = fixture();
  expect(sample().issues).toEqual([]);
  driver.root.position.y = 0.33;
  expect(read()!.issues).toHaveLength(0);
  expect(read(0)).toBeNull();
  driver.root.position.y = 0;
  expect(read()!.issues).toEqual([]);
  driver.root.position.y = 0.33;
  expect(sample().issues).toContainEqual(expect.objectContaining({ kind: 'floating', subject: 'driver' }));
  w.tick = 0;
  expect(read()!.issues).toEqual([]);
  frame.driver.inCar = true;
  expect(sample().issues).toEqual([]);
  delete frame.driver.inCar;
  driver.root.position.y = -0.2;
  const result = sample();
  expect(result.issues).toContainEqual(expect.objectContaining({ kind: 'sunk', subject: 'driver' }));
});
it('recognizes wall penetration and the clear space in an apartment', () => {
  const { camera, driver, w, sample } = fixture(apartment);
  const wall = levelGeometry(w.level).colliders.find((b) => b.tag === 'wall')!;
  camera.position.copy(wall.center);
  driver.root.position.copy(wall.center);
  driver.root.position.y = 0;
  const result = sample();
  expect(result.issues.some((x) => x.subject === 'camera' && x.kind === 'wall')).toBe(true);
  expect(result.issues.some((x) => x.subject === 'driver.neck' && x.kind === 'wall')).toBe(true);
  camera.position.set(-10, 1, -10);
  driver.root.position.set(-8, 0, -8);
  expect(sample().issues).toEqual([]);
});
it('compares dropped objects against hillside height, ignores hidden props', () => {
  const { driver, w, gun, sample } = fixture(hillside);
  driver.root.visible = false;
  let best = 0;
  for (let x = -60; x < 60; x += 3)
    for (let z = -60; z < 60; z += 3) {
      const h = heightAt(w.level, x, z);
      if (Math.abs(h) > Math.abs(best)) {
        gun.position.set(x, h + 0.02, z);
        best = h;
      }
    }
  expect(Math.abs(best)).toBeGreaterThan(0.2);
  expect(sample().issues.filter((i) => i.subject === 'pistol')).toEqual([]);
  gun.position.y += 0.25;
  const result = sample();
  expect(result.issues.some((i) => i.subject === 'pistol' && i.kind === 'floating')).toBe(true);
  gun.visible = false;
  expect(sample().issues.some((i) => i.subject === 'pistol')).toBe(false);
});
it('reads posed raccoon rows and skips inactive instances', () => {
  const { scene, sample } = fixture();
  const flock = createRaccoonFlock(scene, LOOKS.plain, 3, [3.2]);
  const who = new Mover(flock.joints, 1);
  who.step(0.03, 'sniff', 0);
  const root = new T.Matrix4().makeTranslation(-5, 0, -5);
  flock.draw([{ root, who, row: 2 }]);
  expect(sample().issues).toEqual([]);
  root.makeTranslation(-5, -0.24, -5);
  flock.draw([{ root, who, row: 2 }]);
  const result = sample();
  expect(result.issues.some((i) => i.subject.startsWith('raccoon-') && i.kind === 'sunk')).toBe(true);
  flock.draw([]);
  expect(sample().issues).toEqual([]);
  flock.dispose();
});

it('ignores a falling weapon, then detects one stuck in the air', () => {
  const { read, gun, sample } = fixture();
  for (let i = 0; i < 9; i++) {
    gun.position.y = 1.25 - i * 0.1;
    expect(read()!.issues).toEqual([]);
  }
  expect(sample().issues[0]?.kind).toBe('floating');
});
it('clears history across tick gaps, and reports non-finite camera transforms', () => {
  const { camera, w, read, driver } = fixture();
  driver.root.position.y = 0.3;
  read();
  read();
  w.tick += 10;
  expect(read()!.issues).toEqual([]);
  camera.position.y = NaN;
  expect(read()!.issues.some((i) => i.subject === 'camera' && i.kind === 'invalid')).toBe(true);
});
it('suppresses a prop supported by furniture and clears reports on unloading', () => {
  const { w, gun, read, sample } = fixture();
  const box = levelGeometry(w.level).colliders.find((b) => b.tag?.startsWith('furniture:'))!;
  expect(box).toBeDefined();
  gun.position.copy(box.center);
  gun.position.y += box.half.y + 0.02;
  expect(sample().issues.filter((i) => i.subject === 'pistol')).toHaveLength(0);
  gun.position.y += 0.33;
  expect(sample().issues.some((i) => i.subject === 'pistol')).toBe(true);
  gun.removeFromParent();
  gun.visible = false;
  expect(read()!.issues).toEqual([]);
});

it('excludes an intentionally raised K9 and checks a grounded dog', () => {
  const { scene, frame, sample } = fixture();
  const dog = new T.Mesh(new T.BoxGeometry(0.32, 0.45, 0.7));
  dog.name = 'k9';
  scene.add(dog);
  dog.position.set(-8, 0.55, -8);
  frame.k9 = { dog: { up: 0.325 } } as NonNullable<Frame['k9']>;
  expect(sample().issues).toEqual([]);
  frame.k9.dog.up = 0;
  expect(sample().issues.some((i) => i.subject === 'K9' && i.kind === 'floating')).toBe(true);
  dog.visible = false;
  expect(sample().issues).toEqual([]);
});
