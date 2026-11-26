import * as THREE from 'three';
import {
  computeReview,
  createWorld,
  toRecording,
  type DriverMode,
  type Review,
  type TwistMode,
  type World,
} from '@ci/sim';
import { EQUIPMENT, INCIDENT, LEVEL, RAGDOLL_STYLES } from './content';
import { createRenderer, shadowMapSize } from './render/renderer';
import { createWorldViews } from './views';
import { bindMenu } from './ui/menu';
import { hideReview, showReview } from './ui/review';
import { loadSettings, saveSettings, type Settings } from './settings';
import { installDebugApi, type DebugHost } from './debugApi';
import { assetStatus } from './render/assets';
import { createPlay } from './play';
import { audioLog, initAudio } from './audio/sfx';
import { stopSpeech } from './audio/speech';
import { createVideoPlayer } from './video/player';

export type Mode = 'menu' | 'play' | 'review' | 'video';

export function createApp(screen: HTMLCanvasElement) {
  const settings: Settings = loadSettings();
  const renderer = createRenderer(screen, settings.quality);
  const views = createWorldViews(renderer.gl.capabilities.getMaxAnisotropy());
  const play = createPlay({ views, renderer, settings, screen });
  const applyQuality = () => {
    renderer.setQuality(settings.quality);
    views.level.setShadowMapSize(shadowMapSize(settings.quality));
    views.useCharacterModels(settings.bodies === 'models');
  };
  applyQuality();
  let mode: Mode = 'menu';
  const video = createVideoPlayer({
    views,
    renderer,
    chest: play.chest,
    gore: play.gore,
    screen,
    introText: INCIDENT.intro,
    faceBlur: () => settings.faceBlur,
    onExit: () => {
      mode = 'review';
      if (lastReview) showReview(lastReview, reviewHandlers);
    },
  });
  let lastWorld: World | null = null;
  let lastReview: Review | null = null;

  const menu = bindMenu(
    settings,
    () => {
      saveSettings(settings);
      applyQuality();
    },
    () => start({}),
  );

  function start(o: { seed?: number; driverMode?: DriverMode; twists?: TwistMode }): void {
    initAudio();
    hideReview();
    const driverMode = o.driverMode ?? settings.driver;
    const world = createWorld(LEVEL, INCIDENT, {
      seed: o.seed ?? Math.floor(Math.random() * 2 ** 31),
      driverMode,
      twists: o.twists ?? (driverMode === 'asHappened' ? 'asHappened' : 'random'),
      ragdoll: RAGDOLL_STYLES[settings.ragdoll],
      equipment: EQUIPMENT,
    });
    renderer.resetExposure();
    play.start(world);
    mode = 'play';
    menu.hide();
  }

  function toMenu(): void {
    hideReview();
    stopSpeech();
    mode = 'menu';
    menu.show();
  }

  function finish(world: World): void {
    play.stop();
    stopSpeech();
    lastWorld = world;
    lastReview = computeReview(toRecording(world));
    mode = 'review';
    showReview(lastReview, reviewHandlers);
  }

  function watch(): void {
    if (!lastWorld || !lastReview) return;
    initAudio();
    hideReview();
    mode = 'video';
    video.start(toRecording(lastWorld), lastReview);
  }
  const reviewHandlers = { watch, again: () => start({}), menu: toMenu };

  function frame(dt: number, now: number): void {
    if (mode === 'play') {
      if (play.frame(dt) && play.world) finish(play.world);
      return;
    }
    if (mode === 'video') {
      video.tick(dt);
      video.render(dt);
      return;
    }
    const cam = views.camera;
    const t = now / 1000;
    views.level.strobe(t);
    cam.position.set(-1.2 + Math.sin(t * 0.07) * 1.5, 1.45, -7 + Math.sin(t * 0.05) * 1.2);
    cam.lookAt(-4.4, 1.0, 5);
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
    world: () => play.world,
    start,
    advance: (s) => play.advance(s),
    get testInput() {
      return play.testInput;
    },
    set testInput(p) {
      play.testInput = p;
    },
    stats: () => ({ decals: play.gore.count(), events: play.world?.events.length ?? 0 }),
    extra: {
      paused: () => play.input.paused,
      wheel: () => ({ open: play.wheel.open, page: play.wheel.page, hover: play.wheel.hover }),
      assets: () => ({ ...assetStatus }),
      audio: () => [...audioLog],
      video: () => video.info(),
      /** Live sim ragdoll pelvis (null when the driver isn't ragdolled). */
      driverPelvis: () => {
        const r = play.world?.driver.ragdoll;
        return r ? { x: r.pos[6]!, y: r.pos[7]!, z: r.pos[8]! } : null;
      },
      /** Where the rendered driver's hips are in the world. */
      viewDriverHips: () => {
        const p = views.driver.pivots.hips!.getWorldPosition(new THREE.Vector3());
        return { x: p.x, y: p.y, z: p.z };
      },
      videoAdvance: (seconds: number) => {
        for (let s = 0; s < seconds - 1e-9; s += 1 / 30) video.tick(1 / 30);
        video.render(0);
      },
    },
  };
  installDebugApi(host);
  return {
    frame,
    host,
    get lastWorld() {
      return lastWorld;
    },
    get lastReview() {
      return lastReview;
    },
    renderer,
    views,
    settings,
    toMenu,
    start,
  };
}
