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
import { drawn, post } from './renderer';
import { film, picked, tellFilms } from './ui/dom';
import { door as pane, paintPage } from './ui/window';
import { stateHash } from '@ci/sim';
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
const door = {
  ...pane,
  /** Once, when Unity is ready: builds the game and shows the title screen. */
  begin(): void {
    app = createApp(screen as unknown as HTMLCanvasElement);
    bindQuit(document.getElementById('quitBtn'));
  },
  picked,
  /** From whoever plays the films: `playing`, `ended` or `error`. */
  film,
  ahead: (): string => JSON.stringify(ahead()),
  /** Is the 3D to be seen? Not behind a film that fills the screen. */
  scene: (): boolean => seen,
  /** One picture. `now` is Unity's clock in seconds. */
  frame(now: number, dt: number): void {
    ring(now);
    hearken();
    deliver();
    const was = drawn;
    app.frame(Math.min(0.05, dt), now * 1000);
    seen = drawn !== was;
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
  /** What the game's own checks use (debugApi.ts). */
  hash: (): string => ((w) => (w ? stateHash(w) : ''))(app.host.world()),
};
g.game = door;
g.stage = {
  ...(g.stage as object),
  begin: useWorkers,
  lips: lipsDone,
  draw(now: number, dt: number): number {
    door.frame(now, dt);
    return stage.handOver(app.views, app.views.camera.fov);
  },
};
export type GameDoor = typeof door;
