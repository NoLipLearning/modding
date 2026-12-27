/**
 * In a real browser: the game's own incident video, on the same recording as in Unity's engine and picture by picture
 * at the same pace. Everything is the browser game's, only the painter of 3D pictures is missing (video.mjs).
 */
import '../../../packages/client/src/ui/styles.css';
import * as THREE from 'three';
import { computeReview, createWorld, type Recording } from '@ci/sim';
import { initAudio, setScene } from '../../../packages/client/src/audio/sfx';
import { clearLedger, ledger } from '../../../packages/client/src/audio/ledger';
import { incidentById, levelById } from '../../../packages/client/src/content';
import { createPlay } from '../../../packages/client/src/play';
import type { GameRenderer } from '../../../packages/client/src/render/renderer';
import { DEFAULT_SETTINGS } from '../../../packages/client/src/settings';
import { createVideoPlayer } from '../../../packages/client/src/video/player';
import { createWorldViews } from '../../../packages/client/src/views';

/** What somebody does while watching, at which picture. */
type Doing = { at: number; seek?: number; view?: string; key?: string };
/** One picture: the camera, the lens, the words on it, and what started to sound. */
type Seen = {
  t: number;
  phase: string;
  shot: string;
  cam: number[];
  post: string;
  words: string[];
  sounds: string[];
};

declare const window: Window & { film(job: { rec: Recording; doing: Doing[]; dt: number; n: number; blur: boolean; every: number }): Promise<Seen[]> }; // prettier-ignore

window.film = async ({ rec, doing, dt, n, blur, every }) => {
  const canvas = document.getElementById('screen') as HTMLCanvasElement;
  [canvas.width, canvas.height] = [1280, 720];
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const level = levelById(rec.levelId);
  const views = createWorldViews(level, 8);
  let seen: Seen;
  const renderer = {
    gl: { compile() {} },
    ctx,
    exposure: 1.6,
    blind: true,
    setQuality() {},
    resetExposure() {},
    prewarm: async () => {},
    warmShadows() {},
    render(scene: THREE.Scene, _cam: THREE.Camera, post: object) {
      scene.updateMatrixWorld();
      seen.post = JSON.stringify(post);
      ctx.fillStyle = '#5c6858';
      ctx.fillRect(0, 0, 1280, 720);
    },
  } as unknown as GameRenderer;
  const settings = { ...DEFAULT_SETTINGS, faceBlur: blur };
  const play = createPlay({ views, renderer, settings, screen: canvas, hints: { enabled: () => false, uses: () => 9, use() {} } }); // prettier-ignore
  // As in Unity, a call has been on the screen before.
  const incident = incidentById(rec.incidentId);
  play.start(
    createWorld(level, incident, { seed: rec.seed ?? 1, driverMode: 'random', twists: 'random' }),
    null,
  );
  initAudio();
  play.stop();
  // The menu's tune comes in first, as it has by then.
  await new Promise((go) => setTimeout(go, 2500));
  clearLedger();
  setScene('world');
  let left = false;
  const video = createVideoPlayer({ views, renderer, chest: play.chest, gore: play.gore, mist: play.mist, wires: play.tasers.wires, screen: canvas, faceBlur: () => blur, onExit: () => (left = true), onShare() {} }); // prettier-ignore
  const words = ctx.fillText.bind(ctx);
  ctx.fillText = (s: string, x: number, y: number, w?: number) => {
    seen.words.push(s);
    if (w) words(s, x, y, w);
    else words(s, x, y);
  };
  const all: Seen[] = [];
  let dice = 7;
  Math.random = () => (dice = (dice * 48271) % 2147483647) / 2147483647;
  const from = performance.now();
  video.start(rec, computeReview(rec), 0);
  for (let i = 0; i < n && !left; i++) {
    seen = { post: '', words: [], cam: [], sounds: [], t: 0, phase: '', shot: '' };
    for (const d of doing)
      if (d.at === i) {
        if (d.seek !== undefined) video.seek(d.seek);
        if (d.view) video.setView(d.view);
        if (d.key) window.dispatchEvent(new KeyboardEvent('keydown', { code: d.key }));
      }
    video.tick(dt);
    video.render(dt);
    const { t, phase } = video.info();
    const cam = [...views.camera.matrixWorld.elements, views.camera.fov];
    const sounds = ledger().map((e) => `${e.kind} ${e.speaker} ${e.text ?? ''} ${e.key ?? ''}`);
    clearLedger();
    Object.assign(seen, { t, phase, shot: video.shot(), cam, sounds });
    all.push(seen);
    if (every && i % every === 0) await (window as unknown as { shoot(i: number): Promise<void> }).shoot(i);
    // As fast as it would really go: recordings come in and play on the sound card's own clock.
    const wait = from + (i + 1) * dt * 1000 - performance.now();
    if (wait > 0) await new Promise((go) => setTimeout(go, wait));
  }
  return all;
};
