/**
 * Replays and the incident video: the browser game's own player (client/src/video/player.ts), unchanged, in the engine
 * inside Unity. It moves the same people as the call did, draws its words on the same display and speaks through the
 * same sound card. Unity's door is `globalThis.video`; while a video runs, `stage.draw` gives its pictures.
 */
import { instead, playing, post, renderer, settings, views } from './play';
import { ORDERS } from './page';
import { screen } from './web';
import * as hud from './hud';
import * as sound from './sound';
import * as bar from './videoBar';
import * as THREE from 'three';
import { siteLevel } from '@ci/shared';
import { clearAt, computeReview, toRecording, type Recording, type Shift, type World } from '@ci/sim';
import { pickBestMoment, planBest } from '@ci/director';
import { clearLedger, ledger } from '../../client/src/audio/ledger';
import { stopSpeech } from '../../client/src/audio/speech';
import { levelById } from '../../client/src/content';
import { createVideoPlayer, type ReelPart, type VideoPlayer } from '../../client/src/video/player';

let player: VideoPlayer | null = null;

/** The film player, made with the first video. Co-op follows its host's through `watchState` and `followWatch`. */
export function film(): VideoPlayer {
  if (player) return player;
  const play = playing();
  return (player = createVideoPlayer({
    views: views!,
    renderer,
    chest: play.chest,
    gore: play.gore,
    mist: play.mist,
    wires: play.tasers.wires,
    screen: screen as unknown as HTMLCanvasElement,
    faceBlur: () => settings.faceBlur,
    onExit: close,
    // Saving a piece as a file needs a video encoder, which Unity does not have yet: the buttons for it are left out.
    onShare: () => {},
  }));
}

/** Leaves the call or the report: the picture and the sound are the video's now. */
function open(): void {
  playing().stop();
  stopSpeech();
  sound.scene('world');
  instead.frame = frame;
}
function close(): void {
  instead.frame = null;
  hidden = [];
  face = null;
  hud.clear();
  sound.scene('quiet');
}

// ---- One picture ----

/** What the 3D reconstruction takes out of the way: its walls and roofs, as boxes in the world, six numbers each. */
let hidden: number[] = [];
/** A blurred face: where on the 1280x720 page (x, y, wide, high), and how large its squares are. */
let face: number[] | null = null;

const draw = renderer.render.bind(renderer);
const out = new Set<THREE.Mesh>();
renderer.render = (scene, cam, post, dt) => {
  out.clear();
  // The player hides pieces of the street for this one picture and brings them back right after it.
  if ((post as { recon?: boolean } | undefined)?.recon)
    views!.level.root.traverse(
      (o) => void ((o as THREE.Mesh).isMesh && !o.visible && out.add(o as THREE.Mesh)),
    );
  draw(scene, cam, post, dt);
};
const box = new THREE.Box3();
function boxes(): number[] {
  const all: number[] = [];
  for (const o of out)
    if (o.visible) {
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      box.copy(o.geometry.boundingBox!).applyMatrix4(o.matrixWorld);
      all.push(...box.min.toArray(), ...box.max.toArray());
    }
  return all;
}

// The blur reads the picture back from the canvas. Unity's picture is not on it, so the squares it would paint are taken
// off the page again and Unity makes them (`OverPicture` in Hud.hlsl).
let from = -1;
const MARK = 'rgb(1,2,3)';
hud.ctx.getImageData = (_x: number, _y: number, w: number, h: number) => {
  from = screen.orders.length;
  return { width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4) + 1) } as unknown as ImageData; // prettier-ignore
};
function blurred(): number[] | null {
  if (from < 0) return null;
  const o = screen.orders;
  const [paint, square, mark] = [ORDERS.indexOf('fillStyle'), ORDERS.indexOf('fillRect'), screen.book.word(MARK)]; // prettier-ignore
  let i = from;
  let r: number[] | null = null;
  // `fillStyle` takes three numbers and `fillRect` six.
  for (; o[i] === paint && o[i + 2] === mark && o[i + 3] === square; i += 9) {
    const [x, y, w, h] = o.slice(i + 5, i + 9) as [number, number, number, number];
    r = r
      ? [r[0]!, r[1]!, Math.max(r[2]!, x + w - r[0]!), Math.max(r[3]!, y + h - r[1]!), w]
      : [x, y, w, h, w];
  }
  o.splice(from, i - from);
  from = -1;
  return r;
}

