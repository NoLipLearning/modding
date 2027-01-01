/**
 * The whole browser game, app.ts and its own page and style sheet, in the engine inside Unity: the menus, a call or shift with
 * its review and career, co-op. Unity draws the 3D (Stage.cs), the on-screen display (`hosts.hud`) and the page
 * (`hosts.menu`), and hands over the mouse, the keys and the time. Its door is `globalThis.game`.
 */
// First: it changes how sines come out, also for what the other files work out while they load.
import './sums';
import './ui/around';
import './store';
import { weigh, weighed } from './balance';
import { held, hold } from './grip';
import { haul, hauling } from './haul';
import { tug, tugged } from './tug';
import { startFaces } from './faceMotion';
import { apart, bodies, strewn } from './limp';
import { springs } from './cars';
import { vehicles } from './vehicles';
import { flecks } from './flecks';
import { hands, held as holds, ring, screen } from './web';
import { answers } from './line';
import './ui/body';
import { lipsDone, ORDERS, useWorkers } from './page';
import * as display from './front/display';
import * as hud from './hud';
import { hearken } from './mic';
import { voices } from './voice';
import { films } from './record';
import * as clip from './clip';
import { startSentry } from './sentry';
import { ahead, deliver } from './side';
import * as stage from './stage';
import { blurred } from './faces';
import { drawn, fresh, post, shown } from './renderer';
import { asString, ledger, summary } from '../../client/src/audio/ledger';
import * as sound from './sound';
import { picture } from './entry';
import { film as roll, picked, tellFilms } from './ui/dom';
import { door as pane, paintPage } from './ui/window';
import { lightFire, emptyInput, isAsk, stateHash, type PlayerInput, kerbsides, addOfficer } from '@ci/sim';
import { officerFalls } from '../../sim/src/officerDown';
import type { PostParams } from '../../client/src/render/bodycamPass';
import { createVisualAudit } from '../../client/src/render/visualAudit';
import { createApp } from '../../client/src/app';
import { bindQuit } from '../../client/src/desktop';
import { createHalf, type MenusHost } from './front/half';

const g = globalThis as unknown as Record<string, unknown>;
/** Is the co-op server up? A line to it tells the same as its own health page. Everything else is a file. */
const files = g.fetch as (what: unknown) => Promise<unknown>;
type Post = { Send(url: string, body: string, kind: string): number; Take(id: number): string | null };
/** A bug report or the anonymous numbers, on their way to the server (Assets/Scripts/Net/Posts.cs). */
const sendPost = (to: Post, url: string, body: string, kind: string) =>
  new Promise((ok, no) => {
    const id = to.Send(url, body, kind);
    const look = setInterval(() => {
      const back = to.Take(id);
      if (back === null || back === undefined) return;
      clearInterval(look);
      const status = parseInt(back, 10);
      const says = back.slice(String(status).length + 1);
      if (!status) no(new Error(says));
      else ok({ ok: status < 300, status, text: async () => says, json: async () => JSON.parse(says) });
    }, 100);
  });
g.fetch = (what: unknown, how?: { method?: string; body?: string; headers?: Record<string, string> }) => {
  const to = (g.hosts as { post?: Post } | undefined)?.post;
  if (to && typeof what === 'string' && how?.method === 'POST')
    return sendPost(to, what, how.body ?? '', how.headers?.['content-type'] ?? 'text/plain');
  return get(what);
};
const get = (what: unknown) =>
  typeof what === 'string' && what.endsWith('/health')
    ? answers(`${what.replace(/^http/, 'ws').slice(0, -7)}/ws`).then((ok) => ({ ok }))
    : files(what);

