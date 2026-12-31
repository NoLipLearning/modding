/**
 * Today's game itself: `createPlay` out of the browser game's play.ts, unchanged, in the engine inside Unity.
 * It takes the place of what entry.ts and stage.ts do over again by hand (events, hands, hits, captions, the view).
 * Unity hands over keys, the mouse and the time; play.ts does the rest, and what it wants drawn comes out as before.
 */
import { hands, held, ring, screen } from './web';
import * as hud from './hud';
import * as sound from './sound';
import { count, hordeResult, paint } from './counters';
import { picture } from './entry';
import { lipsDone, useWorkers } from './page';
import * as stage from './stage';
import { springs } from './cars';
import { vehicles } from './vehicles';
import { weigh } from './balance';
import { hold } from './grip';
import { tug } from './tug';
import { startFaces } from './faceMotion';
import type * as THREE from 'three';
import {
  createWorld,
  emptyInput,
  hordeCivilians,
  isAsk,
  stateHash,
  type PlayerInput,
  type Shift,
  type World,
} from '@ci/sim';
import { ALL_REAL, CATALOG, EQUIPMENT, RAGDOLL_STYLES } from '../../client/src/content';
import { createPlay, type Play } from '../../client/src/play';
import type { Coop } from '../../client/src/net/coop';
import { createWorldViews, type WorldViews } from '../../client/src/views';
import { DEFAULT_SETTINGS } from '../../client/src/settings';
import type { GameRenderer } from '../../client/src/render/renderer';
import { drawnFrom } from '../../client/src/render/unseen';

let cat: typeof CATALOG;
export let views: WorldViews | null = null;
let play: Play;
export let post: unknown = null;
let log: PlayerInput[] = [];
let told = 0;
let over = false;
export const settings = { ...DEFAULT_SETTINGS };
/** What fills the picture in place of the call: the incident video (video.ts), for as long as it runs. */
export const instead: { frame: ((dt: number) => void) | null } = { frame: null };
const learned = new Map<string, number>();

vehicles();
springs(() => play?.world ?? null);
hold(() => play?.world ?? null);
weigh(() => play?.world ?? null);
tug(() => play?.world ?? null);
startFaces(() => views?.people() ?? []);

/** The browser's painter of 3D pictures has nothing to do here: Unity draws. It only keeps what play.ts asked for. */
export const renderer = {
  gl: { compile() {} },
  ctx: hud.ctx,
  exposure: 1.6,
  blind: true,
  setQuality() {},
  resetExposure() {},
  prewarm: async () => {},
  warmShadows() {},
  render(scene: THREE.Scene, cam: THREE.Camera, p: unknown) {
    drawnFrom(cam);
    scene.updateMatrixWorld();
    post = p;
    // The browser puts the 3D picture under everything here; for Unity the page starts empty.
    hud.clear();
  },
} as unknown as GameRenderer;

/**
 * Makes everybody who is here or may still turn up (medics, dog, firefighters, ambulance, big heads) while the call
 * opens. A browser does this in a worker and at the first tick, where it builds its shaders; Unity has no such
 * worker, so without this the picture stops at the first tick and again when the medics walk in.
 */
function ahead(w: World, v: WorldViews): void {
  const looks = [v.driver, ...v.extras, ...v.civilians].map((h) => h.look());
  v.readyForAnything();
  while (v.prewarmShapes(looks));
  if (w.incident.trip) while (v.prewarmBig(looks));
}

/** Starts `w`, wherever it came from: a call by itself, a shift, or one played together with others. */
export function open(w: World, coop: Coop | null = null, shift: Shift | null = null): void {
  if (!views) {
    views = createWorldViews(w.level, 8);
    play = createPlay({
      views,
      renderer,
      settings,
      screen: screen as unknown as HTMLCanvasElement,
      hints: {
        enabled: () => settings.hints,
        uses: (h) => learned.get(h) ?? 0,
        use: (h) => void learned.set(h, (learned.get(h) ?? 0) + 1),
      },
    });
    // What went into every tick, to play the same call again somewhere else.
    const build = play.input.build;
    play.input.build = () => {
      const i = { ...build(), ...play.testInput };
      log.push(i);
      return i;
    };
  } else views.setLevel(w.level);
  log = [];
  told = 0;
  over = false;
  instead.frame = null;
  // A browser waits for a click before it makes a sound. Here the first call brings the sound with it.
  sound.begin(settings);
  if (shift) play.startShift(shift, coop);
  else play.start(w, coop);
  ahead(w, views);
  sound.scene('world');
}
/** The game `open` started. */
export const playing = (): Play => play;