function frame(dt: number): void {
  const p = film();
  hud.clear();
  p.tick(dt);
  // The last tick may have been the end of it.
  if (!instead.frame) return;
  p.render(dt);
  if (!instead.frame) return;
  hidden = out.size ? boxes() : [];
  out.clear();
  face = blurred();
  drawn = screen.orders.length;
  if (!p.showing()) bar.paint();
}
/** How much of the page is the video's own, before the buttons go on. */
let drawn = 0;

// ---- What can be watched ----

const siteOf = (r: Recording) => {
  const base = levelById(r.levelId);
  return siteLevel(base, r.site ?? base.sites?.find((x) => x.id === r.siteId) ?? null);
};
const calls = (s: Shift): Recording[] => s.calls.flatMap((c) => (c.recording ? [c.recording] : []));
/** The best moments of a shift, or of one call, as at the end of a shift in app.ts. */
function best(): ReelPart[] {
  const { shift, world } = playing();
  const recs = shift ? calls(shift) : world ? [toRecording(world as World)] : [];
  const levels = recs.map(siteOf);
  const all = planBest(recs, (i, f, a, b) => clearAt(levels[i]!, f, a, b));
  if (!all.length && recs.length) {
    const last = recs.at(-1)!;
    const { start, label } = pickBestMoment(last);
    all.push({ index: recs.length - 1, start, end: Math.min(start + 8, last.duration), label });
  }
  return all.map(({ index, ...p }) => ({ ...p, rec: recs[index]!, review: computeReview(recs[index]!) }));
}
const me = () => playing().coop?.me ?? 0;
function show(r: Recording, cam = me()): void {
  open();
  film().start(r, computeReview(r), cam);
}

const door = {
  /** The video of the call that was just played, or of call `n` of the shift. False: there is none. */
  watch(n = 0): boolean {
    const { shift, world } = playing();
    const r = shift ? shift.calls.find((c) => c.n === n)?.recording : world && toRecording(world as World);
    if (!r) return false;
    show(r);
    return true;
  },
  /** The best moments of the shift or the call, one after the other. */
  best(): boolean {
    const parts = best();
    if (!parts.length) return false;
    open();
    film().playBest(parts, me(), close);
    return true;
  },
  /** Is a video on? It turns false by itself when somebody leaves it. */
  on: (): boolean => !!instead.frame,
  exit: (): void => void (instead.frame && film().exit()),
  /** The mouse once a picture: where it is on the 1280x720 page, and whether its button is down. */
  mouse: (x: number, y: number, down: boolean): void => bar.mouse(x, y, down),
  /** Would a click do something there? For the pointing hand. */
  hot: (): boolean => bar.hot(),
  /** Pieces of the street to leave out of this picture, six numbers each: the lowest corner and the highest. */
  hidden: (): Float64Array => Float64Array.from(hidden),
  /** Where a face has to be blurred: x, y, wide, high and the size of a square, in the page's 1280x720. Empty: nowhere. */
  face: (): Float64Array => Float64Array.from(face ?? []),
  /** A call on paper, to keep it or to play it somewhere else, and back. */
  recording: (): string => JSON.stringify(toRecording(playing().world as World)),
  open: (json: string, cam = 0): void => show(JSON.parse(json) as Recording, cam),
  /** For checks: where the video is. */
  // prettier-ignore
  info: (): string => JSON.stringify({ ...film().info(), shot: film().shot(), showing: film().showing(), buttons: bar.buttons() }),
  /** For checks: the camera, the lens, the words and what started to sound in this picture. */
  note(): string {
    const o = screen.orders;
    const words: string[] = [];
    for (let i = 0; i < drawn; i += 2 + o[i + 1]!)
      if (ORDERS[o[i]!] === 'fillText') words.push(screen.book.list[o[i + 2]!]!);
    const sounds = ledger().map((e) => `${e.kind} ${e.speaker} ${e.text ?? ''} ${e.key ?? ''}`);
    clearLedger();
    const { t, phase } = film().info();
    const { camera } = views!;
    const cam = [...camera.matrixWorld.elements, camera.fov];
    return JSON.stringify({ t, phase, shot: film().shot(), cam, post: JSON.stringify(post), words, sounds });
  },
  seek: (t: number): void => film().seek(t),
  view: (id: string): void => film().setView(id),
};
(globalThis as unknown as Record<string, unknown>).video = door;
export type VideoDoor = typeof door;
