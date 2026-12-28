/**
 * The whole browser game, app.ts and its own page and style sheet, in the engine inside Unity: the menus, a call or shift with
 * its review and career, co-op. Unity draws the 3D (Stage.cs), the on-screen display (`hosts.hud`) and the page
 * (`hosts.menu`), and hands over the mouse, the keys and the time. Its door is `globalThis.game`.
 */
// First: it changes how sines come out, also for what the other files work out while they load.
import './sums';
import './ui/around';
import './store';
import { ring, screen } from './web';
import { answers } from './line';
import './ui/body';
import { lipsDone, ORDERS, useWorkers } from './page';
import * as hud from './hud';
import { hearken } from './mic';
import { ahead, deliver } from './side';
import * as stage from './stage';
import { drawn, fresh, post } from './renderer';
import * as sound from './sound';
import { picture } from './entry';
import { film as roll, picked, tellFilms } from './ui/dom';
import { door as pane, paintPage } from './ui/window';
import { emptyInput, isAsk, stateHash, type PlayerInput } from '@ci/sim';
import type { PostParams } from '../../client/src/render/bodycamPass';
import { createApp } from '../../client/src/app';
import { bindQuit } from '../../client/src/desktop';

const g = globalThis as unknown as Record<string, unknown>;
/** Is the co-op server up? A line to it tells the same as its own health page. Everything else is a file. */
const files = g.fetch as (what: unknown) => Promise<unknown>;
g.fetch = (what: unknown) =>
  typeof what === 'string' && what.endsWith('/health')
    ? answers(`${what.replace(/^http/, 'ws').slice(0, -7)}/ws`).then((ok) => ({ ok }))
    : files(what);

let seen = true;
let app: ReturnType<typeof createApp>;
let pressed: PlayerInput | null = null;
let log: PlayerInput[] = [];
let told = 0;
const door = {
  ...pane,
  /** Once, when Unity is ready: builds the game and shows the title screen. */
  begin(): void {
    app = createApp(screen as unknown as HTMLCanvasElement);
    bindQuit(document.getElementById('quitBtn'));
    sound.begin(app.settings);
  },
  picked,
  /** From whoever plays the films: `playing`, `ended` or `error`. */
  roll,
  ahead: (): string => JSON.stringify(ahead()),
  /** Is the 3D to be seen? Not behind a film that fills the screen. */
  scene: (): boolean => seen,
  /** One picture. `now` is Unity's clock in seconds. */
  frame(now: number, dt: number): void {
    ring(now);
    hearken();
    deliver();
    sound.hear();
    const tick = app.host.world()?.tick;
    const was = drawn;
    app.frame(Math.min(0.05, dt), now * 1000);
    seen = drawn !== was;
    sound.send();
    const w = app.host.world();
    // What went into every tick of a film, to play the same call again by the rules alone.
    if (pressed && w) for (let t = tick ?? 0; t < w.tick; t++) log.push(pressed);
    paintPage(now, screen);
    tellFilms();
    // With the page on the screen the display is painted along with it.
    if (!pane.shows()) hud.hand();
  },
  post: (): string => JSON.stringify(post),
  /** Every word on the display in this picture. */
  reads(): string {
    const out: string[] = [];
    const { orders, book } = screen;
    for (let i = 0; i < orders.length; i += 2 + orders[i + 1]!)
      if (orders[i] === ORDERS.indexOf('fillText')) out.push(book.list[orders[i + 2]!]!);
    return out.join('\n');
  },
  /** Films and checks: a call by itself, played with `press` in place of a keyboard. */
  film(mission: string, seed: number, time?: string | null): void {
    log = [];
    told = 0;
    app.host.start({ mission, seed, driverMode: 'random', twists: 'random', time: (time === undefined ? 'night' : (time ?? undefined)) as 'night' });
    pressed = emptyInput(app.host.world()!);
  },
  press(json: string): void {
    const { line, ...rest } = JSON.parse(json) as Partial<PlayerInput> & { line?: string };
    pressed = { ...emptyInput(app.host.world()!), ...rest };
    if (line && isAsk(line as never)) pressed.ask = line.slice(4);
    else if (line) pressed.command = line;
    app.host.testInput = pressed;
  },
  /** What a player who plays by itself looks at (Player.cs). */
  view(): string {
    const w = app.host.world()!;
    const events = w.events.slice(told);
    told = w.events.length;
    return JSON.stringify(picture(w, events));
  },
  tick: (): number => app.host.world()?.tick ?? -1,
  log: (): string => JSON.stringify(log),
  /** What the game's own checks use (debugApi.ts). */
  hash: (): string => ((w) => (w ? stateHash(w) : ''))(app.host.world()),
};
stage.useSensor(() => fresh);
g.game = door;
g.stage = {
  ...(g.stage as object),
  begin: useWorkers,
  lips: lipsDone,
  draw(now: number, dt: number): number {
    door.frame(now, dt);
    return stage.handOver(app.views, app.views.camera.fov, post as PostParams | null);
  },
};
export type GameDoor = typeof door;