let seen = true;
/** What is used of the game here, whichever half runs it. */
type App = Pick<ReturnType<typeof createApp>, 'views' | 'settings' | 'frame'> & {
  host: {
    world: ReturnType<typeof createApp>['host']['world'];
    start(o: object): void;
    testInput: Partial<PlayerInput> | null;
  };
};
let app: App;
/** The game without its menus, which are C# then (`--native-menus`). Null: app.ts with its own page, as ever. */
let half: ReturnType<typeof createHalf> | null = null;
let pressed: PlayerInput | null = null;
let log: PlayerInput[] = [];
let told = 0;
let audit: ReturnType<typeof createVisualAudit> | undefined;
const door = {
  ...pane,
  /** Once, when Unity is ready: builds the game and shows the title screen. */
  begin(): void {
    void startSentry();
    flecks();
    display.unless(clip.busy);
    vehicles();
    const menus = (g.hosts as { menus?: MenusHost } | undefined)?.menus;
    if (menus) half = createHalf(screen as unknown as HTMLCanvasElement, menus);
    app = (half ?? createApp(screen as unknown as HTMLCanvasElement)) as unknown as App;
    bodies(() => app.host.world());
    springs(() => app.host.world());
    hold(() => app.host.world());
    weigh(() => app.host.world());
    tug(() => app.host.world());
    haul(() => app.host.world());
    startFaces(() => app.views.people());
    if (!half) bindQuit(document.getElementById('quitBtn'));
    sound.begin(app.settings);
  },
  picked,
  /** The menus in C# ask for something (front/half.ts `menus`). */
  menus: (text: string): string => half!.menus(text),
  /** What the player did that was not for the page in C#. True: the game holds the mouse now. */
  hand(
    what: 'key' | 'button' | 'move' | 'scroll' | 'away' | 'loose',
    a?: unknown,
    b?: unknown,
    c?: unknown,
  ): boolean {
    (hands[what] as (...all: unknown[]) => void)(a, b, c);
    return holds();
  },
  /** For the check of the menus in C#: the time one picture's text takes to make, in milliseconds. */
  cost: (times: number): number => half!.cost(times),
  leave: hands.leave,
  /** From whoever plays the films: `playing`, `ended` or `error`. */
  roll,
  ahead: (): string => JSON.stringify(ahead()),
  /** Is the 3D to be seen? Not behind a film that fills the screen. */
  scene: (): boolean => seen,
  /** One picture. `now` is Unity's clock in seconds. */
  frame(now: number, dt: number): void {
    ring(now);
    hearken();
    voices();
    films();
    clip.next();
    deliver();
    sound.hear();
    const tick = app.host.world()?.tick;
    const was = drawn;
    inside = true;
    app.frame(Math.min(0.05, dt), now * 1000);
    inside = false;
    seen = drawn !== was || clip.busy();
    sound.send();
    const w = app.host.world();
    // What went into every tick of a film, to play the same call again by the rules alone.
    if (pressed && w) for (let t = tick ?? 0; t < w.tick; t++) log.push(pressed);
    // The page is C#'s, and that puts the display under it by itself.
    if (half) return hud.hand();
    paintPage(now, screen);
    tellFilms();
    // With the page on the screen the display is painted along with it.
    if (!pane.shows()) hud.hand();
  },
  post: (): string => JSON.stringify(post),
  /** Every word on the display in this picture. */
  reads(): string {
    const native = display.reads();
    if (native !== null) return native;
    const out: string[] = [];
    const { orders, book } = screen;
    for (let i = 0; i < orders.length; i += 2 + orders[i + 1]!)
      if (orders[i] === ORDERS.indexOf('fillText')) out.push(book.list[orders[i + 2]!]!);
    return out.join('\n');
  },
  /** Films and checks: a call by itself, played with `press` in place of a keyboard. */
  film(mission: string, seed: number, tape = false): void {
    log = [];
    told = 0;
    const as = mission.startsWith('real-') ? 'asHappened' : 'random';
    if (mission === 'horde') app.host.start({ horde: true, seed, driverMode: 'comply' });
    // The browser's recordings have the call's own hour; everything else is filmed at night.
    else
      app.host.start({
        mission,
        seed,
        driverMode: as,
        twists: as,
        ...(tape ? {} : { time: 'night' as const }),
      });
    pressed = emptyInput(app.host.world()!);
  },
  /** Checks that play a whole shift: the game as the browser's own checks reach it (`window.__ci`), and the keyboard. */
  test: {
    kerbsides,
    addOfficer,
    officerFalls,
    app: () => app,
    hands,
    apart,
    strewn,
    held,
    weighed,
    tugged,
    hauling,
    burn: (x: number, z: number, size: number) =>
      void lightFire(app.host.world()!, { x, y: 0, z, size, cause: 'bin' }),
    press: (p: Partial<PlayerInput>) => void (app.host.testInput = p),
  },
  /** The list of keys goes away, as in the browser's pictures. */
  shining: () => stage.shining(app.views),
  visualAudit(): string {
    const sample = (audit ??= createVisualAudit())(app.views, app.host.world());
    return sample ? JSON.stringify(sample) : '';
  },
  keysAway: () => hands.key('Tab', true),
  press(json: string): void {
    const { line, ...rest } = JSON.parse(json) as Partial<PlayerInput> & {
      line?: Parameters<typeof isAsk>[0];
    };
    pressed = { ...emptyInput(app.host.world()!), ...rest };
    if (line && isAsk(line)) pressed.ask = line.slice(4);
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
  /** How many lines of this call had a real recording, which had none, and every sound that played. */
  voices: (): string =>
    JSON.stringify({ ...summary(), played: ledger().map((e) => `${e.game} ${asString(e)}`) }),
  /** What the game's own checks use (debugApi.ts). */
  hash: (): string => ((w) => (w ? stateHash(w) : ''))(app.host.world()),
};
stage.useSensor(() => fresh);
/** How long the list of this picture is; 0 while the game has not asked for one. */
let n = 0;
/** The same for a picture that was drawn between two of the game's, for a clip: it stays until the clip has it. */
let kept = 0;
let inside = false;
shown.by = (cam, p) => {
  const all = stage.handOver(app.views, cam.fov, p as PostParams | null, cam);
  [n, kept] = inside ? [all, 0] : [n, all];
};
g.game = door;
g.stage = {
  ...(g.stage as object),
  begin: useWorkers,
  lips: lipsDone,
  draw(now: number, dt: number): number {
    n = 0;
    door.frame(now, dt);
    stage.blur(blurred());
    if (kept && !n) {
      if (clip.busy()) return kept;
      kept = 0;
    }
    return n || stage.handOver(app.views, app.views.camera.fov, post as PostParams | null);
  },
  /** While a clip is made, after `draw` and everything that was waiting for it: the length of the list for the clip, or 0. */
  late(): number {
    if (!clip.take()) return 0;
    stage.blur(blurred());
    const all = kept;
    kept = 0;
    return all;
  },
};
export type GameDoor = typeof door;
