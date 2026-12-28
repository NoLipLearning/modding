/* global game */
// Seed 1 opens with "They're a flock!", the president's objection and the homeowner's reply.
(() => {
  let start;
  globalThis.story = (now) => {
    const { host, views } = game.test.app();
    if (start === undefined) {
      start = now;
      host.start({ mission: 'flamingo-violation', seed: 1, driverMode: 'comply', twists: 'none' });
      game.keysAway();
      const { officer, driver } = host.world();
      officer.pos = { x: driver.pos.x + 2 * Math.sin(driver.yaw), y: 0, z: driver.pos.z + 2 * Math.cos(driver.yaw) };
      const cam = views.camera;
      const update = Object.getPrototypeOf(cam).updateMatrixWorld;
      cam.updateMatrixWorld = function (force) {
        const pos = this.position.clone();
        const q = this.quaternion.clone();
        const neck = views.driver.pivots.neck.matrixWorld.elements;
        const yaw = host.world().driver.yaw + 0.12;
        const height = neck[13] + 0.18;
        this.position.set(neck[12] + 0.78 * Math.sin(yaw), height, neck[14] + 0.78 * Math.cos(yaw));
        this.lookAt(neck[12], height, neck[14]);
        update.call(this, force);
        this.position.copy(pos);
        this.quaternion.copy(q);
        for (const child of this.children) child.visible = false;
      };
    }
    if (now - start > 8.5) return 'done';
    const { officer, driver } = host.world();
    game.test.press({ yaw: Math.atan2(officer.pos.x - driver.pos.x, officer.pos.z - driver.pos.z), pitch: 0 });
    return '';
  };
})();
