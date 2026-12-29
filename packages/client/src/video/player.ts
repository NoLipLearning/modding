import { bulletAt, bulletProps, takeImpact, CONTACT, LAUNCH } from './bulletCam';
import { boomSound } from '../audio/boomSound';
import { muckAt, walkerIndex, type WatchState } from '@ci/sim';
import * as THREE from 'three';
import { tellSexes } from '../audio/voiceTone';
import {
  buildAdaptivePlan,
  camAt,
  skipAt,
  slowExtra,
  speedAt,
  bestSeconds,
  bestSpeed,
  REEL_AWARDS_S,
  REEL_CARD_S,
  type BestPart,
  type Freeze,
  type VideoPlan,
} from '@ci/director';
import {
  cameraSees,
  type SightTarget,
  callLooks,
  inPictureOrder,
  darkAt,
  headlineFor,
  laterAt,
  type Frame,
  type Recording,
  type Review,
  fpvOf,
  fpvPilot,
} from '@ci/sim';
import { createPieceMusic, musicPiece } from '../audio/pieceMusic';
import { smokeSeen } from '../render/smokeEye';
import { createFleetSound } from '../audio/fleetSound';
import { createFpvSound } from '../audio/fpvSound';
import { createSwarmSound } from '../audio/swarmSound';
import { crewSpots, FPV_FOV, fpvCamera } from '../fpvCam';
import { carSounds } from '../audio/carAudio';
import { createBodyFalls } from '../audio/bodyFalls';
import { fallSound } from '../audio/fallSurface';
import { fistSound } from '../audio/fistSound';
import { lastBreath, smallSound } from '../audio/smallSounds';
import { voicePick } from '../audio/voicePick';
import { createFireSound, WET_S, yellerName } from '../audio/fireSound';
import { createPieceSounds } from '../audio/pieceSounds';
import { raccoonChatter, raccoonEvent } from '../audio/raccoonSounds';
import { sceneSound } from '../audio/sceneSound';
import { muzzleOf } from '../render/worldLongGuns';
import { callClock, isPhoneVoice, suspectSlot, siteLevel, type SimEvent, type Vec3 } from '@ci/shared';
import { createCameraRig } from '../camera/rig';
import { rideOf } from '../camera/ride';
import { pelletShots } from '../render/pellets';
import { say, sayMic, stopSpeech } from '../audio/speech';
import { actorReaction, playPcm, resetReactions } from '../audio/clips';
import { replayVoice, voiceFor } from '../mic/store';
import { createReplayVoices } from './replayVoices';
import { heardFor, rememberHeard } from './heardLines';
import { gameAudioStream, setListener, setSilenced, sfx } from '../audio/sfx';
import { createClipTape, type ClipTape } from '../audio/clipTape';
import { incidentById, levelById } from '../content';
import { speakerName, type Caption } from '../hud/draw';
import type { GameRenderer } from '../render/renderer';
import type { ChestRig } from '../render/viewmodel';
import { createTumbleCam } from '../render/tumbleCam';
import { camOffClockAt, camOffLook, type CamOffLook } from '../render/camOff';
import type { Gore } from '../render/gore';
import { woundedBody, type WorldViews } from '../views';
import { createVideoControls } from '../ui/videoControls';
import { frameAt, frameIndex, shotFrame } from './frames';
import { drawVideoOverlay, FACE_OBSCURED } from './overlay';
import { canExport, createExporter } from './export';
import { CUTAWAY_EVERY, createCutaway } from './cutaway';
import { replayLens } from './replayLens';
import { dogMount, dogShot } from './dogCam';
import { fallShot, placeSecurityCam, securityTag, type FixedShot } from './fixedCams';
import { createClipEncoder, type ClipEncoder } from './clipEncoder';
import { createChestReplay } from './chestReplay';
import type { SprayMist } from '../render/sprayMist';
import type { TaserWires } from '../render/taserWires';
import { drawVertical, verticalSize, type ClipFormat } from './vertical';
import {
  drawAwardsCard,
  drawClipEnd,
  drawClipTitle,
  drawReelCard,
  END_S,
  TITLE_S,
  type AwardsCardInfo,
} from './clipCards';

export type VideoDeps = {
  views: WorldViews;
  renderer: GameRenderer;
  chest: ChestRig;
  gore: Gore;
  /** The spray mist and taser wires of the call scene, shown again in the video. */
  mist?: SprayMist;
  wires?: TaserWires;
  screen: HTMLCanvasElement;
  /** Blur the suspect's face in the incident video (off unless the player turns it on). */
  faceBlur(): boolean;
  onExit(): void;
  /** The viewer asked to share the marked range (call seconds) as a clip. */
  onShare(range: { start: number; end: number }): void;
};
export type ClipOptions = {
  /** Frames per second of the clip (default 30). */
  fps?: number;
  signal?: AbortSignal;
  /** Called after every frame with 0..1. */
  onProgress?(p: number): void;
  /** Landscape (the bodycam as it is) or vertical 9:16 for TikTok, Shorts and Reels. */
  format?: ClipFormat;
  /** Made behind the review while the player reads: gives the page a whole frame between clip frames. */
  background?: boolean;
};
export type ClipResult = { blob: Blob; ext: string; seconds: number };
export const CLIP_FPS = 30;
/** Lets the page paint and handle clicks between frames, without the throttling timers get in a background tab. */
const yieldToUi = () =>
  new Promise<void>((resolve) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => resolve();
    c.port2.postMessage(0);
  });
/** One of the shift's best moments, with the call it is from. */
export type ReelPart = Omit<BestPart, 'index'> & { rec: Recording; review: Review };
type Phase = 'intro' | 'dispatch' | 'play' | 'outro';
const STEP = 1 / 30;
/** Points on a body (offset x, height, offset z) the 3D reconstruction keeps in clear view. */
/**
 * How far round the reconstruction camera has swung after `t` seconds: it eases in, then turns at
 * `ORBIT_SPEED` (about a full turn in a 4.5 s hold, where it used to creep a fifth of the way round).
 */
export const ORBIT_SPEED = 1.25;
export function orbitAngle(t: number): number {
  const ease = 0.4;
  return t < ease ? (ORBIT_SPEED * t * t) / (2 * ease) : ORBIT_SPEED * (t - ease / 2);
}

const BODY_SAMPLES = [
  [0, 0.4, 0],
  [0, 1.0, 0],
  [0, 1.65, 0],
  [0.35, 1.1, 0],
  [-0.35, 1.1, 0],
  [0, 1.1, 0.35],
  [0, 1.1, -0.35],
] as const;

/**
 * Plays the incident video. Timing comes only from the plan's holds and the clock;
 * narration is fire-and-forget and never holds playback.
 */
