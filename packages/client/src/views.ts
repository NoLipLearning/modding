import * as THREE from 'three';
import { driverSkeletonFromFrame, type Frame } from '@ci/sim';
import { buildLevelView, type LevelView } from './render/levelView';
import { createHumanView, type HumanView } from './render/humanView';
import { createFlashLights, type FlashLights } from './render/lights';
import { createCharacterRig, loadCharacterAssets } from './render/character';
import type { Level } from '@ci/shared';

export type WorldViews = {
  /** The level on show; replaced by `setLevel`. */
  readonly level: LevelView;
  readonly scene: THREE.Scene;
  /** Shows another level (no-op when it's already the one on show). People, camera and lights stay. */
  setLevel(level: Level): void;
  driver: HumanView;
  officer: HumanView;
  flashes: FlashLights;
  camera: THREE.PerspectiveCamera;
  /** Skinned pack characters (when loaded) or the code-built box people. */
  useCharacterModels(on: boolean): void;
  /** Puts the driver, door and dropped gun where a frame says. */
  applyFrame(f: Frame): void;
};

export function createWorldViews(firstLevel: Level, maxAniso: number): WorldViews {
  const scene = new THREE.Scene();
  let levelData = firstLevel;
  let level = buildLevelView(levelData, maxAniso, scene);
  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.03, 400);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const driver = createHumanView({ skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f }, scene);
  const officer = createHumanView(
    { skin: 0xc59374, top: 0x1b2234, bottom: 0x1b2234, hair: 0x2a2018, vest: true, gloves: true },
    scene,
  );
  officer.root.visible = false;
  officer.gun.visible = true;
  // Skinned characters replace the box bodies once the packs load (they stay boxes without them).
  void loadCharacterAssets().then((assets) => {
    if (!assets) return;
    driver.setCharacter(createCharacterRig(driver, assets, { skin: 'dark' }, maxAniso));
    officer.setCharacter(createCharacterRig(officer, assets, { skin: 'light' }, maxAniso));
  });
  return {
    get level() {
      return level;
    },
    scene,
    setLevel(next) {
      if (next === levelData) return;
      const shadow = level.shadowMapSize;
      level.dispose();
      levelData = next;
      level = buildLevelView(next, maxAniso, scene);
      level.setShadowMapSize(shadow);
    },
    driver,
    officer,
    camera,
    flashes: createFlashLights(scene),
    useCharacterModels(on) {
      driver.useCharacter(on);
      officer.useCharacter(on);
    },
    applyFrame(f) {
      if (f.driver.ragdoll) driver.applySkeleton(driverSkeletonFromFrame(f.driver));
      else {
        driver.root.position.set(f.driver.pos.x, f.driver.pos.y, f.driver.pos.z);
        driver.root.rotation.set(0, f.driver.yaw, 0);
        driver.applyPose(f.driver.pose);
      }
      driver.update(f.t);
      driver.gun.visible = f.driver.gunOut;
      driver.phone.visible = f.driver.phoneOut;
      if (level.sedanDoor) level.sedanDoor.rotation.y = f.driver.doorAngle;
      (f.doors ?? []).forEach((a, i) => {
        const g = level.doors[i];
        if (g) g.rotation.y = (levelData.doors?.[i]?.rotY ?? 0) + a;
      });
      level.groundGun.visible = f.groundGun.visible;
      level.groundGun.position.set(f.groundGun.pos.x, f.groundGun.pos.y, f.groundGun.pos.z);
      level.groundGun.rotation.y = f.groundGun.ry;
    },
  };
}
