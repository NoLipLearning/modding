import { createWorld, emptyInput, step, type DriverMode, type PlayerInput, type World } from '@ci/sim';
import { INCIDENT, LEVEL } from './content';
import { createFixedLoop } from './loop';
import { createRenderer, shadowMapSize } from './render/renderer';
import { createWorldViews } from './views';
import { bindMenu } from './ui/menu';
import { loadSettings, saveSettings, type Settings } from './settings';
import { installDebugApi, type DebugHost } from './debugApi';

export type Mode = 'menu' | 'play' | 'review' | 'video';

export function createApp(screen: HTMLCanvasElement) {
  const settings: Settings = loadSettings();
  const renderer = createRenderer(screen, settings.quality);
  const views = createWorldViews(renderer.gl.capabilities.getMaxAnisotropy());
  views.level.setShadowMapSize(shadowMapSize(settings.quality));
  let mode: Mode = 'menu';
  let world: World | null = null;
  let testInput: Partial<PlayerInput> = {};
  const nextInput = (w: World): PlayerInput => ({ ...emptyInput(w), ...testInput });
  const loop = createFixedLoop(() => world && step(world, nextInput(world)));

  const menu = bindMenu(
    settings,
    () => {
      saveSettings(settings);
      renderer.setQuality(settings.quality);
      views.level.setShadowMapSize(shadowMapSize(settings.quality));
    },
    () => start({}),
  );

  function start(o: { seed?: number; driverMode?: DriverMode }): void {
    world = createWorld(LEVEL, INCIDENT, {
      seed: o.seed ?? Math.floor(Math.random() * 2 ** 31),
      driverMode: o.driverMode ?? settings.driver,
    });
    loop.reset();
    renderer.resetExposure();
    mode = 'play';
    menu.hide();
  }

  function frame(dt: number, now: number): void {
    const cam = views.camera;
    if (mode === 'play' && world) {
      loop.advance(dt);
      const o = world.officer;
      const f = world.frames[world.frames.length - 1];
      if (f) views.applyFrame(f);
      views.level.strobe(world.t);
      cam.position.set(o.pos.x, o.crouch ? 0.95 : 1.38, o.pos.z);
      cam.rotation.set(o.pitch, o.yaw, 0);
    } else {
      const t = now / 1000;
      views.level.strobe(t);
      cam.position.set(-1.2 + Math.sin(t * 0.07) * 1.5, 1.45, -7 + Math.sin(t * 0.05) * 1.2);
      cam.lookAt(-4.4, 1.0, 5);
    }
    views.flashes.update(dt);
    renderer.render(
      views.level.scene,
      cam,
      { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: false, fade: 0 },
      dt,
    );
  }

  const host: DebugHost = {
    mode: () => mode,
    world: () => world,
    start,
    advance(seconds) {
      if (!world) return;
      const n = Math.round(seconds * 30);
      for (let i = 0; i < n; i++) step(world, nextInput(world));
    },
    get testInput() {
      return testInput;
    },
    set testInput(p) {
      testInput = p;
    },
    stats: () => ({ decals: 0, events: world?.events.length ?? 0 }),
    extra: {},
  };
  installDebugApi(host);
  return { frame, host };
}