export function createVideoPlayer(d: VideoDeps) {
  let bullet: ReturnType<typeof bulletProps> | undefined;
  function hideBullet() {
    if (bullet) bullet.root.visible = false;
  }
  const rig = createCameraRig();
  const tools = createChestReplay(d);
  const exporter = createExporter(d.screen, gameAudioStream);
  const partyMusic = createPieceMusic();
  const pieceSounds = createPieceSounds();
  const fireSound = createFireSound();
  const fleetSound = createFleetSound();
  const fpvSound = createFpvSound();
  const swarmSound = createSwarmSound();
  const bodyFalls = createBodyFalls(fallSound(() => level));
  let wetAt = -99;
  let cutaway = createCutaway(d.views.level.root);
  let cutRoot = d.views.level.root;
  let rec: Recording | null = null;
  let review: Review | null = null;
  let plan: VideoPlan | null = null;
  let phase: Phase = 'intro';
  let faceBlurred = false;
  let phaseT = 0;
  let t = 0;
  let frozen: { f: Freeze; el: number } | null = null;
  let fi = 0;
  let vi = 0;
  /** Next dispatch line to say during the radio segment. */
  let di = 0;
  let ei = 0;
  let paused = false;
  let seekId = 0;
  let lastHostSeek: number | undefined;
  /** The last jump cut: how much was skipped, and the footage time it landed on. */
  let jumped: { by: number; at: number } | null = null;
  let orbitT = 0;
  /** When (in orbit time) the cutaway last cast its rays. */
  let cutAt = -1;
  let captions: Caption[] = [];
  let lastHit = -99;
  let flash = 0;
  let active = false;
  /** Rendering a share clip: steady 1x speed, no player chrome. */
  let clipMode = false;
  /** The end of a shift: its best moments on show, one after the other, each behind a short card. */
  let show: { parts: readonly ReelPart[]; k: number; el: number; age: number; done(): void } | null = null;
  /** The moment being shown or saved, when the footage is one of the shift's best. */
  let part: ReelPart | null = null;
  /** The bodycam only: no buttons, no dashcam, no director's cut to another camera. */
  const bare = () => clipMode || !!show;
  const pace = (at: number) => (part ? bestSpeed(part, at) : clipMode ? 1 : plan ? speedAt(plan, at) : 1);
  /** Marked start and end of a clip range, in call seconds. */
  const marks: { in: number | null; out: number | null } = { in: null, out: null };
  /** Whose bodycam is on show (co-op recordings have one per officer). */
  let camIdx = 0;
  /**
   * Co-op: the director's cut goes to whichever officer's bodycam shows it best, and stays on the
   * viewer's own (`ownCam`) while nothing happens. Picking one bodycam by hand turns it off.
   */
  let autoCam = false;
  let ownCam = 0;
  const camOf = (f: Frame): Frame['officer'] =>
    camIdx === 0 ? f.officer : (f.others?.[camIdx - 1] ?? f.officer);
  /** The patrol car's windshield cam, when the scene has a patrol car (single player only). */
  let dash: { x: number; y: number; z: number; yaw: number } | null = null;
  /** Single player: the director's cut (bodycam, cutting to the dashcam for wide shots), or one camera only. */
  let angle: 'auto' | 'body' | 'dash' = 'auto';
  let viewList: { id: string; label: string }[] = [];
  const dashActive = () =>
    !bare() &&
    !!dash &&
    (angle === 'dash' || (angle === 'auto' && !!plan?.dashCuts.some(([a, b]) => t >= a && t < b)));
  /** The director's cut is on the K9's own camera right now. */
  const dogActive = () =>
    !bare() &&
    !!plan?.dogCut &&
    t >= plan.dogCut[0] &&
    t < plan.dogCut[1] &&
    ((rec?.officers?.length ?? 1) > 1 ? autoCam : angle === 'auto');
  /** The camera the last frame was drawn from (test hook): bodycam, dashcam, security, the K9's or the fall cam. */
  let shotNow: 'body' | 'dash' | 'sec' | 'dog' = 'body';
  /** The shop's security camera tag for this call (plan V6), null where the scene has none. */
  let secTag: string | null = null;
  /** The security shot worked out for each cut (null: no clear view there, stay on the bodycam). */
  let secShots = new Map<number, FixedShot | null>();
  /** Where the bodycam lies while its officer is down (the fall cam), worked out when they fall. */
  const tumble = createTumbleCam();
  let fallen: ReturnType<typeof fallShot> | null = null;
  const secTargets = Array.from({ length: 4 }, () => new THREE.Vector3());
  /** The security shot for footage time `t`, when the director cut to one and the camera sees it all. */
  function secAt(f: Frame, fo: Frame['officer']): FixedShot | null {
    if (!secTag || bare() || !plan?.secCuts) return null;
    const i = plan.secCuts.findIndex(([a, b]) => t >= a && t < b);
    if (i < 0) return null;
    const key = replayLens.place ? i * 1024 + camIdx : i;
    if (replayLens.place && rec && !secShots.has(key)) {
      // Anchor a fixed mount at the cut, even when the first picture requested is halfway through.
      const first = frameAt(rec.frames, plan.secCuts[i]![0]);
      if (first) {
        f = first;
        fo = camOf(first);
      }
    }
    if (!secShots.has(key)) {
      secTargets[0]!.set(fo.pos.x, 1.2, fo.pos.z);
      secTargets[1]!.set(fo.pos.x, 1.7, fo.pos.z);
      secTargets[2]!.set(f.driver.pos.x, 1.2, f.driver.pos.z);
      secTargets[3]!.set(f.driver.pos.x, 1.7, f.driver.pos.z);
      secShots.set(key, placeSecurityCam(d.views.level.root, secTargets));
    }
    return secShots.get(key) ?? null;
  }
  const officerName = (e: SimEvent) => rec?.officers?.[e.oi ?? 0]?.toUpperCase() ?? 'OFFICER';
  /** The level and call the recording came from. */
  let level = levelById(undefined);
  let incident = incidentById('');

  const controls = createVideoControls({
    togglePlay: () => (paused = !paused),
    back: () => seek(Math.max(0, t - 5)),
    next,
    seekFraction: (f) => plan && seek(f * plan.duration),
    seekTo: (to) => seek(to),
    toggleRecord: () => (exporter.active ? exporter.stop() : exporter.start()),
    exit,
    again: () => rec && review && start(rec, review, camIdx),
    camera: setView,
    markIn: () => {
      marks.in = t;
      if (marks.out !== null && marks.out <= t) marks.out = null;
      controls.setMarks(marks.in, marks.out);
    },
    markOut: () => {
      marks.out = t;
      if (marks.in !== null && marks.in >= t) marks.in = null;
      controls.setMarks(marks.in, marks.out);
    },
    share: shareMarked,
  });
  /** Shares the marked range; with no marks, the 20 seconds from just before now. */
  function shareMarked(): void {
    const a = marks.in ?? Math.max(0, t - 8);
    const b = marks.out ?? Math.min(rec?.duration ?? t, a + 20);
    d.onShare({ start: a, end: b });
  }
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    if (show) {
      if (/^(Space|Enter|Escape)$/.test(e.code)) {
        e.preventDefault();
        skipShow();
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      paused = !paused;
    } else if (e.code === 'ArrowRight') next();
    else if (e.code === 'ArrowLeft') seek(Math.max(0, t - 5));
    else if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey && !e.altKey) shareMarked();
    else if (e.code === 'Escape') exit();
    else if (/^Digit[1-5]$/.test(e.code)) setCamera(Number(e.code.slice(5)) - 1);
  });

  window.addEventListener('pointerdown', () => active && show && skipShow());

  function setView(id: string): void {
    if (rec?.officers && id === 'auto') {
      autoCam = true;
      followCut();
    } else if (rec?.officers) setCamera(Number(id));
    else if (dash && (id === 'auto' || id === 'body' || id === 'dash')) angle = id;
  }

  /** The viewer picks one officer's bodycam (co-op recordings) and stays on it. */
  function setCamera(i: number): void {
    if (rec?.officers && i >= 0 && i < rec.officers.length) autoCam = false;
    switchCam(i);
  }

  /** The director's cut: whose bodycam the plan wants right now. */
  function followCut(): void {
    if (!autoCam || !rec || !plan || phase !== 'play') return;
    switchCam(frozen?.f.orbit?.shot?.oi ?? (frozen?.f.orbit?.shot ? 0 : camAt(plan.camCuts, t, ownCam)));
  }

  /** Switches to another officer's bodycam, keeping the place in the video. */
  function switchCam(i: number): void {
    const n = rec?.officers?.length ?? 1;
    if (!rec || i < 0 || i >= n || i === camIdx) return;
    camIdx = i;
    d.views.setTeammates(rec.officers ?? [], camIdx);
    // The red edge, the wet lens and the fallen camera belong to the officer who wears it.
    fallen = null;
    lastHit = wetAt = -99;
    for (const e of rec.events.slice(0, ei)) worn(e);
    settleRig();
  }

  /** Re-settles the camera rig on the last two seconds before `t`. */
  function settleRig(): void {
    if (!rec) return;
    const from = Math.max(0, t - 2);
    const f0 = frameAt(rec.frames, from);
    if (f0) rig.reset(camOf(f0));
    for (let s = from + STEP; s <= t; s += STEP) {
      const f = frameAt(rec.frames, s);
      if (f) rig.update(camOf(f), STEP, 1, rideOf(f, camOf(f)));
    }
  }

  /** Red edge after the officer is hit, fading over ~1.7 s of video time. */
  const damageAt = () => Math.min(1, Math.max(0, 1 - (t - lastHit) * 0.6));

  /** A caption stays up as long as its line took to say (older recordings have no length: a guess). */
  const heldFor = (e: { dur?: number }, guess: number) => (e.dur !== undefined ? e.dur + 0.6 : guess);

  let delayImpact: SimEvent | undefined;
  const pendingImpact: SimEvent[] = [];
  let impactSteps = 0;
  function delayedShot(hold: Freeze | undefined, at: number) {
    const shot = hold?.orbit?.shot;
    if (!hold || !shot || !rec) return;
    return rec.frames[frameIndex(rec.frames, at)]?.atShot || bulletAt(shot, LAUNCH, hold.hold)
      ? shot
      : undefined;
  }
  function impactEffects(e: SimEvent, live: boolean) {
    const wound = (x: SimEvent) => {
      const h = woundedBody(x, d.views);
      if (h) d.gore.applyEvent(x, h, live);
    };
    if (
      e.type === 'shot' ||
      e.type === 'down' ||
      e.type === 'fall' ||
      e.type === 'settled' ||
      e.type === 'aid' ||
      e.type === 'drip' ||
      e.type === 'critterHit' ||
      e.type === 'carThump' ||
      e.type === 'carGlass' ||
      e.type === 'k9Hit' ||
      (e.type === 'taser' && !d.wires) ||
      (e.type === 'spray' && !d.mist)
    )
      wound(e);
    for (const p of pelletShots(e)) wound(p);
    if (e.type === 'shot' || e.type === 'brawlHit' || e.type === 'punch') d.views.jolt(e);
    d.views.animalHit(e);
  }
  /** Where the recording has somebody at this moment, chest high; nowhere for the one wearing the camera. */
  const chestHigh = (p?: Vec3): Vec3 | undefined => p && { ...p, y: p.y + 1 };
  const suspectAtNow = (e: SimEvent): Vec3 | undefined => {
    const f = frameAt(rec!.frames, e.t);
    return chestHigh((e.si ? f?.extras?.[e.si - 1] : f?.driver)?.pos);
  };
  const officerAt = (e: SimEvent): Vec3 | undefined => {
    const oi = e.oi ?? 0;
    if (oi === camIdx) return undefined;
    const f = frameAt(rec!.frames, e.t);
    return chestHigh((oi ? f?.others?.[oi - 1] : f?.officer)?.pos);
  };
  const personAt = (id: string, at: number): Vec3 | undefined => {
    const f = frameAt(rec!.frames, at);
    const n = Number(id.split(':')[1]);
    if (id.startsWith('medic:')) return chestHigh(f?.ems?.medics.find((m, i) => (m.i ?? i) === n)?.pos);
    const man = id.startsWith('fire:') ? f?.fireCrew?.men.find((m) => m.i === n) : undefined;
    if (man) return { x: man.x, y: (man.y ?? 0) + 1, z: man.z };
    if (id === 'k9:handler') return chestHigh(f?.k9?.handler.pos);
    const w = walkerIndex(id);
    if (w >= 0) return chestHigh(f?.walkers?.[w]?.pos);
    return chestHigh(f?.civilians?.[(rec!.civilians ?? []).findIndex((c) => c.id === id)]?.pos);
  };
  /** The player's own recorded words for an order or a question, when he said it into the microphone. */
  const ownVoice = (e: SimEvent) =>
    e.type === 'cmd' || (e.type === 'ask' && e.spoken)
      ? voiceFor(e.type === 'ask' ? 'ask:' + e.id : e.id, e.t)
      : undefined;
  /** Everybody's words on the call, said again over the footage. */
  const voices = createReplayVoices({
    place: ({ e, voice }) => {
      const mate = (e.oi ?? 0) !== camIdx;
      const at =
        voice === 'officer' || e.type === 'cmd' || e.type === 'ask'
          ? officerAt(e)
          : e.type !== 'speak'
            ? undefined
            : e.who === 'driver'
              ? suspectAtNow(e)
              : e.who === 'medic'
                ? chestHigh(frameAt(rec!.frames, e.t)?.ems?.medics[0]?.pos)
                : e.who === 'officer'
                  ? officerAt(e)
                  : isPhoneVoice(e.civ)
                    ? suspectAtNow(e)
                    : personAt(e.civ ?? '', e.t);
      const f = frameAt(rec!.frames, e.t);
      const ear = f && camOf(f).pos;
      if (!at || !ear) return { volume: 1 };
      const near = mate && (voice === 'officer' || e.type !== 'speak' || e.who === 'officer') ? 8 : 6;
      return { at, volume: Math.min(1, near / Math.max(near, Math.hypot(at.x - ear.x, at.z - ear.z))) };
    },
    skip: (e) => !!ownVoice(e) && replayVoice() !== 'game',
  });
  /** The sound of the clip being made, if it gets any. */
  let tape: ClipTape | null = null;
  /** Draws one frame of a clip's footage, `at` seconds into the clip, and puts what it sounds like on the tape. */
  async function clipFrame(at: number, stopped: () => boolean, draw: () => void): Promise<void> {
    if (!tape) return draw();
    await tape.to(at);
    // Somebody pressed Watch meanwhile: the scene and the voices are his now.
    if (stopped()) throw new DOMException('Clip cancelled', 'AbortError');
    tape.run(() => {
      draw();
      voices.update(t, !darkAt(rec!.events, t), pace(t) === 1, false);
    });
    await tape.settled();
  }
  /** The footage of a clip is over: people stop talking, and a last bang rings out under the card. */
  function clipQuiet(): void {
    tape?.run(() => {
      voices.stop();
      partyMusic.stop();
      stopSpeech();
    });
    tape?.footage(false);
  }
  /** Ends the file with its sound. */
  async function finishClip(enc: ClipEncoder) {
    return enc.finish(await tape?.finish().catch(() => null));
  }
  /** `mine`: nothing else has started playing since, so what is still sounding is the clip's. */
  function dropTape(own: ClipTape | null, mine: boolean): void {
    own?.cancel();
    if (!own || tape !== own) return;
    if (mine) clipQuiet();
    tape = null;
  }
  /** The narrator talks until then (seconds on the wall clock): people are turned down under him. */
  let narrating = 0;
  function narrate(text: string, urgent = false): void {
    const run = seekId;
    void Promise.resolve(say(text, 'narrator', urgent)).then((s) => {
      if (s && run === seekId) narrating = performance.now() / 1000 + (s.seconds ?? 0);
    });
  }
  function hush(): void {
    stopSpeech();
    voices.stop();
    narrating = 0;
  }
  /** What an event leaves on the lens of the bodycam on show. */
  function worn(e: SimEvent): void {
    if ((e.oi ?? 0) !== camIdx) return;
    if (e.type === 'officerHit' || e.type === 'critterBite') lastHit = e.t;
    else if (e.type === 'soaked' && e.man === undefined) wetAt = e.t;
  }
  function applyEvent(e: SimEvent, live: boolean): void {
    if (e.type === 'cmd' || e.type === 'ask')
      captions.push({ who: officerName(e), text: e.text, until: e.t + heldFor(e, 2.6) });
    else if (e.type === 'speak')
      captions.push({
        who:
          e.who === 'driver'
            ? speakerName('driver', undefined, e.si ? rec?.extras?.[e.si - 1]?.label : rec?.suspect)
            : e.who === 'civilian' || e.who === 'medic'
              ? speakerName(
                  e.who,
                  isPhoneVoice(e.civ) ? 'On the phone' : rec?.civilians?.find((c) => c.id === e.civ)?.name,
                )
              : officerName(e),
        text: e.tag ? `(${e.tag}) ${e.text}` : e.text,
        until: e.t + heldFor(e, 2.6),
      });
    else if (e.type === 'radio')
      captions.push({
        who: e.from ?? 'DISPATCH',
        text: e.text,
        until: (voices.heardAt(e) ?? e.t) + heldFor(e, 4.5),
      });
    else if (e.type === 'yell' && e.words && !captions.some((c) => c.until > e.t))
      captions.push({ who: yellerName(e.man), text: e.words, until: e.t + e.dur + 0.3 });
    if (captions.length > 2) captions.shift();
    worn(e);
    if (delayImpact && e.t === delayImpact.t) pendingImpact.push(e);
    else impactEffects(e, live);
    d.views.officerAct(e);
    tools.event(e, live, camIdx);
    if (!live) return;
    fireSound.event(e, d.views.camera.position, rec!.incidentId);
    fleetSound.event(e, (e.oi ?? 0) === camIdx);
    fpvSound.event(e, camIdx);
    swarmSound.event(e);
    if (e.type === 'shot') {
      const mate = e.by === 'officer' && (e.oi ?? 0) !== camIdx ? d.views.teammates[e.oi ?? 0] : null;
      if (mate) {
        const mz = mate.gun.localToWorld(new THREE.Vector3(0, -0.2, 0.03));
        d.views.flashes.flash(mz, 1);
        sfx.shot(mz);
        if (e.gun) sfx.boom(mz);
      } else if (e.by === 'officer') {
        d.views.flashes.flash(d.chest.muzzleWorld(), 0);
        sfx.shot();
        if (e.gun) sfx.boom();
        flash = 1;
      } else {
        const { gun } = (e.si ? d.views.extras[e.si - 1] : null) ?? d.views.driver;
        const mz = muzzleOf(gun, e.gun);
        d.views.flashes.flash(mz, 1);
        sfx.shot(mz);
        if (e.gun) sfx.boom(mz);
        flash = Math.max(flash, 0.4);
      }
    } else if (e.type === 'beanbag') {
      const at = officerAt(e);
      d.views.flashes.flash(at ? new THREE.Vector3(at.x, at.y, at.z) : d.chest.muzzleWorld(), 0);
      sfx.shot(at);
      if (!at) flash = 0.6;
    } else if (e.type.startsWith('critter') || e.type === 'k9Hit') raccoonEvent(e);
    else if (e.type === 'taser') sfx.taser();
    else if (e.type === 'spray') sfx.spray();
    else if (e.type === 'extinguisher' && e.phase === 'puff') sfx.extinguisher();
    else if (e.type === 'brawlHit') sfx.punch(personAt(e.id, e.t));
    else if (e.type === 'radio' && voices.heardAt(e) === undefined)
      sfx.radio(Math.min(1.2, e.text.length * 0.06));
    else if (e.type === 'cmd' || (e.type === 'ask' && e.spoken)) {
      // Mic mode: your own voice, as you said it on the call (or the game voice, or silence: the player's pick).
      const own = ownVoice(e);
      if (own && replayVoice() === 'real') {
        if (tape) playPcm(own.clip.samples, own.clip.rate, 1, e.text);
        else sayMic(e.text, own.clip);
      }
    } else if (e.type === 'crash' || e.type === 'rammed') sfx.crash({ ...e.pos, y: 1 });
    else if (e.type === 'emsBoom') boomSound(e);
    else if (e.type === 'carGlass') sfx.carGlass(e.p);
    else if (e.type === 'carHit') {
      const at = { ...e.at, y: 0.8 };
      sfx.thud(at);
      if (e.kind === 'hit') sfx.kick(at);
      if (e.kind === 'hit' && !e.dead && e.who !== `officer:${camIdx}`)
        sfx.voice(['fear_squeal', 'hit_yelp_sharp', 'pain_high_voice'], at, 1, 0.3);
    } else if (e.type === 'carThump') {
      sfx.kick(e.at);
      sfx.thud(e.at);
    } else if (e.type === 'door') {
      const dr = level.doors?.find((x) => x.id === e.id);
      const at = dr ? { ...dr.hinge, y: 1 } : undefined;
      if (e.how === 'kick') sfx.kick(at);
      else if (e.how === 'slam' || e.how === 'wedge' || e.how === 'creak') sfx.stickyDoor(at, e.how);
      else sfx.door(at, dr?.kind ?? 'door', e.open, e.how === 'peek');
    } else if (e.type === 'cuffed') sfx.cuff(suspectAtNow(e));
    else if (e.type === 'camOff') sfx.camOff();
    else if (e.type === 'scene') sceneSound(e);
    else if (e.type === 'tased') {
      if (
        !actorReaction(
          suspectSlot(rec!.incidentId, e.si, frameAt(rec!.frames, e.t)?.driver.personality),
          'scream',
          suspectAtNow(e),
        )
      )
        sfx.tasedScream(suspectAtNow(e), 1.6);
    } else if (e.type === 'takedown' || (e.type === 'shove' && e.hit)) sfx.thud(suspectAtNow(e));
    else if (e.type === 'pulled') sfx.thud(personAt(e.id, e.t));
    else if (e.type === 'punch')
      fistSound(
        e,
        e.by === 'officer' ? officerAt(e) : e.from ? personAt(e.from, e.t) : suspectAtNow(e),
        e.target && e.target !== 'driver' ? personAt(e.target, e.t) : suspectAtNow(e),
      );
    else if (e.type === 'stab' && e.hit) sfx.thud(officerAt(e));
    else if (e.type === 'officerHit') (e.by === 'fist' ? sfx.punch : sfx.thud)(officerAt(e));
    else if (e.type === 'civilianHit') {
      const at = personAt(e.id, e.t);
      if (at && e.weapon !== 'spray' && e.weapon !== 'taser') sfx.thud(at);
      if (at && e.dead) lastBreath(at, voicePick(e.id));
    } else if (e.type === 'carCrash') sfx.carCrash(e.at ? { ...e.at, y: 0.8 } : undefined, e.speed);
    else if (e.type === 'spiked') sfx.tyre({ ...e.pos, y: 0.3 });
    else if (e.type === 'stripLaid') sfx.strip({ ...e.a, y: 0.1 });
    smallSound(e, officerAt(e));
  }

  function applyUpTo(t1: number, live: boolean): void {
    if (!rec) return;
    while (ei < rec.events.length && rec.events[ei]!.t <= t1) applyEvent(rec.events[ei++]!, live);
  }

  /** Jumps to time `to`: rebuilds gore from the events up to `to` and re-settles the camera rig. */
  function seek(to: number, hold?: Freeze): void {
    if (!rec || !plan) return;
    pendingImpact.length = 0;
    seekId++;
    t = Math.max(0, Math.min(plan.duration, to));
    jumped = null;
    phase = 'play';
    phaseT = 0;
    frozen = null;
    lastHit = -99;
    wetAt = -99;
    flash = 0;
    d.gore.reset();
    tools.reset();
    captions = [];
    ei = 0;
    impactSteps = 0;
    delayImpact = delayedShot(hold, t);
    applyUpTo(t, false);
    delayImpact = undefined;
    fi = plan.freezes.findIndex((f) => f.t > t + 1e-6);
    if (fi < 0) fi = plan.freezes.length;
    vi = plan.voiceovers.findIndex((v) => v.t > t);
    if (vi < 0) vi = plan.voiceovers.length;
    settleRig();
    hush();
  }

  /**
   * The highlight cut jumps over a quiet stretch: no sounds or captions from it, narration about it
   * skipped, and a "time skip" card on screen for a moment.
   */
  function jumpCut(to: number): void {
    if (!plan) return;
    jumped = { by: to - t, at: to };
    applyUpTo(to, false);
    t = to;
    while (vi < plan.voiceovers.length && plan.voiceovers[vi]!.t <= t) vi++;
    while (fi < plan.freezes.length && plan.freezes[fi]!.t < t) fi++;
    settleRig();
  }

  /** Leaves the title card for the dispatch call (or straight to the footage when there was none). */
  /** `skipped`: the viewer pressed past the title card, so the narrator stops; otherwise he carries on over the footage. */
  function leaveIntro(skipped = false): void {
    phase = plan?.dispatch ? 'dispatch' : 'play';
    phaseT = 0;
    di = 0;
    if (skipped || plan?.dispatch) hush();
  }

  function next(): void {
    if (!plan) return;
    if (phase === 'intro') return leaveIntro(true);
    if (phase === 'dispatch') {
      phase = 'play';
      phaseT = 0;
      hush();
      return;
    }
    if (phase !== 'play') return;
    if (frozen) {
      frozen = null;
      hush();
      return;
    }
    const nf = plan.freezes[fi];
    if (!nf) return seek(plan.duration);
    // Land 1.2 s before the highlight, or right on it when we're already closer than that.
    seek(nf.t - 1.2 > t ? nf.t - 1.2 : Math.max(t, nf.t - 0.02));
  }

  function exit(): void {
    if (show) return endShow();
    exporter.stop();
    partyMusic.stop();
    hush();
    hideBullet();
    active = false;
    controls.hide();
    d.views.officer.root.visible = false;
    d.onExit();
  }

  /** Plays a recording; on a co-op call, from bodycam `startCam` (your own). */
  function start(r: Recording, rv: Review, startCam = 0, quiet = false): void {
    runs++;
    partyMusic.stop();
    part = null;
    hideBullet();
    pendingImpact.length = 0;
    rec = r;
    camIdx = r.officers && startCam < r.officers.length ? startCam : 0;
    d.views.setTeammates(r.officers ?? [], r.officers ? camIdx : -1);
    review = rv;
    incident = incidentById(r.incidentId);
    const base = levelById(r.levelId);
    level = siteLevel(base, r.site ?? ((r.siteId && base.sites?.find((s) => s.id === r.siteId)) || null));
    d.views.setLevel(level);
    tools.setLevel(level);
    secTag = securityTag(r.site ?? base.sites?.find((s) => s.id === r.siteId), r.levelId ?? '');
    secShots = new Map();
    fallen = null;
    const car = r.officers ? undefined : level.props.find((x) => x.id === 'patrol');
    dash = car ? { x: car.pos.x, y: car.pos.y, z: car.pos.z, yaw: car.rotY ?? 0 } : null;
    angle = 'auto';
    ownCam = camIdx;
    seekId = 0;
    lastHostSeek = undefined;
    autoCam = !!r.officers && r.officers.length > 1;
    viewList = r.officers
      ? r.officers.length > 1
        ? [
            { id: 'auto', label: "Director's cut" },
            ...r.officers.map((n, i) => ({ id: String(i), label: `Bodycam ${i + 1}: ${n}` })),
          ]
        : []
      : dash
        ? [
            { id: 'auto', label: "Director's cut" },
            { id: 'body', label: 'Bodycam' },
            { id: 'dash', label: 'Dashcam' },
          ]
        : [];
    resetReactions();
    d.views.setSpeechScene(r.incidentId, r.seed);
    const looks = callLooks(incident, r.seed);
    tellSexes(incident, looks);
    const line = inPictureOrder(incident.civilians, looks.civilians, r.civilians);
    d.views.setCivilians(line.defs, line.looks);
    d.views.setExtras(r.extras?.map((x, i) => x.look ?? looks.extras[i]) ?? []);
    d.views.setDriverLook(looks.driver);
    // Lines heard in recent videos of this call are skipped where another fits (plan V4).
    const heard = r.officers?.length ? [] : heardFor(r.incidentId);
    plan = buildAdaptivePlan(r, rv, d.faceBlur() ? `${incident.intro} ${FACE_OBSCURED}` : incident.intro, {
      avoid: heard,
      level,
    });
    if (!quiet) rememberHeard(r.incidentId, plan);
    voices.load(r);
    controls.setTimeline(plan.duration, plan.markers, plan.chapters);
    phase = 'intro';
    phaseT = 0;
    t = 0;
    frozen = null;
    fi = vi = ei = di = 0;
    paused = false;
    captions = [];
    lastHit = -99;
    marks.in = marks.out = null;
    controls.setMarks(null, null);
    d.gore.reset();
    tools.reset();
    const f0 = r.frames[0];
    if (f0) rig.reset(camOf(f0));
    // A quiet start only sets the scene up for rendering a clip: no controls, no narration.
    active = !quiet;
    if (quiet) return;
    controls.show();
    narrate(plan.intro.text, true);
  }

  /** The clip loop's step: footage time moves on by `dt` at normal speed, with the sounds and flashes of its events. */
  function clipStep(dt: number): void {
    if (!rec) return;
    const t1 = Math.min(rec.duration, t + dt);
    applyUpTo(t1, true);
    const prevT = t;
    t = t1;
    const f = frameAt(rec.frames, t);
    if (f) rig.update(camOf(f), t - prevT, 1, rideOf(f, camOf(f)));
  }

  /**
   * Renders a stretch of the footage (call seconds `range.start` to `range.end`) off the plan's clock:
   * a title card, the footage at a steady 30 fps with the bodycam overlay and captions, then the end
   * card with the headline and grade. Frames are stamped by their index, so how long it takes to draw
   * never changes the result. Resolves with the file; rejects with an AbortError when cancelled.
   */
  /**
   * One frame of the footage as a picture, with the same title and headline bars a vertical clip
   * has: what the player gets when the video itself could not be made.
   */
  async function makeStill(at: number, format: ClipFormat = 'vertical'): Promise<Blob> {
    if (!rec || !plan || !review) throw new Error('No recording to picture.');
    const saved = { t, phase, phaseT, paused, wasActive: active };
    clipMode = true;
    setSilenced(true);
    try {
      seek(Math.max(0, Math.min(at, rec.duration)));
      render(1 / CLIP_FPS);
      const vertical = format === 'vertical';
      const size = vertical ? verticalSize(d.screen.height) : { w: d.screen.width, h: d.screen.height };
      const out = document.createElement('canvas');
      out.width = size.w;
      out.height = size.h;
      const ctx = out.getContext('2d');
      if (!ctx) throw new Error('This browser cannot draw the picture.');
      if (vertical)
        drawVertical(ctx, d.screen, { title: incident.title, footer: headlineFor(review).headline });
      else ctx.drawImage(d.screen, 0, 0);
      const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
      if (!blob) throw new Error('This browser could not save the picture.');
      return blob;
    } finally {
      clipMode = false;
      setSilenced(false);
      if (saved.wasActive) {
        if (saved.phase === 'play') seek(saved.t);
        else {
          phase = saved.phase;
          phaseT = saved.phaseT;
        }
        paused = saved.paused || saved.phase === 'play';
      }
    }
  }
  /** Counts `start` calls, so a clip in the making can tell a new video began. */
  let runs = 0;
  async function makeClip(range: { start: number; end: number }, o: ClipOptions = {}): Promise<ClipResult> {
    if (!rec || !plan || !review) throw new Error('No recording to clip.');
    const fps = o.fps ?? CLIP_FPS;
    const start = Math.max(0, Math.min(range.start, rec.duration));
    const end = Math.max(start + 1 / fps, Math.min(range.end, rec.duration));
    const vertical = o.format === 'vertical';
    let target: HTMLCanvasElement = d.screen;
    let vctx: CanvasRenderingContext2D | null = null;
    if (vertical) {
      const size = verticalSize(d.screen.height);
      target = document.createElement('canvas');
      target.width = size.w;
      target.height = size.h;
      vctx = target.getContext('2d');
      if (!vctx) throw new Error('This browser cannot draw a vertical clip.');
    }
    const enc = await createClipEncoder(target, fps);
    if (!enc) throw new Error('This browser cannot encode video.');
    const saved = { t, phase, phaseT, paused, wasActive: active };
    // A video started over this clip (the player pressed Watch while it was made) ends the clip.
    const mine = runs;
    const stopped = () => !!o.signal?.aborted || runs !== mine;
    const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const nTitle = Math.round(TITLE_S * fps);
    const nClip = Math.max(1, Math.round((end - start) * fps));
    const nEnd = Math.round(END_S * fps);
    const total = nTitle + nClip + nEnd;
    const blur = d.faceBlur();
    const headline = headlineFor(review);
    let idx = 0;
    const vText = { title: incident.title, footer: headline.headline };
    const push = async () => {
      if (stopped()) throw new DOMException('Clip cancelled', 'AbortError');
      if (vctx) drawVertical(vctx, d.screen, vText);
      await enc.frame(idx++);
      o.onProgress?.(idx / total);
      if (o.background) await nextPaint();
      else if (idx % 2 === 0) await yieldToUi();
      if (stopped()) throw new DOMException('Clip cancelled', 'AbortError');
    };
    clipMode = true;
    paused = false;
    setSilenced(true);
    hush();
    partyMusic.stop();
    const sound = (tape = enc.takesSound ? createClipTape(total / fps) : null);
    try {
      const clock = callClock(plan.clockJumps ?? [], start, plan.clock);
      for (let i = 0; i < nTitle; i++) {
        drawClipTitle(
          d.renderer.ctx,
          {
            title: incident.title,
            caption: incident.briefing.caption,
            ...(clock ? { clock } : {}),
            at: start,
            faceBlur: blur,
          },
          i / fps,
        );
        await push();
      }
      seek(start);
      if (tape) {
        await tape.to(idx / fps);
        tape.footage(true);
      }
      for (let i = 0; i < nClip; i++) {
        await clipFrame(idx / fps, stopped, () => {
          if (i > 0) clipStep(1 / fps);
          render(1 / fps);
        });
        await push();
      }
      clipQuiet();
      for (let i = 0; i < nEnd; i++) {
        drawClipEnd(
          d.renderer.ctx,
          { headline, grade: review.grade, score: review.score, outcome: review.outcome, faceBlur: blur },
          i / fps,
        );
        await push();
      }
      const { blob, ext } = await finishClip(enc);
      return { blob, ext, seconds: total / fps };
    } catch (e) {
      enc.cancel();
      throw e;
    } finally {
      dropTape(sound, runs === mine);
      clipMode = false;
      setSilenced(false);
      if (saved.wasActive && runs === mine) {
        if (saved.phase === 'play') seek(saved.t);
        else {
          phase = saved.phase;
          phaseT = saved.phaseT;
        }
        paused = saved.paused || saved.phase === 'play';
      }
    }
  }

  /**
   * The shift's best moments as one file: the three that end the shift, each after a short card, then the
   * awards card, in one file. Like a clip, it is drawn off the clock and frame by frame, so it is the
   * same however slow the device. The video is left on the last call (only the shift report is up).
   */
  async function makeReel(
    parts: readonly ReelPart[],
    awards: AwardsCardInfo,
    o: ClipOptions & { startCam?: number } = {},
  ): Promise<ClipResult> {
    if (!parts.length) throw new Error('No calls to put in the reel.');
    const fps = o.fps ?? CLIP_FPS;
    const vertical = o.format === 'vertical';
    let target: HTMLCanvasElement = d.screen;
    let vctx: CanvasRenderingContext2D | null = null;
    if (vertical) {
      const size = verticalSize(d.screen.height);
      target = document.createElement('canvas');
      target.width = size.w;
      target.height = size.h;
      vctx = target.getContext('2d');
      if (!vctx) throw new Error('This browser cannot draw a vertical clip.');
    }
    const enc = await createClipEncoder(target, fps);
    if (!enc) throw new Error('This browser cannot encode video.');
    const nCard = Math.round(REEL_CARD_S * fps);
    const nAwards = Math.round(REEL_AWARDS_S * fps);
    const lens = parts.map((p) => Math.max(1, Math.round(bestSeconds(p) * fps)));
    const total = lens.reduce((s, n) => s + n + nCard, nAwards);
    let idx = 0;
    let vText = { title: awards.title, footer: 'Paid Leave PD' };
    let mine = runs;
    const stopped = () => !!o.signal?.aborted || runs !== mine;
    const nextPaint = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
    const push = async () => {
      if (stopped()) throw new DOMException('Clip cancelled', 'AbortError');
      if (vctx) drawVertical(vctx, d.screen, vText);
      await enc.frame(idx++);
      o.onProgress?.(idx / total);
      if (o.background) await nextPaint();
      else if (idx % 2 === 0) await yieldToUi();
      if (stopped()) throw new DOMException('Clip cancelled', 'AbortError');
    };
    clipMode = true;
    setSilenced(true);
    hush();
    partyMusic.stop();
    const sound = (tape = enc.takesSound ? createClipTape(total / fps) : null);
    try {
      for (const [k, p] of parts.entries()) {
        openPart(p, o.startCam ?? 0);
        mine = runs;
        paused = false;
        const card = cardOf(parts, k);
        vText = { title: incident.title, footer: headlineFor(p.review).headline };
        for (let i = 0; i < nCard; i++) {
          drawReelCard(d.renderer.ctx, card, i / fps, REEL_CARD_S);
          await push();
        }
        seek(p.start);
        if (tape) {
          await tape.to(idx / fps);
          tape.footage(true);
        }
        for (let i = 0; i < lens[k]!; i++) {
          await clipFrame(idx / fps, stopped, () => {
            if (i > 0) clipStep(pace(t) / fps);
            render(1 / fps);
          });
          await push();
        }
        clipQuiet();
      }
      vText = { title: awards.title, footer: 'Paid Leave PD' };
      for (let i = 0; i < nAwards; i++) {
        drawAwardsCard(d.renderer.ctx, awards, i / fps, REEL_AWARDS_S);
        await push();
      }
      const { blob, ext } = await finishClip(enc);
      return { blob, ext, seconds: total / fps };
    } catch (e) {
      enc.cancel();
      throw e;
    } finally {
      dropTape(sound, runs === mine);
      clipMode = false;
      part = null;
      setSilenced(false);
      hideBullet();
      active = false;
    }
  }

  /** Sets the scene for one of the best moments; the footage waits behind its card. */
  function openPart(p: ReelPart, ownView: number): void {
    start(p.rec, p.review, p.cam ?? ownView, true);
    if (p.cam !== undefined) autoCam = false;
    part = p;
  }
  const cardOf = (parts: readonly ReelPart[], k: number) => ({
    n: k + 1,
    of: parts.length,
    title: incident.title,
    grade: parts[k]!.review.grade,
    label: parts[k]!.label,
  });
  /** Your three best moments, played as the shift ends. `done` is called once, however it ends. */
  function playBest(parts: readonly ReelPart[], ownView: number, done: () => void): void {
    if (!parts.length) return done();
    hush();
    showCam = ownView;
    openPart(parts[0]!, ownView);
    show = { parts, k: 0, el: 0, age: 0, done };
    active = true;
    controls.hide();
  }
  let showCam = 0;
  /** A key held over from the last call must not skip it. */
  const skipShow = () => show && show.age > 0.8 && endShow();
  function endShow(): void {
    const s = show;
    show = null;
    part = null;
    hideBullet();
    active = false;
    partyMusic.stop();
    hush();
    d.views.officer.root.visible = false;
    s?.done();
  }
  function tickShow(s: NonNullable<typeof show>, dt: number): void {
    const p = s.parts[s.k]!;
    s.age += dt;
    if (s.el < REEL_CARD_S) {
      s.el += dt;
      if (s.el >= REEL_CARD_S) seek(p.start);
      return;
    }
    clipStep(dt * pace(t));
    voices.update(t, !darkAt(p.rec.events, t), pace(t) === 1, false);
    if (t < Math.min(p.end, p.rec.duration) - 1e-6) return;
    hush();
    if (s.k + 1 >= s.parts.length) return endShow();
    s.k += 1;
    s.el = 0;
    openPart(s.parts[s.k]!, showCam);
    active = true;
  }

  /** Advances by real time `dt`. */
  // Broadcast only clocks and indices. Every player already has the incident log.
  function watchState(): WatchState {
    return {
      on: true,
      t,
      paused,
      seekId,
      directorCam: ownCam,
      phase: phase === 'dispatch' ? 'intro' : phase,
      dispatch: phase === 'dispatch',
      holdIndex: frozen ? fi - 1 : -1,
      elapsed: frozen?.el ?? (phase === 'play' ? 0 : phaseT),
    };
  }

  function followWatch(s: WatchState): void {
    if (!plan || !rec || !s.on || !Number.isFinite(s.t) || typeof s.paused !== 'boolean') return;
    const target = s.dispatch && plan.dispatch ? 'dispatch' : (s.phase ?? 'play');
    if (!['intro', 'dispatch', 'play', 'outro'].includes(target)) return;
    if (
      s.directorCam !== undefined &&
      Number.isInteger(s.directorCam) &&
      s.directorCam >= 0 &&
      s.directorCam < (rec.officers?.length ?? 0)
    )
      ownCam = s.directorCam;
    const elapsed = Number.isFinite(s.elapsed) ? Math.max(0, s.elapsed!) : 0;
    const scrub = lastHostSeek !== undefined && s.seekId !== lastHostSeek;
    lastHostSeek = s.seekId;
    const tolerance = s.paused || scrub || paused !== s.paused ? 0.000001 : 0.14;
    paused = s.paused;
    if (target !== 'play') {
      const changed = phase !== target;
      if (changed) {
        seek(target === 'outro' ? plan.duration : 0);
        phase = target;
      }
      if (changed || (s.elapsed !== undefined && Math.abs(phaseT - elapsed) > tolerance)) {
        phaseT = elapsed;
        if (target === 'dispatch') di = plan.dispatch!.lines.filter((l) => l.at < phaseT).length;
      }
      return;
    }
    const i = s.holdIndex ?? -1;
    const hold = Number.isInteger(i) && i >= 0 ? plan.freezes[i] : undefined;
    if (hold && Math.abs(hold.t - s.t) < 0.001) {
      const changed = frozen?.f !== hold;
      const rewind = hold.orbit && frozen && frozen.el - elapsed > Math.min(tolerance, 0.05);
      if (changed || rewind || phase !== 'play' || Math.abs(t - hold.t) > 0.000001) seek(hold.t, hold);
      const crossesCut = hold.orbit && frozen && frozen.el >= 1.5 !== elapsed >= 1.5;
      const maxDrift = hold.orbit ? Math.min(tolerance, 0.05) : tolerance;
      if (changed || !frozen || crossesCut || Math.abs(frozen.el - elapsed) > maxDrift) {
        fi = i + 1;
        frozen = { f: hold, el: Math.min(hold.hold, elapsed) };
        orbitT = hold.orbit ? frozen.el : 0;
        cutAt = -1;
        if (changed && !paused && elapsed < 0.2) narrate(hold.text, true);
      }
    } else if (phase !== 'play' || Math.abs(t - s.t) > tolerance || (s.holdIndex === -1 && frozen) || scrub) {
      seek(s.t);
    }
  }

  function tick(dt: number): void {
    if (!plan || !rec) return;
    if (show) return tickShow(show, dt);
    if (!paused) advance(dt);
    const on = active && !paused && phase === 'play' && !frozen && !darkAt(rec.events, t);
    const speed = speedAt(plan, t);
    voices.update(t, on, speed >= 1 && speed <= 1.5, performance.now() / 1000 < narrating);
  }

  function advance(dt: number): void {
    if (!plan || !rec) return;
    phaseT += dt;
    if (phase === 'intro') {
      if (phaseT >= plan.intro.hold) leaveIntro();
      return;
    }
    if (phase === 'dispatch') {
      const lines = plan.dispatch?.lines ?? [];
      while (di < lines.length && phaseT >= lines[di]!.at) {
        void say(lines[di++]!.text, 'dispatch', false, 1, undefined, 'dispatch');
      }
      if (phaseT >= (plan.dispatch?.hold ?? 0)) {
        phase = 'play';
        phaseT = 0;
      }
      return;
    }
    if (phase !== 'play') return;
    if (frozen) {
      frozen.el += dt;
      if (frozen.f.orbit) {
        const prev = orbitT;
        orbitT += dt;
        const h = frozen.f.hold,
          contact = LAUNCH + CONTACT * (h - LAUNCH);
        const crossed = (cue: number) => prev < cue && orbitT >= cue;
        if ((crossed(LAUNCH) || crossed(contact)) && bulletAt(frozen.f.orbit.shot, orbitT, h)) {
          if (crossed(LAUNCH)) sfx.whiz();
          if (crossed(contact)) sfx.thud();
        }
      }
      if (frozen.el >= frozen.f.hold) frozen = null;
      return;
    }
    if (pendingImpact.length) {
      for (const e of pendingImpact) impactEffects(e, true);
      pendingImpact.length = 0;
    }
    const skip = skipAt(plan, t);
    if (skip) return jumpCut(skip[1]);
    const speed = speedAt(plan, t);
    let t1 = Math.min(plan.duration, t + dt * speed);
    const nf = plan.freezes[fi];
    if (nf && t1 >= nf.t) t1 = nf.t;
    delayImpact = nf?.t === t1 ? delayedShot(nf, t1) : undefined;
    applyUpTo(t1, true);
    delayImpact = undefined;
    const prevT = t;
    t = t1;
    const f = frameAt(rec.frames, t);
    if (f) rig.update(camOf(f), t - prevT, 1, rideOf(f, camOf(f)));
    while (vi < plan.voiceovers.length && plan.voiceovers[vi]!.t <= t) narrate(plan.voiceovers[vi++]!.text);
    if (nf && t >= nf.t) {
      fi += 1;
      frozen = { f: nf, el: 0 };
      orbitT = 0;
      impactSteps = 0;
      narrate(nf.text, true);
    } else if (t >= plan.duration - 1e-6) {
      phase = 'outro';
      phaseT = 0;
      narrate(plan.outro.text, true);
    }
  }

  let camOff: CamOffLook | null = null;
  const joltQ = new THREE.Quaternion();
  const joltE = new THREE.Euler();
  const ears = new THREE.Vector3();
  const earsUp = new THREE.Vector3();
  const focus = Array.from({ length: BODY_SAMPLES.length * 2 + 1 }, () => new THREE.Vector3());

  function render(dt: number): void {
    if (!plan || !rec || !review) return;
    if (show && show.el < REEL_CARD_S) {
      drawReelCard(d.renderer.ctx, { ...cardOf(show.parts, show.k), skip: true }, show.el, REEL_CARD_S);
      return;
    }
    followCut();
    const cam = d.views.camera;
    const raw = frameAt(rec.frames, frozen?.f.orbit?.shot?.t ?? t);
    const reconstruction = phase === 'play' ? frozen?.f.orbit : undefined;
    const shot = reconstruction?.shot;
    const f = raw && shot ? shotFrame(raw) : raw;
    const flight = bulletAt(shot, orbitT, frozen?.f.hold ?? 0);
    const orbit = !!flight || (!!reconstruction && orbitT >= 1.5);
    hideBullet();
    const shooter = shot?.oi ? f?.others?.[shot.oi - 1] : f?.officer;
    const suspect = shot?.si ? f?.extras?.[shot.si - 1] : f?.driver;
    const origin = shot?.from ?? shooter?.pos;
    const impact = shot?.hit && 'p' in shot.hit ? shot.hit.p : suspect?.pos;
    let secOn = false;
    let lensFov: number | undefined;
    let rideFov = 0;
    const onDog = !reconstruction && phase === 'play' && dogActive();
    const mount = onDog && replayLens.place ? dogMount(rec.frames, t) : null;
    const dog = mount ?? (onDog && !replayLens.place ? dogShot(rec.frames, t) : null);
    const dashOn = !dog && !reconstruction && phase === 'play' && dashActive();
    const fo = f ? camOf(f) : null;
    const speed = pace(t);
    const live = phase === 'play' && !frozen && !paused;
    // While they flew, the footage is each one's own drone's.
    const drone =
      !reconstruction && !dog && !dashOn && phase === 'play' && fpvPilot(f?.fpv, camIdx)
        ? fpvOf(f?.fpv, camIdx)
        : undefined;
    const dark = !reconstruction && !dashOn && !dog && darkAt(rec.events, t);
    if (f && fo) {
      // The camera wasn't on anything: the official footage shows everyone as they are.
      d.views.setBig(false);
      d.views.wearer(reconstruction ? null : camIdx);
      d.views.applyFrame(f);
      if (live) raccoonChatter(f.critters, f.t, f.officer.pos);
      d.views.applySwarm(f, incident?.swarm?.targets ?? []);
      if (live) swarmSound.update(f, d.views.camera.position);
      d.views.sceneProps.apply(incident, rec.events, t);
      d.views.applyTeammates(f, true);
      const r = rig.update(fo, 0);
      if (fo.seated) rideFov = Math.round(r.fovKick * 10) / 10;
      cam.position.set(r.pos.x, r.pos.y, r.pos.z);
      cam.quaternion.set(...r.quat);
      const cu = camOffClockAt(rec.events, t);
      camOff = cu >= 0 && !dashOn && !dog ? camOffLook(cu) : null;
      if (camOff) cam.quaternion.multiply(joltQ.setFromEuler(joltE.set(camOff.pitch, 0, camOff.roll)));
      // The audio stays on the bodycam, even while the picture orbits.
      setListener(
        cam.position,
        ears.set(0, 0, -1).applyQuaternion(cam.quaternion),
        earsUp.set(0, 1, 0).applyQuaternion(cam.quaternion),
      );
      partyMusic.update(live && !dark ? musicPiece(level?.props) : undefined, f.pieces, cam.position);
      carSounds(f, !live || dark);
      if (live && !dark) pieceSounds.update(level?.props, f.pieces, f.t);
      if (live && !dark) {
        fireSound.update(f);
        fleetSound.update(f);
        fpvSound.update(f, drone && drone.phase !== 'open' ? camIdx : -1);
        bodyFalls.update(f);
      }
      tools.pose(fo, camIdx, t, r.bobX * 0.6, r.bobY, live ? dt * speed : 0);
      if (camOff) d.chest.camOff(camOff.lower, camOff.reach, camOff.press);
      const sec = !reconstruction && !dashOn && !dog && !drone && phase === 'play' ? secAt(f, fo) : null;
      const wide = orbit || dashOn || !!dog || !!sec || !!drone;
      const down = !fo.alive || !!fo.lying;
      if (replayLens.place) {
        fallen = down ? fallShot(fo.pos, fo.yaw) : null;
        lensFov = replayLens.place({
          cam,
          level,
          f,
          frames: rec.frames,
          camOf,
          t: shot?.t ?? t,
          screen: sec,
          dog: mount,
          dash: dashOn ? dash : null,
          drone,
          camOff,
          ...(flight ? { bullet: flight } : {}),
          orbit:
            !flight && orbit && origin && impact
              ? { origin, impact, u: (orbitT - 1.5) / Math.max(0.1, (frozen?.f.hold ?? 5.5) - 1.5) }
              : null,
        });
      } else {
        if (sec) {
          cam.position.copy(sec.pos);
          cam.lookAt(sec.look);
        }
        // The fall cam: the officer is down, so the bodycam lies on its side where they fell.
        if (!down) fallen = null;
        else fallen ??= fallShot(fo.pos, fo.yaw);
        if (fallen && !orbit && !dashOn && !dog && !sec) {
          cam.position.copy(fallen.pos);
          cam.quaternion.setFromEuler(fallen.rot);
        }
        if (!orbit && !dashOn && !dog && !sec) tumble.apply(cam, down ? fo.body : undefined, t);
        if (drone) {
          fpvCamera(cam, drone, t, 1, crewSpots(f));
        }
        if (dog && 'pitch' in dog) {
          cam.position.set(dog.x, dog.y, dog.z);
          cam.rotation.set(dog.pitch, dog.yaw, dog.roll, 'YXZ');
        }
        if (dashOn && dash) {
          // Fixed at the windshield, looking down the hood, wider than the bodycam.
          const sin = Math.sin(dash.yaw);
          const cos = Math.cos(dash.yaw);
          cam.position.set(dash.x + sin * 0.95, dash.y + 1.28, dash.z + cos * 0.95);
          cam.rotation.set(-0.03, dash.yaw + Math.PI, 0);
        }
        if (flight) {
          cam.position.copy(flight.eye);
          cam.lookAt(flight.look);
          lensFov = flight.fov;
        } else if (orbit && origin && impact) {
          const u = Math.min(1, (orbitT - 1.5) / Math.max(0.1, (frozen?.f.hold ?? 5.5) - 1.5));
          const ease = (1 - Math.cos(Math.PI * u)) / 2;
          const dx = origin.x - impact.x,
            dz = origin.z - impact.z;
          const cx = (origin.x + impact.x) / 2,
            cz = (origin.z + impact.z) / 2;
          const rad = Math.max(4.75, Math.hypot(dx, dz) * 0.85 + 1.4) - 0.54 * Math.sin(Math.PI * u);
          const ang = Math.atan2(dx, dz) - ((26 + 111 * ease) * Math.PI) / 180;
          const y = shooter?.pos.y ?? 0;
          cam.position.set(cx + Math.sin(ang) * rad, y + 1.86 + 0.86 * ease, cz + Math.cos(ang) * rad);
          cam.lookAt(cx, (origin.y + impact.y) / 2 - 0.28, cz);
        }
      }
      secOn = !!sec;
      d.views.applyFpv(f, drone && drone.phase !== 'open' ? camIdx : -1);
      const off = d.views.officer;
      off.root.visible = wide;
      if (dog) d.views.hideDog();
      if (wide) d.chest.set(0, 0, 0, 0, 0, fo.fl);
      const hose = wide ? undefined : f.fireCrew?.held?.find((h) => h.oi === camIdx);
      if (hose) d.chest.hose(hose, f.t);
      if (!wide && fo.bottle) d.chest.extinguisher({ on: false }, f.t);
      if (wide) {
        off.root.position.set(fo.pos.x, fo.pos.y + (fo.perch ?? 0), fo.pos.z);
        off.root.rotation.y = fo.yaw + Math.PI;
        d.views.drawOfficer(off, fo === f.officer ? 0 : 1 + (f.others?.indexOf(fo) ?? -1), fo, f, true);
      }
    }
    if (flight && f) {
      if (!bullet) {
        bullet = bulletProps();
        d.views.scene.add(bullet.root);
      }
      bullet.update(flight);
      bullet.root.visible = true;
    }
    d.views.level.strobe(t);
    // Apply the recorded shot to the posed body once. Keep other events from
    // this tick queued until playback resumes, including a fall or first aid.
    if (flight?.flight === 1 && shot) {
      const event = takeImpact(pendingImpact, shot, flight);
      if (event) impactEffects(event, true);
      // Show half a second of the game's blood and fabric effects in slow motion.
      const target = Math.floor(flight.after * 30);
      while (impactSteps < target) {
        d.gore.update(1 / 60);
        impactSteps++;
      }
    }
    d.gore.update(live ? dt * speed : 0);
    if (f)
      tools.update(
        f,
        camIdx,
        t,
        live ? dt * speed : 0,
        !orbit && !dashOn && !dog && !secOn && !drone && !fallen,
      );
    d.views.flashes.update(dt);
    const damage = damageAt();
    const i = frameIndex(rec.frames, t);
    // Turn speed (rad/s). Older stretches of a long recording keep fewer frames, so divide by the real gap.
    const fa = rec.frames[i]!;
    const fb = rec.frames[i - 1];
    const av = fb && fa.t > fb.t ? Math.abs(camOf(fa).yaw - camOf(fb).yaw) / (fa.t - fb.t) : 0;
    const fov =
      lensFov ?? (drone ? cam.fov || FPV_FOV : orbit ? 51 : dashOn || dog ? 100 : secOn ? 88 : 74 + rideFov);
    if (cam.fov !== fov) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    if (orbit && f && fo) {
      if (cutRoot !== d.views.level.root) {
        cutRoot = d.views.level.root;
        cutaway = createCutaway(cutRoot);
      }
      // Feet to head of both people, and the line between them.
      let n = 0;
      for (const p of [origin ?? fo.pos, impact ?? f.driver.pos])
        for (const [dx, y, dz] of BODY_SAMPLES) focus[n++]!.set(p.x + dx, y, p.z + dz);
      if (origin && impact)
        focus[n]!.set((origin.x + impact.x) / 2, (origin.y + impact.y) / 2, (origin.z + impact.z) / 2);
      if (flight) {
        cutaway.clear(cam.position, [flight.tip, flight.end]);
      } else if (replayLens.place || orbitT < cutAt || orbitT - cutAt >= CUTAWAY_EVERY) {
        cutAt = orbitT;
        cutaway.clear(cam.position, focus);
      } else cutaway.again();
    }
    d.renderer.render(
      d.views.scene,
      cam,
      {
        damage,
        angVel: av,
        rollShutter: 0,
        flash: flight
          ? flight.flight === 1
            ? 0.26 * Math.exp(-flight.after * 28)
            : 0.35 * Math.exp(-flight.flight * 35)
          : orbit
            ? 0
            : flash,
        recon: orbit && !flight,
        fade: camOff?.black || (dark && !secOn) ? 1 : 0,
        drops: d.gore.lens,
        smoke: smokeSeen(f, cam),
        muck: dashOn || dog || secOn || !rec ? null : muckAt(rec.events, camIdx, t),
        wet: dashOn || dog || secOn ? 0 : Math.max(0, 1 - Math.max(0, t - wetAt) / WET_S),
      },
      dt,
    );
    cutaway.restore();
    flash = Math.max(0, flash - dt * 10);
    /** Where to draw a ring on a suspect, or null when this camera has something in the way of them. */
    const spot = (part: SightTarget, si = 0): THREE.Vector3 | null => {
      const h = si ? d.views.extras[si - 1] : d.views.driver;
      const body = si ? f?.extras?.[si - 1] : f?.driver;
      if (!f || !h || !body || !cameraSees(level, f, cam.position, body, part)) return null;
      if (part === 'hand') return h.gun.getWorldPosition(new THREE.Vector3());
      if (part === 'head') return h.head.getWorldPosition(new THREE.Vector3());
      return h.pivots.spine!.localToWorld(new THREE.Vector3(0, 0.28, 0));
    };
    const officerChest = fo ? new THREE.Vector3(fo.pos.x, 1.3, fo.pos.z) : new THREE.Vector3();
    faceBlurred = drawVideoOverlay(d.renderer.ctx, {
      phase,
      phaseT,
      t,
      speed,
      paused,
      ...(jumped && t - jumped.at < 1.6 ? { jumped: jumped.by } : {}),
      frozen:
        reconstruction && !orbit && frozen
          ? { ...frozen.f, label: 'FIRST ROUND FIRED', target: null }
          : (frozen?.f ?? null),
      ...(drone ? { fpv: drone } : {}),
      frozenEl: frozen?.el ?? 0,
      ...(flight ? { bullet: flight } : {}),
      orbit,
      angle: (shotNow = dog ? 'dog' : dashOn ? 'dash' : secOn ? 'sec' : 'body'),
      ...(secOn && secTag ? { secTag } : {}),
      captions: reconstruction ? [] : captions,
      plan,
      suspect: (rec?.suspect ?? 'Driver').toUpperCase(),
      ...(rec.officers ? { unit: rec.officers[camIdx]?.toUpperCase() } : {}),
      review,
      recording: exporter.active,
      camera: cam,
      spot,
      officerChest,
      ...(camOff ? { camOff } : {}),
      dark: dark && !secOn,
      ...(dark ? { later: laterAt(rec.events, t) } : {}),
      faceBlur: d.faceBlur(),
      caption: incident.briefing.caption,
      ...(bare() ? { clip: true } : {}),
    });
    if (bare()) return;
    controls.update({
      phase,
      t,
      duration: plan.duration,
      paused,
      recording: exporter.active,
      canRecord: canExport(d.screen),
      views: viewList,
      view: rec.officers ? (autoCam ? 'auto' : String(camIdx)) : angle,
    });
  }

  return {
    start,
    makeClip,
    watchState,
    followWatch,
    /** Which camera the last frame came from (test hook). */
    shot: () => (shotNow === 'body' && fallen ? 'fall' : shotNow),
    makeReel,
    playBest,
    /** The shift's best moments are on (test hook too): which one, and how fast it plays right now. */
    showing: () => show && { k: show.k, of: show.parts.length, card: show.el < REEL_CARD_S, speed: pace(t) },
    makeStill,
    /** Shows or hides the player's buttons (hidden while a clip renders). */
    chrome: (on: boolean) => (on ? controls.show() : controls.hide()),
    tick,
    render,
    seek,
    /** Pauses or resumes the footage (watching together follows the host's). */
    setPaused: (p: boolean) => {
      paused = p;
    },
    next,
    exit,
    setCamera,
    setView,
    /** Upper bound on how long the video can take to reach the end card, in real seconds. */
    info: () => ({
      watchState: watchState(),
      phase,
      paused,
      cam: camIdx,
      autoCam,
      camCuts: plan?.camCuts?.[ownCam] ?? [],
      tools: tools.look(camIdx, t),
      cams: rec?.officers ?? [],
      highlight: plan?.highlights.find((h) => t >= h.t && t <= h.t + h.dur)?.label ?? null,
      angle,
      hasDash: !!dash,
      dashOn: dashActive(),
      t,
      duration: plan?.duration ?? 0,
      eventCount: rec?.events.length ?? 0,
      frozen: frozen?.f.label ?? null,
      damage: damageAt(),
      /** Whether the last drawn frame pixelated the driver's face. */
      faceBlurred,
      introText: plan?.intro.text ?? '',
      /** Recorded ragdoll pelvis at the current time (null while the driver is animated). */
      frameDriverPelvis: (() => {
        const r = rec && frameAt(rec.frames, t)?.driver.ragdoll;
        return r ? { x: r[6]!, y: r[7]!, z: r[8]! } : null;
      })(),
      nextFreeze: plan?.freezes[fi]?.t ?? null,
      maxRunSeconds: plan
        ? plan.intro.hold +
          (plan.dispatch?.hold ?? 0) +
          plan.freezes.reduce((s, f) => s + f.hold, 0) +
          plan.duration +
          slowExtra(plan)
        : 0,
    }),
  };
}
export type VideoPlayer = ReturnType<typeof createVideoPlayer>;