/** What app.ts gives every call it starts by itself: its surprises, and falls as loose as the player set them. */
const usual = () => ({
  twists: 'random' as const,
  ragdoll: RAGDOLL_STYLES[settings.ragdoll],
  equipment: EQUIPMENT,
});

const door = {
  /** Reads the calls and the maps. They came along with content.ts, so nothing has to be handed over any more. */
  load(_json = ''): void {
    cat = CATALOG;
  },
  calls: (): string => cat.incidents.map((i) => i.id).join(),
  /** The Real Calls, which live in a folder of their own. `start` takes these too. */
  real: (): string => ALL_REAL.map((i) => i.id).join(),
  /** The player's own choices, as the browser game saves them; only what differs from the usual. */
  settings(json: string): void {
    Object.assign(settings, JSON.parse(json));
    sound.volumes(settings);
  },
  /** What the sound belongs to: `world`, `menu` (its tune) or `quiet` (the report). A call that opens is `world`. */
  scene: sound.scene,
  start(id: string, seed: number): void {
    const incident = [...cat.incidents, ...ALL_REAL].find((i) => i.id === id)!;
    const how = incident.real ? 'asHappened' : 'random';
    open(
      createWorld(cat.levels[incident.level]!, incident, { ...usual(), seed, driverMode: how, twists: how }),
    );
  },
  /** The hidden horde mode: the bar fight's corner of town with rioters for guests, as app.ts sets it up. */
  horde(seed: number): void {
    const bar = cat.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...bar, civilians: hordeCivilians(bar.civilians![0]!) };
    open(
      createWorld(cat.levels[bar.level]!, incident, { ...usual(), seed, driverMode: 'comply', horde: true }),
    );
  },
  ...hands,
  held,
  /** Presses for one tick without a keyboard: films and checks. `line` is a line by its name. */
  press(json: string): void {
    const { line, ...rest } = JSON.parse(json) as Partial<PlayerInput> & { line?: string };
    const inp: PlayerInput = { ...emptyInput(play.world as World), ...rest };
    if (line && isAsk(line as never)) inp.ask = line.slice(4);
    else if (line) inp.command = line;
    play.testInput = inp;
  },
  /** One picture, and the ticks of the rules it takes. `now` is Unity's clock in seconds. True when the call is over. */
  frame(now: number, dt: number): boolean {
    ring(now);
    sound.hear();
    if (instead.frame) instead.frame(dt);
    else {
      over = play.frame(dt);
      const { coop, world } = play;
      count(world ?? null, coop?.me ?? 0);
      paint(hud.ctx);
    }
    hud.hand();
    sound.send();
    return over;
  },
  over: (): boolean => over,
  /** After a horde run, which has no report and no video: the line that tells how it went. */
  hordeResult: (): string => hordeResult(play.world as World, play.coop?.me ?? 0),
  /** What entry.ts's `rules.tick` tells Unity, for as long as Unity still makes sounds and doors from it. */
  view(): string {
    const w = play.world as World;
    const events = w.events.slice(told);
    told = w.events.length;
    return JSON.stringify(picture(w, events));
  },
  hash: (): string => stateHash(play.world as World),
  log: (): string => JSON.stringify(log),
  /** What the bodycam does to this picture: blood on the lens, flash, fade to black. */
  post: (): string => JSON.stringify(post),
  captions: (): string => JSON.stringify(play.liveCaptions()),
};
const g = globalThis as unknown as Record<string, unknown>;
g.play = door;
/** The same door Stage.cs already uses, with play.ts behind it. */
g.stage = {
  ...(g.stage as object),
  begin: useWorkers,
  lips: lipsDone,
  draw(now: number, dt: number): number {
    door.frame(now, dt);
    return stage.handOver(views!, views!.camera.fov);
  },
};
export type PlayDoor = typeof door;
