import { holds } from './render/holds';
import { raccoonChatter, raccoonEvent } from './audio/raccoonSounds';
import { contextualAction } from './mic/conversation';
import { createVoiceWarmer } from './audio/predict';
import * as THREE from 'three';
import { fistLook } from './render/handPunch';
import {
  commandGesture,
  bandageLook,
  eventGesture,
  cuffLook,
  gestureDur,
  gestureLook,
  blendHands,
  petAt,
  HAND_OVER_S,
  IDLES,
  idleGesture,
  varied,
  type GestureId,
  type HandPose,
} from './render/gestures';
import {
  callLooks,
  inPictureOrder,
  navGrid,
  lineLabel,
  sceneDark,
  micLineEnabled,
  DT,
  emptyInput,
  isFinished,
  officerName,
  stripGhost,
  seatOf,
  seatYaw,
  shiftWorld,
  step,
  stepAll,
  stepShift,
  type Rookie,
  type Shift,
  type Frame,
  type PlayerInput,
  BANDAGE_S,
  cuffTantrum,
  driverSkeleton,
  type Officer,
  type World,
  type Look,
  suspectAt,
  walkerIndex,
  tripping,
  actRole,
  type ActRole,
  fpvOf,
  fpvPilot,
  muckAt,
} from '@ci/sim';
import type { Coop } from './net/coop';
import { eventsPast, sameScene } from './net/sameScene';

/** What he throws at the grill: a pale green nobody would put on a brisket. */
const POWDER = 0xa8f0c0;

/** Grunts, gasps and whimpers wait their turn: they never play on top of a spoken line. */
const quietVoice = (...a: Parameters<typeof sfx.voice>): void => {
  if (!sceneIsTalking()) sfx.voice(...a);
};
import { createVoiceCommands, type Heard } from './voiceCommands';
import { createMic } from './mic/mic';
import * as micStore from './mic/store';
import { actorReaction, resetReactions } from './audio/clips';
import { voicePick } from './audio/voicePick';
import { tellSexes } from './audio/voiceTone';
import { sceneSound } from './audio/sceneSound';
import { bodySlot, isPhoneVoice, speakerSlot, suspectSlot, type VocalReaction } from '@ci/shared';
import { createWheel } from './hud/wheel';
import { frameAt } from './video/frames';
import {
  levelGeometry,
  dressSite,
  siteLevel,
  surfaceAt,
  TOWN_SECRETS,
  wrapAngle,
  type SimEvent,
  type Vec3,
} from '@ci/shared';
import { createFixedLoop } from './loop';
import { W, H } from './render/renderer';
import { createCameraRig } from './camera/rig';
import { rideOf } from './camera/ride';
import { DEFAULT_HAND_LOOK } from './render/handSculpt';
import { createChestRig } from './render/viewmodel';
import { camOffClock, camOffLook, type CamOffLook } from './render/camOff';
import { createGore } from './render/gore';
import { createChestCues } from './chestCues';
import { toolSounds } from './audio/toolSounds';
import { createTaserScene } from './taserScene';
import { beamClearance, toolClearance } from './render/handClearance';
import { createSprayMist, mistFromEvent, puffFromEvent } from './render/sprayMist';
import { createInput, type InputPrefs } from './input';
import { resolveKeys } from './keys';
import { createBodyFalls } from './audio/bodyFalls';
import { fallSound } from './audio/fallSurface';
import { fistSound, punchedAt } from './audio/fistSound';
import { crashFelt, lastBreath, smallSound } from './audio/smallSounds';
import { holdAlarms, setListener, sfx, sting } from './audio/sfx';
import { createCarRadio } from './audio/carRadio';
import { createPieceMusic, musicPiece } from './audio/pieceMusic';
import { smokeSeen } from './render/smokeEye';
import { createFleetSound } from './audio/fleetSound';
import { createFpvSound } from './audio/fpvSound';
import { boomSound } from './audio/boomSound';
import { createSwarmSound } from './audio/swarmSound';
import { swarmOpen, swarmZoom, ZOOM_FOV } from './swarmCam';
import { swarmHud } from './hud/swarmHud';
import { fpvMarks, fpvMates } from './hud/fpvMarks';
import { crewSpots, fpvCamera } from './fpvCam';
import { createFireSound, WET_S, yellerName } from './audio/fireSound';
import { createPieceSounds } from './audio/pieceSounds';
import { occlusionAt, tickAcoustics } from './audio/acoustics';
import {
  cutSpeech,
  say,
  sayAside,
  sayOnCue,
  talkOver,
  sayMic,
  skipRadio,
  stopSpeech,
  type Spoken,
  type Voice,
  sceneIsTalking,
} from './audio/speech';
import type { Channel } from './audio/speechQueue';
import {
  CAPTION_TAIL,
  clipCaptionSeconds,
  estimateCaptionSeconds,
  speechSafetyCap,
} from './audio/captionTime';
import { voiceShiftLine } from './audio/shiftRadio';
import { carSounds } from './audio/carAudio';
import { drawPlayHud, type HudState } from './hud/hud';
import { solidsOf } from './render/ceilings';
import { bagShot } from './render/lights';
import { pelletShots } from './render/pellets';
import { HIT_MARK_S, type HitMark } from './hud/hitDir';
import { setTextScale } from './hud/scale';
import { createHints, type Hint, type HintStore } from './hud/hints';
import { fillKeys, SERGEANT, tutorialState } from './hud/tutorial';
import { facesOnScreen } from './hud/offFaces';
import { screenBox, useTarget, type Box, type UseTarget } from './hud/outline';
import { helpWaypoint, isLost, waypointFor, waypointScreen } from './hud/waypoint';
import { speakerName } from './hud/draw';
import type { Caption } from './hud/draw';
import type { GameRenderer } from './render/renderer';
import { createTumbleCam } from './render/tumbleCam';
import { sculptAhead } from './render/sculpt/ahead';
import { woundedBody, type WorldViews } from './views';
import { CAPTION_PX, GORE_AMOUNT, type Settings } from './settings';
import { frameOf, isOut, partnerEye, watchTarget } from './watch';

/** Recorded suspect voices (sfx/index.json): which ones play when a suspect is shot, or hit. */
/** The number after `kind` in an id like `medic:1`, or -1. */
const numbered = (id: string, kind: string): number =>
  id.startsWith(kind) ? Number(id.slice(kind.length)) : -1;
const SHOT_VOICES = ['shot_gasp', 'shot_cry', 'pain_deep_man', 'pain_high_voice'];
const HIT_VOICES = ['hit_grunt_light', 'hit_grunt_heavy', 'hit_yelp_sharp', 'punch_taken'];

export type PlayDeps = {
  views: WorldViews;
  renderer: GameRenderer;
  settings: Settings;
  screen: HTMLCanvasElement;
  /** What the player has already learned, for the key hints. */
  hints: HintStore;
  /** The ride-along is done (or skipped): a shift then starts without the full controls list. */
  rideAlongDone?: () => boolean;
  /** Whoever plays somebody else in a scene has that person's sleeves; null: the officer's own. */
  dressHands?: (look: ActRole['look'] | null) => void;
};

/** One live call: sim stepping, input, chest camera, sound, gore, HUD. */
export function createPlay(d: PlayDeps) {
  const wheel = createWheel();
  // `world` is declared below; the hooks read it lazily.
  // The resolved key map, rebuilt only when the saved choices change.
  let keysFrom: Settings['keys'] | null = null;
  let keyMap = resolveKeys({});
  const prefs = (): InputPrefs => {
    if (keysFrom !== d.settings.keys) {
      keysFrom = d.settings.keys;
      keyMap = resolveKeys(keysFrom);
    }
    return { keys: keyMap, invertY: d.settings.invertY, aimToggle: d.settings.aimToggle };
  };
  const input = createInput(
    d.screen,
    () => d.settings.sens,
    {
      wheel,
      world: () => world,
      smart: () => (world ? wheel.quick.take(world) : null),
      skip: () => skipDispatch(),
    },
    prefs,
  );
  /** The last thing voice control heard, and whether it became an order (shown for a moment). */
  let heard: (Heard & { ok: boolean }) | null = null;
  const voice = createVoiceCommands((h) => {
    const w = world;
    let ok = false;
    const a = world ? (contextualAction(world, h.text) ?? h.action) : h.action;
    if (a === 'answer') {
      input.answerRadio();
      ok = !!w;
    } else if (a && w && micLineEnabled(w, a)) {
      input.say(a, !net);
      ok = true;
    }
    heard = { ...h, ok };
  });
  /** Mic mode: hold the mic key and say the order; your own voice plays as the officer's line. */
  const warmSpeech = createVoiceWarmer();
  const mic = createMic({
    context: (text) => (world ? contextualAction(world, text) : null),
    session: () => world,
    enabled: () => d.settings.micMode && !net && !!world && world.officer.alive,
    key: () => keyMap.mic,
    blocked: () => input.paused || !world || !world.officer.alive,
    listener: () => d.settings.micListener,
    allowed: (a) => (a === 'answer' ? true : !!world && micLineEnabled(world, a)),
    label: (a) => (a === 'answer' ? 'Copy that' : world ? lineLabel(world, a) : a),
    act: (a, clip, text) => {
      heard = { text, action: a, at: performance.now(), ok: true };
      if (a === 'answer') return input.answerRadio();
      if (clip) micStore.stage(a, clip, text, performance.now());
      input.say(a, true);
    },
  });
  wheel.quick.onScrollHook = (dir) => mic.scroll(dir);
  const hints = createHints(d.hints);
  /** Seconds on foot far from the call (the never-stuck marker). */
  let lostFor = 0;
  let hint: Hint | null = null;
  let target: UseTarget | null = null;
  const rig = createCameraRig();
  const ndc = new THREE.Vector3();
  /** A world point on the screen (the HUD canvas is W x H), or null behind the camera. */
  const project = (p: Vec3) => {
    ndc.set(p.x, p.y, p.z).project(d.views.camera);
    return ndc.z > 1 ? null : { x: (ndc.x * 0.5 + 0.5) * W, y: (0.5 - ndc.y * 0.5) * H };
  };
  const chest = createChestRig(d.views.camera);
  const tasers = createTaserScene(d.views, chest);
  const mist = createSprayMist(d.views.scene, d.views.camera);
  const cues = createChestCues(chest);
  /** The tool each partner held last frame, to hear them draw and holster. */
  let mateTool: number[] = [];
  const gore = createGore(
    d.views.scene,
    () => GORE_AMOUNT[d.settings.gore],
    () => d.views.level.root,
    () => (world ? levelGeometry(world.level).colliders : []),
    () => d.views.camera.position,
    () => (world ? solidsOf(world.level) : []),
  );
  let world: World | null = null;
  let seen = 0;
  let helpAutoHide = true;
  let captions: Caption[] = [];
  /** When each timed line started, in call seconds: every player on a call logs the same list. */
  const spokenLog: { t: number; text: string }[] = [];
  const reactLog: { t: number; text: string }[] = [];
  let damage = 0;
  /** Where recent hits on this officer came from (the red which-side arcs). */
  let hitMarks: HitMark[] = [];
  let flash = 0;
  /** When somebody last cried out landing on a car. */
  let lastOof = -9;
  let testInput: Partial<PlayerInput> = {};
  /** Tests and films: what each officer on a call does this step, instead of the keyboard. */
  let crewInput: ((w: World, oi: number) => Partial<PlayerInput>) | null = null;
  /** Test only (proof pictures): the sim stops moving on its own; `advance` still steps it. */
  let frozen = false;
  // Road-rage horns: when each angry car is done (world seconds), so its honks play as one long lean.
  const rageUntil = new Map<string, number>();
  let stepPhase = 0;
  /** The car's heading last frame, to turn the view with it while you drive. */
  let lastCarYaw = 0;
  /** Set on a co-op call: the server steps the world, this side only sends inputs. */
  let net: Coop | null = null;
  /** Set on a Patrol Shift: the shift steps whichever world you are in (patrol or a call). */
  let shift: Shift | null = null;
  /** The last call world of the shift (the ride-along's review is that call's). */
  let lastCall: World | null = null;
  /** Test only: a bot plays instead of the keyboard (the first-hour run); time then moves only by `advance`. */
  let autopilot: Rookie | null = null;
  /** Shift radio lines already voiced. */
  let radioSeen = 0;
  /** The patrol car's radio station (plan S6): ads are read by the narrator, captioned as the station. */
  const partyMusic = createPieceMusic();
  const pieceSounds = createPieceSounds();
  const fireSound = createFireSound();
  const fleetSound = createFleetSound();
  const fpvSound = createFpvSound();
  const swarmSound = createSwarmSound();
  let fpvWas = false;
  const bodyFalls = createBodyFalls(fallSound(() => world?.level));
  /** When the fire department last hosed our own lens. */
  let wetAt = -99;
  const carRadio = createCarRadio((text) => caption('KPLD 88.1', text, say(text, 'narrator', false)));
  /** How many of the shift's calls had been accepted at the last frame (for the sting). */
  let acceptedSeen = 0;
  /** Events already handled, per world (the patrol world waits while a call runs). */
  const seenIn = new WeakMap<World, number>();

  /** Moves the view to the shift's current world when a call starts or ends. */
  function follow(): void {
    if (!shift) return;
    const w = shiftWorld(shift);
    if (w === world) return;
    if (shift.call === w) lastCall = w;
    if (world) seenIn.set(world, seen);
    // Each world keeps its own clock: move captions still on screen onto the new one.
    const shiftBy = w.t - (world?.t ?? 0);
    captions = captions.map((c) => ({
      ...c,
      until: c.until + shiftBy,
      ...(c.from !== undefined && c.spoken !== undefined
        ? { from: c.from + shiftBy, spoken: c.spoken + shiftBy }
        : {}),
    }));
    world = w;
    rageUntil.clear();
    fistAt = null;
    shoveAt = -1;
    yankAt = -1;
    forgetHands();
    watching = -1;
    micStore.newCall();
    // A new call plays from its first event; a patrol world we haven't drawn yet (a resync) from now.
    seen = seenIn.get(w) ?? (w === shift.patrol ? w.events.length : eventsPast(w, !!net));
    d.views.setLevel(w.level);
    dress(w);
    // Anything built ahead that this call did not use goes.
    d.views.dropPrewarmed();
    warmQueue = [];
    shapeQueue = [];
    bigQueue = [];
    warming = undefined;
    warmNext = true;
    gore.reset();
    cues.reset();
    mateTool = [];
    tasers.reset();
    mist.clear();
  }
  /** Calls whose people have been built ahead, and the looks still to build (one a frame). */
  let warming: object | undefined;
  let shaded = false;
  let warmQueue: Look[] = [];
  /** Everyone on that call, the suspect too: their bodies are sculpted a part a frame before anybody is put together. */
  let shapeQueue: Look[] = [];
  /** On the way to a call with powder: whose big heads to build once the people are. */
  let bigQueue: Look[] = [];
  /** How hard the powder is working on screen (eases in and out), and when it landed. */
  let trip = 0;
  /**
   * While the unit drives to a call, builds that call's people one per frame and its walking map,
   * so arriving has almost nothing left to do (arriving used to freeze the game for a moment).
   */
  function prewarmCall(): void {
    if (!shift || shift.call) return;
    const c = shift.calls.find((x) => x.state === 'enRoute');
    // Free diverted calls before their spares fill the next call's slots.
    if (c !== warming) {
      if (warming) d.views.dropPrewarmed();
      warming = c;
      warmQueue = [];
      shapeQueue = [];
      bigQueue = [];
      shaded = false;
      if (!c) return;
      const inc = shift.opts.incidents.find((i) => i.id === c.incidentId);
      if (inc) {
        const looks = callLooks(inc, c.seed);
        warmQueue = [
          ...(inc.civilians ?? []).flatMap((def, i) => looks.civilians[i] ?? def.look ?? []),
          ...looks.extras.flatMap((l) => l ?? []),
        ];
        shapeQueue = [looks.driver, ...warmQueue];
        // Work from opposite ends. Preserve the main thread fallback in Unity.
        sculptAhead([...shapeQueue].reverse());
        bigQueue = inc.trip ? [looks.driver, ...warmQueue] : [];
        const site = c.site ?? shift.level.sites?.find((x) => x.id === c.siteId);
        if (site) navGrid(siteLevel(shift.level, dressSite(shift.level, site, inc)));
      }
    }
    if (shapeQueue.length) {
      if (!d.views.prewarmShapes(shapeQueue)) shapeQueue = [];
      return;
    }
    if (warmQueue.length) {
      if (d.views.prewarmBody(warmQueue)) return;
      warmQueue = [];
    }
    if (bigQueue.length) {
      if (d.views.prewarmBig(bigQueue)) return;
      bigQueue = [];
    }
    // Everybody is there: their shaders (and the dog's, whose model loads late) are built on the side,
    // while there is still a drive ahead.
    if (c && !shaded) {
      shaded = true;
      void d.renderer.prewarm(d.views.scene, d.views.camera);
    }
  }
  /** Set when the world on show changes: the next frame builds its shaders before it draws. */
  let warmNext = false;
  /** Everyone on the call dressed as this run rolled them. */
  let inCostume = false;
  /** Gives every bystander their own body, in the order the world has them; again when somebody joins late. */
  let linedUp: { w: World; n: number; key: string } | undefined;
  function lineUp(w: World): void {
    if (linedUp?.w === w && linedUp.n === w.civilians.length) return;
    const key = `${w.incident.id}:${w.seed}:${w.civilians.map((c) => c.id).join()}`;
    const same = linedUp?.key === key;
    linedUp = { w, n: w.civilians.length, key };
    if (same) return;
    const line = inPictureOrder(w.incident.civilians, callLooks(w.incident, w.seed).civilians, w.civilians);
    d.views.setCivilians(line.defs, line.looks);
  }
  function dress(w: World): void {
    const costume = w.act && net ? (actRole(w, net.me)?.look ?? null) : null;
    if (costume || inCostume) {
      const { skin } = costume ?? DEFAULT_HAND_LOOK;
      chest.setHandLook(costume ? { skin, glove: skin, guard: skin } : DEFAULT_HAND_LOOK);
      d.dressHands?.(costume);
      inCostume = !!costume;
    }
    resetReactions();
    d.views.setSpeechScene(w.incident.id, w.seed);
    const looks = callLooks(w.incident, w.seed);
    tellSexes(w.incident, looks);
    linedUp = undefined;
    lineUp(w);
    d.views.setExtras(looks.extras);
    // Plan 13 wildcard: the tough guy fights shirtless (the top in his own skin colour).
    const tough = w.wildcard?.id === 'tough' && !w.incident.roles.driver.look;
    d.views.setDriverLook(
      tough ? { ...looks.driver, outfit: 'tee', top: looks.driver.skin, hat: undefined } : looks.driver,
    );
  }
  /** Plan 13 wildcard: the backup gun shows as a bulge at his right ankle once the tell starts. */
  const bulge = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.13, 0.07),
    new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 }),
  );
  bulge.visible = false;
  d.views.scene.add(bulge);
  // Plan 13 step 12: the bat he keeps looking at (runsForWeapon).
  const bat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.04, 0.85, 8),
    new THREE.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.7 }),
  );
  bat.rotation.z = Math.PI / 2;
  bat.visible = false;
  d.views.scene.add(bat);
  // Plan 13 step 11: things to swing in the horde arena, on the floor and in hand.
  const propMat = {
    bottle: new THREE.MeshStandardMaterial({ color: 0x2f7a3a, roughness: 0.3, metalness: 0.1 }),
    chair: new THREE.MeshStandardMaterial({ color: 0x7a4e2a, roughness: 0.8 }),
    cue: new THREE.MeshStandardMaterial({ color: 0xc8a060, roughness: 0.5 }),
  };
  const propGeo = {
    bottle: new THREE.CylinderGeometry(0.035, 0.045, 0.3, 8),
    chair: new THREE.BoxGeometry(0.42, 0.85, 0.42),
    cue: new THREE.CylinderGeometry(0.012, 0.02, 1.4, 6),
  };
  const propMeshes = new Map<string, THREE.Mesh>();
  const heldProp = new THREE.Group();
  heldProp.visible = false;
  d.views.camera.add(heldProp);
  let heldKind = '';
  function showProps(w: World): void {
    const props = w.horde?.props ?? [];
    for (const p of props) {
      let m = propMeshes.get(p.id);
      if (!m || m.userData.kind !== p.kind) {
        if (m) d.views.scene.remove(m);
        m = new THREE.Mesh(propGeo[p.kind], propMat[p.kind]);
        m.userData.kind = p.kind;
        propMeshes.set(p.id, m);
        d.views.scene.add(m);
      }
      m.visible = !p.gone;
      const lift = p.kind === 'chair' ? 0.42 : p.kind === 'cue' ? 0.02 : 0.15;
      m.position.set(p.pos.x, lift, p.pos.z);
      m.rotation.set(p.kind === 'cue' ? Math.PI / 2 : 0, Number(p.id.slice(1)) * 1.3, 0);
    }
    const own = w.officers[net ? net.me : 0] ?? w.officer;
    const held = own.carry ? props.find((p) => p.id === own.carry!.id) : undefined;
    heldProp.visible = !!held && own.weapon === 0;
    if (!held) return;
    if (heldKind !== held.kind) {
      heldProp.clear();
      const m = new THREE.Mesh(propGeo[held.kind], propMat[held.kind]);
      if (held.kind === 'chair') m.scale.setScalar(0.6);
      heldProp.add(m);
      heldKind = held.kind;
    }
    // Swung like the hook: follows the punch path, held out to the right otherwise.
    const f = fistAt ? fistLook(w.t - fistAt.t, fistAt.hand) : null;
    if (f?.visible) {
      heldProp.position.set(f.x, f.y + 0.12, f.z);
      heldProp.rotation.set(-0.6, f.ry, f.rz);
    } else {
      heldProp.position.set(0.3, -0.28, -0.5);
      heldProp.rotation.set(-0.5, 0, -0.3);
    }
  }
  function showBulge(w: World): void {
    const wc = w.wildcard;
    bat.visible = !!wc && wc.id === 'runsForWeapon' && !!wc.at && !wc.taken;
    if (bat.visible) bat.position.set(wc!.at!.x, 0.04, wc!.at!.z);
    bulge.visible = !!wc && wc.id === 'secondGun' && wc.tellAt >= 0 && wc.firedAt < 0 && !w.driver.ragdoll;
    if (!bulge.visible) return;
    const k = driverSkeleton(w);
    const a = k.kneeR.p;
    const f = k.footR.p;
    bulge.position.set(a.x + (f.x - a.x) * 0.7, a.y + (f.y - a.y) * 0.7, a.z + (f.z - a.z) * 0.7);
    bulge.rotation.y = w.driver.yaw;
  }
  function stepOnce(inp: PlayerInput): void {
    if (autopilot && !net) inp = autopilot.input(shift, shift ? shiftWorld(shift) : world!);
    if (shift) {
      stepShift(shift, [inp]);
      follow();
    } else if (world && crewInput) {
      const w = world;
      const ask = crewInput;
      stepAll(
        w,
        w.officers.map((_o, oi) => ({ ...emptyInput(w, oi), ...ask(w, oi) })),
      );
    } else if (world) step(world, inp);
  }

  const loop = createFixedLoop(() => {
    if (!world) return;
    if (net) {
      // Server ticks play out at this steady pace (the jitter buffer), not as they land.
      net.pump();
      // Paused on a co-op call: the call goes on, so stand still rather than keep walking.
      net.sendInput(input.paused ? emptyInput(world, net.me) : { ...input.build(), ...testInput });
      return;
    }
    if (input.paused || autopilot) return;
    stepOnce({ ...input.build(), ...testInput });
  });

  /** Whose event this is: true for yours (another player's, or the AI backup officer's, is false). */
  /** Plan 13: our own last punch (wind-up time and hand) and shove, for the chest camera. */
  let fistAt: { t: number; hand: 'L' | 'R' } | null = null;
  let shoveAt = -1;
  /** The fight for the gun (Dec 18): when he last yanked it and which way. */
  let yankAt = -1;
  let yankSide = 1;
  /** Plan 13 step 5: the arm gesture playing now (`t` sim time it started). */
  let gest: { id: GestureId; t: number } | null = null;
  /** The hands on screen, and those that were when the move changed: one runs over into the next. */
  let handsOn: HandPose[] = [];
  /** Where the K9's head is this frame, for the hand that pets him. */
  const crownAt = new THREE.Vector3();
  let handsFrom: { hands: HandPose[]; t: number } | null = null;
  let handsDoing = '';
  /** When the hands last did anything, for the small habits of standing about. */
  let handsBusyAt = 0;
  let gunSeen = false;
  /** Proof pictures: hold one gesture at fraction `k`. */
  let gestureHold: { id: GestureId; k: number } | null = null;
  const forgetHands = () => {
    gest = handsFrom = null;
    handsOn = [];
    handsDoing = '';
    handsBusyAt = 0;
  };
  /** Nobody is talking, running or fighting: a moment to look at a watch. */
  const peaceful = (w: World) =>
    !w.officer.wound &&
    !gore.aiding() &&
    !isFinished(w) &&
    !captions.some((c) => c.until > w.t) &&
    ['in_car', 'standing', 'kneeling', 'prone', 'down', 'cuffed'].includes(w.driver.state);
  const startGesture = (id: GestureId, t: number) => {
    // A move under half done is finished first (a habit gives way to anything).
    if (gest && !IDLES.includes(gest.id) && t - gest.t < gestureDur(gest.id) * 0.5) return;
    gest = { id: varied(id, t), t };
  };
  const mine = (e: SimEvent) => (e.oi ?? 0) === (net ? net.me : 0);
  const mateName = (e: SimEvent) => {
    const o = world?.officers[e.oi ?? 0];
    return o ? officerName(o, e.oi ?? 0) : 'Officer';
  };
  const matePos = (w: World, e: SimEvent): Vec3 => {
    const o = w.officers[e.oi ?? 0] ?? w.officer;
    return { ...o.pos, y: 1.3 };
  };
  /** A teammate's event: heard where they are, captioned with their name. */
  function onMateEvent(w: World, e: SimEvent): void {
    // Their arms, and whose lips move.
    d.views.officerAct(e);
    const at = matePos(w, e);
    const dist = Math.hypot(at.x - w.officer.pos.x, at.z - w.officer.pos.z);
    const vol = Math.min(1, 8 / Math.max(8, dist));
    switch (e.type) {
      case 'cmd':
      case 'ask':
      case 'speak':
        // Unit 14 is his own man with his own voice; a friend's officer sounds like any officer.
        if (e.type === 'speak' && w.officers[e.oi ?? 0]?.ai)
          caption(
            mateName(e).toUpperCase(),
            e.text,
            voiced(e, 'civilian', vol, at, false, undefined, 'unit14'),
            'voice',
          );
        else caption(mateName(e).toUpperCase(), e.text, voiced(e, 'officer', vol, at), 'voice');
        break;
      case 'shot': {
        const mz = d.views.teammates[e.oi ?? 0]?.tools.tip() ?? new THREE.Vector3(at.x, at.y, at.z);
        d.views.flashes.flash(mz, 1, e);
        sfx.shot(mz);
        if (e.gun) sfx.boom(mz);
        if (e.hit?.kind === 'driver') {
          sfx.thud(e.hit.p);
          // A body already dead (or killed by this very shot, whose groan is the 'down' event) stays quiet.
          if (hurt(w, e).hp > 0)
            reaction(
              w,
              e,
              'yelp',
              (pick) =>
                sfx.voice(SHOT_VOICES, e.hit?.kind === 'driver' ? e.hit.p : undefined, 0.95, 0.1, pick),
              false,
            );
        }
        wound(e);
        d.views.jolt(e);
        for (const p of pelletShots(e)) wound(p);
        break;
      }
      case 'taser':
        sfx.taser(at);
        tasers.fired(w, e);
        break;
      case 'beanbag':
        d.views.flashes.flash(new THREE.Vector3(at.x, at.y, at.z), 0);
        sfx.shot(at);
        if (e.hit) sfx.thud(e.b);
        break;
      case 'spray':
        sfx.spray(at);
        mistFromEvent(mist, new THREE.Vector3(at.x, at.y, at.z), e, w.equipment.pepper);
        break;
      case 'extinguisher':
        if (e.phase === 'puff') {
          sfx.extinguisher(at);
          puffFromEvent(mist, new THREE.Vector3(at.x, at.y, at.z), e);
        }
        break;
      case 'officerHit':
        if (e.by === 'fist') sfx.punch(at);
        else sfx.thud(at);
        sfx.voice(['officer_hurt'], at, 0.9, 0.1);
        break;
      case 'reload':
      case 'dryFire':
        break; // too quiet to hear across the scene
      case 'secret':
        voiceSecret(w, e.id, e.who, e.text, { name: mateName(e).toUpperCase(), vol, at });
        break;
      default:
        onEvent(w, e);
    }
  }
  // Everything `onMateEvent` has its own case for (smallSounds.test.ts holds the two together).
  const OWN = new Set([
    'cmd',
    'ask',
    'shot',
    'taser',
    'beanbag',
    'spray',
    'extinguisher',
    'officerHit',
    'reload',
    'dryFire',
    'speak',
    'secret',
  ]);

  /**
   * A town secret going off: the caption shows the whole line; only the words (not the *sounds*) are voiced,
   * from the secret's spot, or from the officer when the officer says it. `mate` names a teammate who found it.
   */
  function voiceSecret(
    w: World,
    id: string,
    who: string,
    text: string,
    mate?: { name: string; vol: number; at: Vec3 },
  ) {
    const s = TOWN_SECRETS.find((x) => x.id === id);
    const spot = s?.at ? { x: s.at.x, y: 1.4, z: s.at.z } : undefined;
    const words = text
      .replace(/\*[^*]*\*/g, ' ')
      .replace(/\.{3}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (/HORN/.test(text)) sfx.horn(mate?.at);
    const mine = who === 'YOU';
    const dist = spot ? Math.hypot(spot.x - w.officer.pos.x, spot.z - w.officer.pos.z) : 0;
    const vol = mate ? mate.vol : mine ? 1 : Math.min(1, 6 / Math.max(6, dist));
    const spoken: Promise<Spoken | null> | Spoken = /[a-z]/i.test(words)
      ? say(words, mine ? 'officer' : 'civilian', false, vol, mine ? mate?.at : spot)
      : { seconds: Math.max(2.5, text.length * 0.06), ended: null };
    caption(mine && mate ? mate.name : who, text, spoken);
  }

  /** Space: the radio line being read out (and any waiting behind it) is cut off and its strip goes away. */
  /** The gesture hands this frame: cuffing follows the sim's progress, the rest their own clocks. */
  function handsNow(w: World, own: Pick<Officer, 'alive' | 'seated' | 'weapon' | 'pos' | 'vel'>): HandPose[] {
    const armed = own.weapon !== 0;
    if (gestureHold) return gestureLook(gestureHold.id, 0, { armed, k: gestureHold.k });
    let next: HandPose[] = [];
    let doing = '';
    const bandage = w.officer.wound?.bandage ?? 0;
    if (gest && (w.t - gest.t > gestureDur(gest.id) || w.t < gest.t)) gest = null;
    if (!own.alive || own.seated) gest = null;
    const hauling =
      own.alive && !own.seated ? holds.haul?.(w.officers.indexOf(w.officer), d.views.camera) : null;
    if (w.officer.cuffProg > 0) {
      next =
        holds.hands?.(w.officers.indexOf(w.officer), d.views.camera) ?? cuffLook(w.officer.cuffProg, w.t);
      doing = 'cuff';
    } else if (hauling) {
      next = armed ? hauling.filter((h) => h.side === 'L') : hauling;
      doing = 'haul';
    } else if (bandage > 0) {
      next = bandageLook(bandage / BANDAGE_S, w.t);
      doing = 'bandage';
    } else if (gest) {
      next = gestureLook(gest.id, w.t - gest.t, { armed, seed: gest.t });
      const crown = gest.id === 'pet' && d.views.dogCrown(crownAt);
      if (crown) next = petAt(next, w.t - gest.t, d.views.camera.worldToLocal(crown));
      doing = `${gest.id}@${gest.t}`;
    }
    // Standing about with nothing in hand: now and then a look at the watch, a tug at a glove.
    const still = !armed && own.alive && !own.seated && Math.hypot(own.vel.x, own.vel.z) < 0.2;
    if (doing || !still || w.t < handsBusyAt) handsBusyAt = w.t;
    else {
      const idle = idleGesture(w.t - handsBusyAt, handsBusyAt);
      if (idle && peaceful(w)) gest = { id: idle, t: w.t };
      else if (idle) handsBusyAt = w.t;
    }
    if (doing !== handsDoing) {
      handsFrom = handsOn.length ? { hands: handsOn, t: w.t } : null;
      handsDoing = doing;
    }
    if (handsFrom) {
      // Somebody about to be cuffed can be right in front of the lens: hands are out of his face at once.
      const k =
        (w.t - handsFrom.t) / ((doing === 'cuff' && holds.hands) || doing === 'haul' ? 0.07 : HAND_OVER_S);
      if (k >= 1 || k < 0 || !own.alive) handsFrom = null;
      else next = blendHands(handsFrom.hands, next, k);
    }
    handsOn = next;
    return next;
  }

  function skipDispatch(): boolean {
    const w = world;
    if (!w) return false;
    const live = captions.filter((c) => c.who === 'DISPATCH' && c.until > w.t);
    if (!live.length) return false;
    skipRadio();
    for (const c of live) c.until = w.t;
    return true;
  }

  /**
   * Says a line from the sim. The sim has already decided when it starts and how long it lasts
   * (`dur`), so it plays now; an event from an older recording without a length takes its turn in
   * the queue the old way.
   */
  const voiced = (
    e: Extract<SimEvent, { type: 'cmd' | 'ask' | 'speak' | 'radio' }>,
    voice: Voice,
    volume = 1,
    from?: Vec3,
    urgent = false,
    /** Dispatch only: the line was talked over and starts again now. */
    again?: (s: Spoken) => void,
    /** Whose voice, when the event alone doesn't say. */
    as?: string,
  ): Promise<Spoken | null> | Spoken => {
    const slot =
      voice === 'officer'
        ? undefined
        : (as ?? speakerSlot(world?.incident.id ?? '', e, world?.driver.personality?.id));
    // What was said is the sim's schedule, the same on every player's computer. A radio line that
    // waits its turn below counts too: whether it waits depends on this computer's own sound.
    if (e.dur !== undefined) {
      spokenLog.push({ t: Math.round(e.t * 1000) / 1000, text: e.text });
      if (spokenLog.length > 400) spokenLog.shift();
    }
    // Dispatch always takes a turn in the queue: at once when nobody is talking, and again when talked over.
    if (e.dur === undefined || voice === 'dispatch' || (e.type === 'radio' && sceneIsTalking()))
      return say(e.text, voice, urgent, volume, from, slot, again);
    if (e.type === 'speak' && e.over) talkOver();
    const checkin = e.type === 'ask' ? e.id.startsWith('check:') : e.type === 'speak' && !!e.checkin;
    return sayOnCue(
      e.text,
      voice,
      e.dur,
      volume,
      from,
      e.rate ?? 1,
      slot,
      checkin,
      e.type === 'ask' || (e.type === 'cmd' && e.group === 'talk'),
      undefined,
      e,
    );
  };
  /** The caption of the line being said on each channel, so a cut-off can end it mid-sentence. */
  const saying: Partial<Record<Channel, { c: Caption; from: number; full: string; slot?: string }>> = {};

  /** Someone cut in: the voice stops and the caption breaks off where the speaker had got to. */
  function cutOff(w: World, channel: Channel): void {
    cutSpeech(channel);
    const s = saying[channel];
    if (!s || s.c.until <= w.t) return;
    // A mood tag in front ("(won't look at you) ") is not spoken: it stays whole, the words are cut.
    const tag = /^\([^)]*\)\s*/.exec(s.full)?.[0] ?? '';
    const words = s.full.slice(tag.length).split(' ');
    const part = Math.min(1, (w.t - s.from) / Math.max(0.5, s.c.until - CAPTION_TAIL - s.from));
    const kept = words.slice(0, Math.max(1, Math.floor(words.length * part)));
    if (kept.length < words.length) s.c.text = `${tag}${kept.join(' ').replace(/[.,!?]+$/, '')}\u2014`;
    s.c.until = w.t + 0.5;
    // What is left is shown whole, and the voice stopped here.
    delete s.c.from;
    delete s.c.spoken;
    delete saying[channel];
  }

  /** Shows a caption when its line starts playing, for as long as it is spoken; a dropped line shows none. */
  const caption = (
    who: string,
    text: string,
    queued: Promise<Spoken | null> | Spoken,
    channel?: Channel,
    /** The speaker's voice slot, so their own pain can cut the line off. */
    slot?: string,
  ) => {
    // A timed line starts this instant: no waiting a turn of the event loop for its caption.
    if (!(queued instanceof Promise)) return showCaption(who, text, queued, channel, slot);
    void queued.then((spoken) => {
      if (spoken) showCaption(who, text, spoken, channel, slot);
    });
  };
  const showCaption = (who: string, text: string, spoken: Spoken, channel?: Channel, slot?: string) => {
    if (!world) return;
    const w = world;
    const c: Caption = { who, text, until: w.t + estimateCaptionSeconds(text) };
    if (channel) saying[channel] = { c, from: w.t, full: text, ...(slot ? { slot } : {}) };
    if (spoken.seconds !== null) {
      c.until = w.t + clipCaptionSeconds(spoken.seconds);
      // A line the game timed: the caption follows its voice.
      if (channel) {
        c.from = w.t;
        c.spoken = w.t + spoken.seconds;
      }
    } else if (spoken.ended) {
      const start = w.t;
      const cap = start + speechSafetyCap(text);
      c.until = cap;
      void spoken.ended.then(() => {
        if (world === w) c.until = Math.min(cap, w.t + CAPTION_TAIL);
      });
    }
    captions.push(c);
    if (captions.length > 3) captions.shift();
  };

  /** Dispatch on the radio. Talked over, the line comes again later and its caption with it. */
  function dispatchSays(e: Extract<SimEvent, { type: 'speak' | 'radio' }>, urgent = false): void {
    const again = (s: Spoken) => {
      captions = captions.filter((c) => c.who !== 'DISPATCH' || c.text !== e.text);
      showCaption('DISPATCH', e.text, s, 'radio');
    };
    caption('DISPATCH', e.text, voiced(e, 'dispatch', 1, undefined, urgent, again), 'radio');
  }

  /** Where the suspect an event is about stands (an extra's when it is tagged with one). */
  const suspectOf = (w: World, e: SimEvent) => (e.si ? (suspectAt(w, e.si) ?? w.driver) : w.driver);
  /** Who an event hurts: for a shot, the person it hit (not the one who fired). */
  const hurtSi = (e: SimEvent) => (e.type === 'shot' && e.hit?.kind === 'driver' ? (e.hit.si ?? e.si) : e.si);
  const hurt = (w: World, e: SimEvent) => {
    const si = hurtSi(e);
    return si ? (suspectAt(w, si) ?? w.driver) : w.driver;
  };
  const driverAt = (w: World, e: SimEvent): Vec3 => ({ ...suspectOf(w, e).pos, y: 0.9 });
  /** Where a punch comes from: nowhere for your own arm. */
  const swungFrom = (w: World, e: Extract<SimEvent, { type: 'punch' }>): Vec3 | undefined => {
    const p =
      e.by === 'officer'
        ? mine(e)
          ? undefined
          : w.officers[e.oi ?? 0]
        : ((e.from && w.civilians.find((x) => x.id === e.from)) ?? suspectOf(w, e));
    return p ? { ...p.pos, y: p.pos.y + 1.2 } : undefined;
  };
  /** An event's wounds and blood, on the body they belong to. */
  const wound = (e: SimEvent) => {
    const h = woundedBody(e, d.views);
    if (h) gore.applyEvent(e, h);
  };
  // A cast suspect may use only their own reaction. Keep the original sound for uncast slots.
  function reaction(w: World, e: SimEvent, cue: VocalReaction, legacy: (pick: number) => void, quiet = true) {
    if (quiet && sceneIsTalking()) return;
    const slot = suspectSlot(w.incident.id, hurtSi(e), w.driver.personality?.id);
    // Pain cuts their own words off: a line and a scream from one mouth never play together.
    const s = saying.voice;
    if (!quiet && s?.slot === slot && s.c.until > w.t) cutOff(w, 'voice');
    // Heard from where they are: softer far off (a scream carries further than talk), dull through a wall.
    const at = { ...hurt(w, e).pos, y: 0.9 };
    const far = Math.hypot(at.x - w.officer.pos.x, at.z - w.officer.pos.z);
    const occ = occlusionAt(`reaction:${slot}`, at.x, at.y, at.z);
    const vol = 0.9 * Math.min(1, 10 / Math.max(10, far)) * occ.gain;
    if (!actorReaction(slot, cue, at, vol, occ.cutoff)) legacy(voicePick(bodySlot(slot)));
  }
  const camJolt = new THREE.Quaternion();
  /** How far the camera has gone over onto the ground (0 standing, 1 lying), where it rests and how far it rolls. */
  let fallK = 0;
  const tumble = createTumbleCam();
  /** Out for the call: whose bodycam you watch (-1: your own), and a click asking for the next one. */
  let watching = -1;
  let watchStep = 0;
  window.addEventListener('mousedown', (e) => {
    if (watching >= 0 && e.button === 0) watchStep = 1;
  });
  const DOWN_CAM_Y = 0.3;
  const DOWN_CAM_ROLL = 1.25;
  const camEuler = new THREE.Euler();
  const fwd = new THREE.Vector3();
  const up = new THREE.Vector3();

  function onEvent(w: World, e: SimEvent): void {
    // Plan 13 step 13: partners' bodies punch, shove and reach from the same events.
    d.views.officerAct(e);
    // Plan 13: our own hands doing the job the event says (trunk, strip, pat-down...).
    if (mine(e)) {
      const g = eventGesture(e);
      if (g) startGesture(g, e.t);
    }
    if (e.type === 'officerUp' && e.by === (net ? net.me : 0) && !e.backup && !e.self)
      startGesture('revive', e.t);
    fireSound.event(e, w.officer.pos, w.incident.id);
    fleetSound.event(e, mine(e));
    fpvSound.event(e, net ? net.me : 0);
    swarmSound.event(e);
    boomSound(e);
    smallSound(e, mine(e) ? undefined : matePos(w, e));
    switch (e.type) {
      case 'soaked':
        if (e.man === undefined && mine(e)) wetAt = e.t;
        break;
      case 'emsShock':
        // Your hand was on him.
        if (e.got.includes(`officer:${net ? net.me : 0}`))
          input.kick(0.08 * d.settings.camFx, (Math.random() - 0.5) * 0.16 * d.settings.camFx);
        break;
      case 'emsBoom': {
        // Felt from a street away.
        const far = Math.hypot(e.at.x - w.officer.pos.x, e.at.z - w.officer.pos.z);
        const k = Math.max(0, 1 - far / 45) * d.settings.camFx;
        if (k > 0) input.kick(0.07 * k, (Math.random() - 0.5) * 0.12 * k);
        break;
      }
      case 'hose':
        // It has you: the view goes with it.
        if (mine(e) && (e.phase === 'drag' || e.phase === 'flung'))
          input.kick(0.09 * d.settings.camFx, (Math.random() - 0.5) * 0.2 * d.settings.camFx);
        break;
      case 'yell':
        // A word or two of it at a time, and never over what somebody in the call is saying.
        if (
          e.words &&
          !captions.length &&
          Math.hypot(e.at.x - w.officer.pos.x, e.at.z - w.officer.pos.z) < 25
        )
          captions.push({ who: yellerName(e.man), text: e.words, until: e.t + e.dur + 0.3 });
        break;
      case 'radio':
        // Dispatch said this on the drive over.
        if (e.heard) break;
        if (e.from) {
          const heard = voiced(e, 'civilian');
          // Key up when the voice starts, which may be after somebody has finished talking.
          const key = (s: Spoken | null) => s && sfx.radio(Math.min(6, s.seconds ?? 1.2));
          if (heard instanceof Promise) void heard.then(key);
          else key(heard);
          caption(e.from, e.text, heard, 'voice');
        } else {
          // The caption of the line it breaks off goes with it.
          if (e.urgent) cutOff(w, 'radio');
          dispatchSays(e, e.urgent || /shots? fired|officer down/i.test(e.text));
        }
        break;
      case 'cutOff':
        cutOff(w, e.radio ? 'radio' : 'voice');
        break;
      case 'react': {
        // Mid-question reactions are visual. Let the officer finish speaking.
        const cop = e.who === 'officer';
        const from = !cop ? suspectOf(w, e).pos : mine(e) ? undefined : matePos(w, e);
        const dd = from ? Math.hypot(from.x - w.officer.pos.x, from.z - w.officer.pos.z) : 0;
        if (cop)
          sayAside(
            e.text,
            cop ? 'officer' : 'driver',
            Math.min(1, 6 / Math.max(6, dd)),
            from,
            speakerSlot(w.incident.id, e, w.driver.personality?.id),
          );
        reactLog.push({ t: Math.round(e.t * 1000) / 1000, text: e.text });
        if (reactLog.length > 100) reactLog.shift();
        const label = w.incident.roles.driver.label;
        const who = !cop
          ? speakerName('driver', undefined, label)
          : mine(e)
            ? 'YOU'
            : mateName(e).toUpperCase();
        captions.push({ who, text: e.text, until: w.t + e.dur + 0.4 });
        if (captions.length > 3) captions.shift();
        break;
      }
      case 'tutorial': {
        const text = fillKeys(e.text, keyMap);
        caption(SERGEANT, text, say(text, 'dispatch', false, 1, undefined, 'dozer'));
        break;
      }
      case 'cmd': {
        const g = mine(e) ? (e.group === 'radio' ? 'radio' : commandGesture(e.id)) : null;
        if (g) startGesture(g, e.t);
        // Only the repeated, louder (all-caps) order may cut in on someone else's line.
        // Dispatch stops reading out a plate when there is shooting.
        if (e.id === 'shotsFired') cutOff(w, 'radio');
        const own = mine(e) ? micStore.claim(e.id, e.t, performance.now()) : null;
        const clip = own ? sayMic(e.text, own.clip) : null;
        if (clip) {
          caption('YOU', e.text, { seconds: clip.seconds, ended: null }, 'voice');
          break;
        }
        caption('YOU', e.text, voiced(e, 'officer', 1, undefined, e.text === e.text.toUpperCase()), 'voice');
        break;
      }
      case 'ask':
        if (e.spoken) {
          micStore.claim('ask:' + e.id, e.t, performance.now());
          break;
        }
        caption('YOU', e.text, voiced(e, 'officer'), 'voice');
        break;
      case 'speak': {
        if (e.who === 'dispatch') {
          dispatchSays(e);
          break;
        }
        const civ = e.who === 'civilian' ? w.civilians.find((c) => c.id === e.civ) : undefined;
        const medic =
          e.who === 'medic'
            ? (w.ems?.medics.find((m) => !m.gone && !m.down) ?? w.ems?.medics.find((m) => !m.gone))
            : undefined;
        // The dead don't talk: a line that was already on its way when they went down is dropped.
        if ((e.who === 'driver' && suspectOf(w, e).hp <= 0) || (civ && civ.hp <= 0)) break;
        const phone = e.who === 'civilian' && isPhoneVoice(e.civ);
        const from =
          e.who === 'driver' ? suspectOf(w, e).pos : phone ? w.driver.pos : (civ?.pos ?? medic?.pos);
        let spoken: Promise<Spoken | null> | Spoken;
        let voice: Voice;
        if (from) {
          const dd = Math.hypot(from.x - w.officer.pos.x, from.z - w.officer.pos.z);
          voice = medic ? 'medic' : civ || phone ? 'civilian' : 'driver';
          spoken = voiced(e, voice, Math.min(1, 6 / Math.max(6, dd)), from);
        } else {
          voice = e.who === 'medic' || e.who === 'civilian' || e.who === 'driver' ? e.who : 'officer';
          spoken = voiced(e, voice);
        }
        const label = e.si ? suspectOf(w, e).extra?.label : w.incident.roles.driver.label;
        caption(
          speakerName(e.who, phone ? 'On the phone' : civ?.name, label),
          e.tag ? `(${e.tag}) ${e.text}` : e.text,
          spoken,
          'voice',
          e.who === 'driver' ? suspectSlot(w.incident.id, e.si, w.driver.personality?.id) : undefined,
        );
        break;
      }
      case 'secret':
        voiceSecret(w, e.id, e.who, e.text);
        break;
      case 'mood':
        // The officer's read of the person: a caption only, so a line being spoken never drops it.
        // Not in the middle of a written scene, where it reads as a line of the officer's own.
        if (!e.si && !(w.scene && w.scene.on >= 0) && !captions.some((c) => c.text === e.text))
          caption('YOU', e.text, { seconds: 3.2, ended: null });
        if (e.why === 'gun')
          reaction(w, e, 'gasp', (p) =>
            quietVoice(['fear_gasp', 'fear_nervous_laugh'], driverAt(w, e), 0.8, 0.3, p),
          );
        break;
      case 'stab':
        if (e.hit) sfx.thud();
        else sfx.whiz();
        break;
      case 'brawlHit': {
        const c = e.id === 'driver' ? w.driver : w.civilians.find((x) => x.id === e.id);
        if (c) sfx.punch({ ...c.pos, y: 1.5 });
        d.views.jolt(e);
        break;
      }
      case 'civilianHit': {
        const c = w.civilians.find((x) => x.id === e.id) ?? w.walkers[walkerIndex(e.id)];
        // Bystanders have words for it. Everybody else screams.
        const p =
          c && 'state' in c
            ? undefined
            : (c ??
              w.ems?.medics[numbered(e.id, 'medic:')] ??
              (e.weapon === 'pistol' ? w.fireCrew?.men[numbered(e.id, 'fire:')] : undefined) ??
              (e.id === 'k9:handler' ? w.k9?.handler : undefined));
        const who = c ?? p;
        if (!who) break;
        const at = { ...who.pos, y: 1 };
        if (e.weapon !== 'spray' && e.weapon !== 'taser') sfx.thud(at);
        if (e.dead) lastBreath(at, voicePick(e.id));
        else if (p) sfx.voice(SHOT_VOICES, at, 0.95, 0.1, voicePick(e.id));
        break;
      }
      case 'shot':
        if (e.by === 'officer') {
          d.views.flashes.flash(chest.muzzleWorld(), 0, e);
          chest.shot(w.officer.pos.y);
          sfx.shot();
          flash = 1;
          if (e.gun) {
            // A bigger bang and a bigger shove than the pistol's; the shotgun's is the biggest.
            sfx.boom();
            const k = e.gun === 'shotgun' ? 1 : 0.6;
            input.kick((0.07 + Math.random() * 0.03) * k, (Math.random() - 0.5) * 0.05 * k);
          } else input.kick(0.032 + Math.random() * 0.018, (Math.random() - 0.5) * 0.024);
        } else {
          // Whoever fired it: the first suspect or one of the others.
          const mz = (d.views.extras[(e.si ?? 0) - 1] ?? d.views.driver).tools.tip();
          d.views.flashes.flash(mz, 1, e);
          sfx.shot(mz);
          if (e.gun) sfx.boom(mz);
          flash = Math.max(flash, 0.4);
          if (e.hit?.kind !== 'officer') {
            sfx.whiz();
            chest.rattle(0.6);
          }
        }
        if (e.hit?.kind === 'driver') {
          sfx.thud(e.hit.p);
          // A body already dead (or killed by this very shot, whose groan is the 'down' event) stays quiet.
          if (hurt(w, e).hp > 0)
            reaction(
              w,
              e,
              'yelp',
              (pick) =>
                sfx.voice(SHOT_VOICES, e.hit?.kind === 'driver' ? e.hit.p : undefined, 0.95, 0.1, pick),
              false,
            );
        }
        if (e.by === 'officer' && e.hit && e.hit.kind !== 'officer') {
          // Hit feel: a landed shot gets a crack, a brighter flash and a small extra camera kick.
          // (Render side only: the sim never pauses, so co-op stays in sync.)
          sfx.hitConfirm();
          flash = 1.3;
          input.kick(0.012 * d.settings.camFx, (Math.random() - 0.5) * 0.02 * d.settings.camFx);
        }
        wound(e);
        d.views.jolt(e);
        for (const p of pelletShots(e)) wound(p);
        break;
      case 'taser':
        sfx.taser();
        tasers.fired(w, e);
        break;
      case 'beanbag':
        d.views.flashes.flash(chest.muzzleWorld(), 0, bagShot(e));
        sfx.shot();
        if (e.hit) sfx.thud(e.b);
        flash = 0.6;
        input.kick(0.05 + Math.random() * 0.02, (Math.random() - 0.5) * 0.03);
        break;
      case 'carGlass':
        sfx.carGlass(e.p);
        gore.applyEvent(e, d.views.driver);
        break;
      case 'limbOff':
        sfx.thud(e.pos);
        break;
      case 'trip': {
        const at = new THREE.Vector3(e.at.x, e.at.y, e.at.z);
        if (e.phase === 'hit') {
          sfx.powder();
          if (mine(e)) input.kick(0.05 * d.settings.camFx, 0.04 * d.settings.camFx);
        } else if (e.to) {
          sfx.tell(e.at);
          const to = new THREE.Vector3(e.to.x, e.to.y, e.to.z).sub(at);
          mist.fired(at, at, to, to.length() + 0.25, 0.2, POWDER);
        }
        break;
      }
      case 'spray':
        sfx.spray();
        chest.sprayPressed();
        mistFromEvent(mist, chest.muzzleWorld(), e, w.equipment.pepper);
        break;
      case 'extinguisher':
        if (e.phase === 'puff') {
          sfx.extinguisher();
          puffFromEvent(mist, chest.muzzleWorld(), e);
        } else if (e.phase === 'take') sfx.thud(w.officer.pos);
        break;
      case 'officerHit':
        damage = 1;
        if (e.at) hitMarks.push({ x: e.at.x, z: e.at.z, age: 0 });
        chest.rattle(1);
        // Polish: being tased flinches harder and blows the picture out for a moment (a blur-ish flash).
        if (e.by === 'taser') {
          flash = 1.6;
          chest.rattle(1);
        }
        if (e.by === 'fist') sfx.punch();
        else sfx.thud();
        // Shot by your own partner: your recorded "you shot me!" line (Eric's Dec 13 session) instead of a grunt.
        if (e.ff === undefined || !sfx.voice(['partner_shot_me'], undefined, 0.95, 0.1))
          sfx.voice(['officer_hurt'], undefined, 0.9, 0.1);
        // The hit shake is a comfort setting; the hit itself still shows.
        input.kick(
          (0.05 + Math.random() * 0.07) * d.settings.camFx,
          (Math.random() - 0.5) * 0.2 * d.settings.camFx,
        );
        break;
      case 'k9': {
        const dog = w.k9 ? { ...w.k9.dog.pos, y: 0.5 } : undefined;
        if (e.result === 'alert' || e.result === 'bark') quietVoice(['dog_bark'], dog, 0.9, 0.2);
        else if (e.result === 'grab') quietVoice(['dog_growl'], dog, 1, 0.1);
        else if (e.result === 'arrived' || e.result === 'sent') quietVoice(['dog_bark'], dog, 0.9, 0.3);
        break;
      }
      case 'shooter':
        if (e.phase === 'surrender')
          reaction(w, e, 'gasp', (p) =>
            quietVoice(['surrender_wail', 'surrender_sob'], driverAt(w, e), 0.9, 0.1, p),
          );
        else if (e.phase === 'flee')
          reaction(w, e, 'gasp', (p) =>
            quietVoice(['fear_squeal', 'fear_gasp'], driverAt(w, e), 0.9, 0.1, p),
          );
        break;
      // Raccoons: each event is heard and seen the same for everybody; only the one bitten feels it.
      case 'critterHit':
      case 'k9Hit':
        raccoonEvent(e);
        d.views.animalHit(e);
        gore.applyEvent(e, d.views.driver);
        if (mine(e) && e.by !== 'car' && !(e.type === 'k9Hit' && e.from === 'driver')) sfx.hitConfirm();
        break;
      case 'swarmHit':
        d.views.animalHit(e);
        if (mine(e)) sfx.hitConfirm();
        break;
      case 'swarmBoom': {
        d.views.animalHit(e);
        // The whole roof feels a close one.
        const far = Math.hypot(e.at.x - w.officer.pos.x, e.at.y - 1, e.at.z - w.officer.pos.z);
        const k = Math.max(0, 1 - far / 26) * (e.what === 'scrap' ? 0.3 : 1) * d.settings.camFx;
        if (k > 0) input.kick(0.035 * k, (Math.random() - 0.5) * 0.06 * k);
        break;
      }
      case 'swarmHurt':
        if (!mine(e)) break;
        damage = 0.8;
        hitMarks.push({ x: e.at.x, z: e.at.z, age: 0 });
        chest.rattle(1);
        sfx.voice(['officer_hurt'], undefined, 0.8, 0.8);
        break;
      case 'critterFood':
      case 'critterWave':
        raccoonEvent(e);
        break;
      case 'critterOn':
        if (!mine(e)) break;
        chest.rattle(1);
        sfx.voice(['officer_hurt'], undefined, 0.9, 0.8);
        break;
      case 'critterOff':
        // Your arm goes out for it; the one it was on feels it go.
        if (mine(e)) shoveAt = e.t;
        if (e.who === (net ? net.me : 0)) chest.rattle(0.8);
        break;
      case 'splat':
        if (!mine(e)) break;
        chest.rattle(0.6);
        sfx.voice(['officer_hurt'], undefined, 0.9, 0.8);
        break;
      case 'wiped':
        if (mine(e)) shoveAt = e.t;
        if (e.who === (net ? net.me : 0)) chest.rattle(0.4);
        sfx.squish(w.officers[e.who]?.pos ?? w.officer.pos);
        break;
      case 'heave':
        if (mine(e)) shoveAt = e.t;
        break;
      case 'critterBite':
        raccoonEvent(e);
        if (!mine(e)) break;
        damage = 0.7;
        hitMarks.push({ x: e.at.x, z: e.at.z, age: 0 });
        chest.rattle(0.5);
        sfx.voice(['officer_hurt'], undefined, 0.8, 0.8);
        input.kick(0.03 * d.settings.camFx, (Math.random() - 0.5) * 0.08 * d.settings.camFx);
        break;
      case 'camOff':
        sfx.camOff();
        break;
      case 'scene':
        if (e.cue === 'place' && e.yaw !== undefined) input.face(e.yaw);
        sceneSound(e, driverAt(w, e));
        break;
      case 'punch':
        // Plan 13: our own hook is drawn from the chest camera; a fist that lands is heard, and felt.
        if (e.by === 'officer' && mine(e) && e.phase === 'windup') fistAt = { t: e.t, hand: e.hand };
        if (e.by !== 'officer' && e.phase === 'windup')
          reaction(w, e, 'gasp', (p) => quietVoice(['punch_effort'], driverAt(w, e), 0.9, 0, p));
        fistSound(e, swungFrom(w, e), punchedAt(w, e, suspectOf(w, e).pos));
        d.views.jolt(e);
        if (e.phase === 'land' && e.hit && e.by === 'officer') {
          if (mine(e)) {
            const side = e.hand === 'L' ? -1 : 1;
            input.kick(0.03 * d.settings.camFx, side * 0.045 * d.settings.camFx);
            chest.rattle(0.55);
          }
          // Only the suspect grunts here: a bystander has words for it (`civSay`), and it isn't his face.
          if (e.target === 'driver' && suspectOf(w, e).hp > 0)
            reaction(w, e, 'yelp', (p) => quietVoice(HIT_VOICES, driverAt(w, e), 0.9, 0.05, p));
        }
        break;
      case 'hordeSpawn': {
        // Plan 13: a cleared body comes back as a new rioter, wounds and all mended.
        const h = d.views.bodyHit({
          kind: 'civilian',
          id: e.id,
          zone: 'torso',
          part: 0,
          local: { x: 0, y: 0, z: 0 },
          p: { x: 0, y: 0, z: 0 },
          n: { x: 0, y: 1, z: 0 },
        });
        if (h) gore.mend(h);
        break;
      }
      case 'hordeShot': {
        const c = w.civilians.find((x) => x.id === e.id);
        const at = c ? { x: c.pos.x, y: 1.4, z: c.pos.z } : undefined;
        sfx.shot(at);
        if (!e.hit) sfx.whiz();
        break;
      }
      case 'tell': {
        // Plan 16 N3: the warning before a danger. (The suspect's fist already has its own grunt.)
        if (!('who' in e) || (e.who === 'driver' && e.kind === 'swing')) break;
        const c = e.who === 'civilian' ? w.civilians.find((x) => x.id === e.civ) : undefined;
        sfx.tell(c ? { x: c.pos.x, y: 1.2, z: c.pos.z } : e.who === 'driver' ? driverAt(w, e) : undefined);
        break;
      }
      case 'grab':
        // The fight for the gun (Dec 18): every yank wrenches the view, a shot in the scuffle is
        // deafening, and winning or losing lands with a thud.
        if (!mine(e)) break;
        if (e.phase === 'yank') {
          yankAt = e.t;
          yankSide = Math.random() < 0.5 ? -1 : 1;
          sfx.thud();
          chest.rattle(0.6);
          input.kick(0.02 * d.settings.camFx, yankSide * 0.06 * d.settings.camFx);
        } else if (e.phase === 'bang') {
          const at = {
            x: w.officer.pos.x + (e.dir?.x ?? 0) * 0.6,
            y: 0.4,
            z: w.officer.pos.z + (e.dir?.z ?? 0) * 0.6,
          };
          d.views.flashes.flash(chest.muzzleWorld(), 0, e.dir && { dir: e.dir, t: e.t });
          chest.shot(w.officer.pos.y);
          sfx.shot();
          sfx.thud(at);
          flash = 1.4;
          chest.rattle(1);
          input.kick(0.06 * d.settings.camFx, (Math.random() - 0.5) * 0.1 * d.settings.camFx);
        } else if (e.phase === 'win' || e.phase === 'lose' || e.phase === 'freed') {
          sfx.thud();
          input.kick(0.04 * d.settings.camFx, 0);
        }
        break;
      case 'pulled': {
        // Hauling a man out of a fight: your own arm goes out for him, and you hear him come.
        if (mine(e)) {
          if (!holds.haul) shoveAt = e.t;
          input.kick(0.03 * d.settings.camFx, 0);
        }
        sfx.thud(w.civilians.find((c) => c.id === e.id)?.pos ?? w.driver.pos);
        break;
      }
      case 'shove':
        if (mine(e)) shoveAt = e.t;
        if (e.hit) {
          sfx.thud(driverAt(w, e));
          if (suspectOf(w, e).hp > 0)
            reaction(w, e, 'yelp', (p) => quietVoice(HIT_VOICES, driverAt(w, e), 0.9, 0.05, p));
        }
        break;
      case 'streetCuffs':
        sfx.cuff({ ...e.at, y: 1 });
        break;
      case 'cuffed':
        sfx.cuff(driverAt(w, e));
        if (suspectOf(w, e).hp > 0)
          reaction(w, e, 'gasp', (p) =>
            quietVoice(
              cuffTantrum(w) ? ['cuffed_spin_wheee', 'cuffed_tantrum'] : ['cuffed_sigh'],
              driverAt(w, e),
              0.9,
              0.4,
              p,
            ),
          );
        break;
      case 'reload':
        sfx.reload();
        break;
      case 'dryFire':
        sfx.click();
        chest.dryFire();
        if (w.officer.weapon === 3) chest.sprayPressed();
        break;
      case 'takedown':
        sfx.thud(driverAt(w, e));
        if (suspectOf(w, e).hp > 0)
          reaction(w, e, 'gasp', (p) =>
            quietVoice(e.ok ? ['winded_gasp'] : ['resist_grunt'], driverAt(w, e), 0.9, 0.1, p),
          );
        break;
      case 'tased':
        // A dead body twitches on the wire but makes no sound (ChatGPT's bug list, Dec 19).
        if (hurt(w, e).hp > 0)
          reaction(w, e, 'scream', (p) => sfx.tasedScream(driverAt(w, e), undefined, p), false);
        break;
      case 'door': {
        const dr = w.level.doors?.find((x) => x.id === e.id);
        if (dr) {
          const at = { ...dr.hinge, y: 1 };
          if (e.how === 'kick') sfx.kick(at);
          else if (e.how === 'slam' || e.how === 'wedge' || e.how === 'creak') sfx.stickyDoor(at, e.how);
          else sfx.door(at, dr.kind ?? 'door', e.open, e.how === 'peek');
          const o = w.officer;
          if (
            mine(e) &&
            Math.hypot(at.x - o.pos.x, at.z - o.pos.z) < 3 &&
            e.how !== 'peek' &&
            e.how !== 'slam' &&
            e.how !== 'creak'
          )
            startGesture(
              e.how === 'kick' || e.how === 'wedge' ? 'kick' : e.open ? 'doorPush' : 'doorPull',
              e.t,
            );
        }
        break;
      }
      case 'doorLocked': {
        const dr = w.level.doors?.find((x) => x.id === e.id);
        sfx.locked(dr ? { ...dr.hinge, y: 1 } : undefined);
        break;
      }
      case 'carEnter':
      case 'carExit':
        sfx.door(mine(e) ? { ...w.officer.pos, y: 1 } : matePos(w, e), 'door', e.type === 'carExit', false);
        break;
      case 'carLights':
        sfx.click();
        break;
      case 'carHonk':
      case 'roadRage': {
        // Plan 16 N7: a horn from where that car is. A driver in a rage leans on it for its few seconds.
        const car = w.cars.find((x) => x.id === e.id);
        if (e.type === 'roadRage') rageUntil.set(e.id, w.t + 4);
        if (car)
          sfx.trafficHorn(
            { x: car.pos.x, y: 1.2, z: car.pos.z },
            e.type === 'roadRage' || (rageUntil.get(e.id) ?? 0) > w.t,
          );
        break;
      }
      case 'carCrash': {
        const at = { ...(e.at ?? w.officer.pos), y: 0.8 };
        sfx.carCrash(at, e.speed);
        // Polish: a car crash shoves the camera (a comfort setting scales it) and flashes the lens.
        const inside = !e.car || !!w.cars.find((c) => c.id === e.car)?.seats.includes(net ? net.me : 0);
        const felt = crashFelt(at, w.officer.pos, inside);
        if (!felt) break;
        input.kick(0.06 * felt * d.settings.camFx, (Math.random() - 0.5) * 0.12 * felt * d.settings.camFx);
        chest.rattle(felt);
        break;
      }
      case 'carHit': {
        const at = { ...e.at, y: 0.8 };
        if (e.kind === 'tap') {
          sfx.thud(at);
          quietVoice(['fear_gasp'], at, 0.8, 0.3);
        } else {
          sfx.kick(at);
          sfx.thud(at);
          if (!e.dead && e.who !== `officer:${net ? net.me : 0}`)
            sfx.voice(['fear_squeal', 'hit_yelp_sharp', 'pain_high_voice'], at, 1, 0.3);
          else if (e.dead) sfx.crash(at);
        }
        // Whoever is behind the wheel feels it through the car.
        const mineCar = w.cars.find((c) => c.id === e.car)?.seats.includes(net ? net.me : 0);
        if (mineCar) {
          const k = Math.min(1, e.speed / 12) * d.settings.camFx;
          input.kick(0.07 * k, (Math.random() - 0.5) * 0.12 * k);
          chest.rattle(Math.min(1, e.speed / 9));
        }
        break;
      }
      case 'carThump':
        // Onto the hood, off the windshield: sheet metal, and them.
        sfx.kick(e.at);
        sfx.thud(e.at);
        if (e.speed > 6) sfx.crash(e.at);
        gore.applyEvent(e, d.views.driver);
        if (!e.dead && Math.abs(w.t - lastOof) > 1 && e.who !== `officer:${net ? net.me : 0}`) {
          lastOof = w.t;
          quietVoice(['hit_yelp_sharp', 'pain_high_voice'], e.at, 0.8, 0.3);
        }
        break;
      case 'spiked':
        sfx.tyre({ ...e.pos, y: 0.3 });
        break;
      case 'stripLaid':
        sfx.strip({ ...e.a, y: 0.1 });
        break;
      case 'rammed':
      case 'crash':
        sfx.crash({ ...e.pos, y: 1 });
        if (e.type === 'crash') sfx.alarm({ ...e.pos, y: 2.5 });
        {
          // Polish: the nearer the crash, the harder the camera shakes.
          const near = 1 / (1 + Math.hypot(e.pos.x - w.officer.pos.x, e.pos.z - w.officer.pos.z) * 0.15);
          input.kick(0.05 * near * d.settings.camFx, (Math.random() - 0.5) * 0.1 * near * d.settings.camFx);
          chest.rattle(near);
        }
        break;
      case 'down':
        // A suspect or officer going down: the dying groan, or the wind knocked out of them.
        // Someone dead is cut off mid-word (their groan below is the last sound they make).
        if (e.dead && world) cutOff(world, 'voice');
        reaction(
          w,
          e,
          'gasp',
          (p) => sfx.voice(e.dead ? ['dying_groan'] : ['winded_gasp'], e.pos, 0.9, 0.2, p),
          false,
        );
      // falls through to the shared handling below
      case 'fall':
      case 'settled':
      case 'aid':
      case 'drip':
        // The med-bag hands are a first-person scene: only for the player who pressed it. A
        // partner's aid used to play it on everyone's screen and put their gun away for seconds.
        if (e.type !== 'aid' || mine(e)) wound(e);
        if (e.type === 'aid') {
          captions.push({
            who: mine(e) ? 'YOU' : mateName(e).toUpperCase(),
            text: 'Med bag! I need a med bag over here!',
            until: w.t + 2.5,
          });
          if (captions.length > 3) captions.shift();
        }
        break;
      default:
        break;
    }
  }

  /**
   * Your own bodycam on a co-op call: the officer as the server last stepped them, moved on
   * through the inputs it hasn't used yet so walking and looking answer at once.
   */
  function ownFrame(f: Frame): Frame['officer'] {
    const me = net!.me;
    const base = me === 0 ? f.officer : (f.others?.[me - 1] ?? f.officer);
    const p = net!.predicted();
    if (!p) return base;
    return {
      ...base,
      pos: { ...p.pos },
      vel: { ...p.vel },
      yaw: p.yaw,
      pitch: p.pitch,
      crouch: p.crouch,
      lean: p.lean,
      aimBlend: p.aimBlend,
      weapon: p.alive ? p.weapon : 0,
      fl: p.fl,
    };
  }

  return {
    setLocalRecognizer: mic.setLocalRecognizer,
    setExternalInput: mic.setExternalInput,
    acceptTranscript: mic.acceptTranscript,
    input,
    wheel,
    gore,
    chest,
    tasers,
    mist,
    get world() {
      return world;
    },
    set gestureHold(h: { id: GestureId; k: number } | null) {
      gestureHold = h;
    },
    set frozen(on: boolean) {
      frozen = on;
    },
    get frozen() {
      return frozen;
    },
    set crewInput(f: typeof crewInput) {
      crewInput = f;
    },
    set testInput(p: Partial<PlayerInput>) {
      testInput = p;
    },
    get testInput() {
      return testInput;
    },
    /** On a co-op call the server's copy replaced ours (a resync): carry on with it. */
    replaceWorld(w: World): void {
      world = w;
    },
    /** On a co-op shift the server's copy replaced ours (a resync): carry on with it. */
    replaceShift(s: Shift): void {
      shift = s;
      const w = shiftWorld(s);
      // The resync's copy of the current world has the same events, and the same blood, wires and hands on
      // screen: nothing is played again and nothing is cleared.
      if (sameScene(world, w)) {
        world = w;
        if (s.call === w) lastCall = w;
      } else follow();
    },
    get coop() {
      return net;
    },
    get lastCall() {
      return lastCall;
    },
    get autopilot() {
      return autopilot;
    },
    set autopilot(r: Rookie | null) {
      autopilot = r;
    },
    /** Captions on screen right now (tests). */
    liveCaptions(): { who: string; text: string }[] {
      const t = world?.t ?? 0;
      return captions.filter((c) => c.until > t).map((c) => ({ who: c.who, text: c.text }));
    },
    spokenLines() {
      return [...spokenLog];
    },
    /** The short reactions heard so far (tests). */
    reactions() {
      return [...reactLog];
    },
    /** The key hint on screen and the use target outlined (tests). */
    get hint() {
      return hint;
    },
    get useTarget() {
      return target;
    },
    get shift() {
      return shift;
    },
    /** Starts a Patrol Shift: you begin in its patrol world, and its calls come to you. */
    startShift(s: Shift, coop: Coop | null = null): void {
      this.start(shiftWorld(s), coop);
      shift = s;
      radioSeen = 0;
      acceptedSeen = 0;
      sting('shiftStart');
      // Someone who has done the ride-along knows the keys: just the small "Tab controls" hint.
      if (d.rideAlongDone?.()) input.showHelp = false;
    },
    start(w: World, coop: Coop | null = null): void {
      world = w;
      net = coop;
      shift = null;
      d.views.setTeammates(
        coop ? coop.names : [],
        coop ? coop.me : -1,
        w.opts.act ? coop?.names.map((_n, i) => actRole(w, i)?.look ?? null) : undefined,
      );
      dress(w);
      warmNext = true;
      // Joining or coming back to a call already under way: its past is not replayed (every old shot and line at once).
      seen = eventsPast(w, !!coop);
      fistAt = null;
      shoveAt = -1;
      yankAt = -1;
      forgetHands();
      watching = -1;
      captions = [];
      spokenLog.length = 0;
      micStore.newCall();
      reactLog.length = 0;
      damage = 0;
      hitMarks = [];
      flash = 0;
      trip = 0;
      wetAt = -99;
      stepPhase = 0;
      testInput = {};
      crewInput = null;
      gore.reset();
      cues.reset();
      mateTool = [];
      tasers.reset();
      mist.clear();
      loop.reset();
      stopSpeech();
      rig.reset(w.frames[0]?.officer ?? { ...w.officer, weapon: w.officer.weapon });
      input.begin(w.officer.yaw);
      // The ride-along's own panel teaches the keys; the list would crowd it.
      input.showHelp = !w.incident.tutorial;
      helpAutoHide = true;
      hint = null;
      target = null;
    },
    stop(): void {
      carRadio.stop();
      partyMusic.stop();
      // Leaving with the powder still working: its hum and its colours stay behind.
      trip = 0;
      sfx.tripHum(0);
      input.end();
      voice.want(false);
      mic.close();
    },
    /** Steps the sim synchronously (tests). */
    advance(seconds: number): void {
      if (!world || net) return;
      const n = Math.round(seconds * 30);
      for (let i = 0; i < n; i++) stepOnce({ ...emptyInput(world!), ...testInput });
    },
    /** Tests: everything the drive to the call builds ahead, one frame's share at a time, and how long each took. */
    warmAll(): number[] {
      const ms: number[] = [];
      do {
        const t0 = performance.now();
        prewarmCall();
        ms.push(performance.now() - t0);
      } while (shapeQueue.length || warmQueue.length || bigQueue.length);
      return ms;
    },
    /** Returns true when the call (or the shift) is over and the review should show. */
    frame(dt: number): boolean {
      // On a co-op shift the ticks arrive from the server: catch up if a call started or ended.
      if (shift && net) follow();
      if (!world) return false;
      if (!input.paused) input.tick(dt);
      voice.want(d.settings.voiceCommands && !d.settings.micMode && !input.paused && world.officer.alive);
      mic.update(dt);
      if (!input.paused) warmSpeech(world);
      const alpha = frozen ? 1 : loop.advance(dt, !net && input.paused);
      const w = world;
      if (shift) {
        for (; radioSeen < shift.radio.length; radioSeen++)
          voiceShiftLine(shift.radio[radioSeen]!, caption, w.officer.pos);
        // A call just accepted: the "on your way" sting.
        prewarmCall();
        const taken = shift.calls.filter((c) => c.acceptedAt !== undefined).length;
        if (taken > acceptedSeen) sting('callAccepted');
        acceptedSeen = taken;
        const me = net ? net.me : 0;
        carRadio.update(
          shift,
          !!shiftWorld(shift).cars.find((c) => c.seats.includes(me))?.radio,
          !net && input.paused,
        );
        // Polish: the horn, only while sitting in a car.
        if (input.takeHorn() && shiftWorld(shift).cars.some((c) => c.seats.includes(me))) sfx.carHorn();
      } else carRadio.stop();
      for (; seen < w.events.length; seen++) {
        const e = w.events[seen]!;
        const officers =
          (e.type !== 'speak' || e.who === 'officer') && (e.type !== 'shot' || e.by === 'officer');
        if (!mine(e) && OWN.has(e.type) && officers) onMateEvent(w, e);
        else onEvent(w, e);
      }
      const n = w.frames.length;
      // On a co-op call ticks come from the server, so blend by the time since the last one.
      const k = net ? Math.min(1, net.sinceTick() / (DT * 1000)) : alpha;
      const f = n >= 2 ? frameAt(w.frames, w.frames[n - 2]!.t + k * DT) : w.frames[n - 1];
      if (f) {
        const high = tripping(w);
        if (w.incident.trip && !high && !w.mission.ended && !w.opts.patrol && w.tick % 6 === 0)
          d.views.prewarmBig([d.views.driver, ...d.views.extras, ...d.views.civilians].map((h) => h.look()));
        d.views.setBig(high);
        d.views.wearer(net ? net.me : 0);
        lineUp(w);
        d.views.applyFrame(f);
        raccoonChatter(f.critters, f.t, f.officer.pos);
        d.views.applySwarm(f, w.incident.swarm?.targets ?? []);
        d.views.strips.setGhost(stripGhost(w, net ? net.me : 0));
        const own = net ? ownFrame(f) : f.officer;
        // Other players, and the backup officer once he's on the call.
        if (net || w.officers.length > 1) {
          d.views.setTeammates(
            w.officers.map((o, i) => officerName(o, i)),
            watching >= 0 ? watching : net ? net.me : 0,
            w.opts.act ? w.officers.map((_o, i) => actRole(w, i)?.look ?? null) : undefined,
          );
          d.views.applyTeammates(f);
        }
        const r = rig.update(own, input.paused ? 0 : dt, d.settings.camFx, rideOf(f, own));
        const cam = d.views.camera;
        // The sprint kick widens the view a touch (plan 16 Track M); the setting is the base.
        // The first wave is a long way off: the picture closes in on it, and turns that way by itself.
        const zoom = own.alive && !own.lying ? swarmZoom(f, r.pos) : undefined;
        if (zoom) {
          const o = w.officer;
          const ease = Math.min(1, dt * 3.2) * zoom.k;
          input.face(o.yaw + wrapAngle(zoom.yaw - o.yaw) * ease, o.pitch + (zoom.pitch - o.pitch) * ease);
        }
        const base = d.settings.fov + (ZOOM_FOV - d.settings.fov) * (zoom?.k ?? 0);
        const fov = Math.round((base + r.fovKick) * 10) / 10;
        if (cam.fov !== fov) {
          cam.fov = fov;
          cam.updateProjectionMatrix();
        }
        cam.position.set(r.pos.x, r.pos.y, r.pos.z);
        cam.quaternion.set(...r.quat);
        // Down: the camera drops to the ground and lies on its side. You can still look around.
        const lying = !!own.lying || (!own.alive && fallK > 0.5);
        fallK += ((lying ? 1 : 0) - fallK) * Math.min(1, dt * 5);
        if (fallK > 0.002) {
          cam.position.y += (DOWN_CAM_Y - cam.position.y) * fallK;
          cam.quaternion.multiply(camJolt.setFromEuler(camEuler.set(0, 0, DOWN_CAM_ROLL * fallK)));
        }
        tumble.apply(cam, lying ? own.body : undefined, f.t, d.settings.camFx);
        // Hands on somebody's wrists: down behind them, close enough to reach.
        if (own.alive && !own.seated) holds.lens?.(net ? net.me : w.officers.indexOf(w.officer), cam, f);
        // Out for the call: the bodycam feed switches to a partner's (plan O4). A click moves on.
        const meIdx = net ? net.me : w.officers.indexOf(w.officer);
        watching = isOut(own) && !w.mission.ended ? watchTarget(f, meIdx, watching, watchStep) : -1;
        watchStep = 0;
        const seen = watching >= 0 ? frameOf(f, watching) : undefined;
        if (seen) {
          const e = partnerEye(seen);
          cam.position.set(e.x, e.y, e.z);
          cam.quaternion.setFromEuler(camEuler.set(seen.pitch, seen.yaw, 0, 'YXZ'));
          camEuler.order = 'XYZ';
          fallK = 0;
        }
        // The goggles are on: the picture is the drone's, everybody their own.
        const flier = net ? net.me : 0;
        const drone = fpvPilot(f.fpv, flier) ? fpvOf(f.fpv, flier) : undefined;
        // While it flies itself the mouse follows along, so the player starts out looking where it looks.
        if (drone?.phase === 'tour') input.face(drone.yaw, drone.pitch);
        else if (fpvWas && !f.fpv) input.face(own.yaw);
        if (drone) {
          fpvCamera(cam, drone, f.t, d.settings.camFx, crewSpots(f));
          fallK = 0;
        }
        // Whoever plays is a person standing by the car, seen from up there.
        d.views.officer.root.visible = !!drone;
        const fromOutside = () => {
          const o = d.views.officer;
          o.root.position.set(own.pos.x, own.pos.y, own.pos.z);
          o.root.rotation.y = own.yaw + Math.PI;
          d.views.drawOfficer(o, flier, own, f, false);
        };
        if (drone) fromOutside();
        // The call opens outside, on the building, and comes up over the wall to the officer.
        const flyIn =
          f.swarm?.phase === 'open' && !seen ? Math.min(1, f.t / (w.incident.swarm?.open || 1)) : undefined;
        if (flyIn !== undefined) {
          swarmOpen(cam, flyIn);
          d.views.officer.root.visible = flyIn < 0.93;
          fromOutside();
        }
        if (f.fpv || fpvWas) d.views.applyFpv(f, drone && drone.phase !== 'open' ? flier : -1);
        fpvWas = !!f.fpv;
        d.views.sceneProps.apply(w.incident, w.events, w.t);
        // The officer switches the bodycam off by hand at the end of a cleared / escaped call.
        const cu = camOffClock(w, n >= 2 ? w.frames[n - 2]!.t + k * DT : w.t);
        const camOff: CamOffLook | undefined = cu >= 0 ? camOffLook(cu) : undefined;
        if (camOff) cam.quaternion.multiply(camJolt.setFromEuler(camEuler.set(camOff.pitch, 0, camOff.roll)));
        fwd.set(0, 0, -1).applyQuaternion(cam.quaternion);
        up.set(0, 1, 0).applyQuaternion(cam.quaternion);
        tickAcoustics(w, cam.position);
        setListener(cam.position, fwd, up);
        const held = !net && input.paused;
        partyMusic.update(musicPiece(w.site?.adds?.props), w.pieces, cam.position, held);
        holdAlarms(held);
        pieceSounds.update(w.site?.adds?.props, w.pieces, w.t);
        fireSound.update(f);
        fleetSound.update(f);
        fpvSound.update(f, drone && drone.phase !== 'open' ? flier : -1);
        swarmSound.update(f, cam.position);
        const now = w.frames[n - 1];
        if (now) bodyFalls.update(now);
        const rd = w.officer.reloadUntil - w.t;
        const rt = own.weapon === 2 ? w.equipment.taser.reloadTime : w.equipment.pistol.reloadTime;
        chest.pistolState(w.officer.ammo === 0);
        const tz = tasers.before(w);
        chest.moving({
          yaw: w.officer.yaw,
          pitch: w.officer.pitch,
          speed: Math.hypot(w.officer.vel.x, w.officer.vel.z),
          wall: own.alive && own.weapon ? toolClearance(w, cam.position, cam.quaternion) : Infinity,
          beam:
            own.alive && own.fl && !own.seated ? beamClearance(w, cam.position, cam.quaternion) : Infinity,
          fx: d.settings.camFx,
        });
        chest.sprayState(w.officer.pepper);
        chest.longGunLook(w.officer.longGun?.id);
        chest.set(
          own.alive ? own.weapon : 0,
          own.aimBlend,
          own.recoil,
          r.bobX * 0.6,
          r.bobY,
          own.fl && !own.seated,
          rd > 0 ? 1 - rd / rt : 0,
          input.paused ? 0 : dt,
          w.tick,
        );
        if (camOff) chest.camOff(camOff.lower, camOff.reach, camOff.press);
        chest.punch(fistAt ? w.t - fistAt.t : -1, fistAt?.hand ?? 'R');
        chest.shove(shoveAt >= 0 ? w.t - shoveAt : -1);
        {
          const g = w.grab;
          const tugging = g && g.phase === 'struggle' && g.oi === w.officers.indexOf(w.officer);
          const pulled = own.alive && !own.seated && !seen && !drone ? holds.pull?.(meIdx, f) : null;
          if (pulled) {
            const at = chest.pulled(pulled);
            if (at) holds.grabbed?.(at);
          }
          chest.tug(
            tugging && !pulled
              ? { bar: g.bar, jolt: yankAt >= 0 ? Math.max(0, 1 - (w.t - yankAt) / 0.3) : 0, side: yankSide }
              : null,
          );
        }
        // Picking the dropped gun up off the ground: it vanishes while we stand over it.
        const gg = w.groundGun;
        if (gunSeen && !gg.visible && Math.hypot(gg.pos.x - own.pos.x, gg.pos.z - own.pos.z) < 2.2)
          startGesture('pickUp', w.t);
        gunSeen = gg.visible;
        chest.gesture(handsNow(w, own));
        chest.hose(
          w.officer.hose && !input.paused ? { ...w.officer.hose, on: !!w.officer.hose.on } : null,
          w.t,
        );
        chest.extinguisher(w.officer.ext && !input.paused ? { on: !!w.officer.ext.on } : null, w.t);
        showBulge(w);
        showProps(w);
        // Both hands are on the patient: the weapon is out of sight until the dressing is on.
        if (gore.aiding() || drone || flyIn !== undefined || (zoom && zoom.k > 0.12)) chest.camOff(1, 0, 0);
        tasers.after(w, input.paused ? 0 : dt);
        cues.update(
          {
            weapon: own.alive ? own.weapon : 0,
            reload: rd > 0 ? 1 - rd / rt : 0,
            empty: w.officer.ammo === 0,
            left: tz.left,
            lying: tasers.wires.lying(),
            surface: surfaceAt(w.level, w.officer.pos.x, w.officer.pos.z),
          },
          input.paused,
        );
        w.officers.forEach((o, i) => {
          const was = mateTool[i];
          mateTool[i] = o.alive ? o.weapon : 0;
          if (o === w.officer || was === undefined || was === mateTool[i] || input.paused) return;
          (mateTool[i] ? toolSounds.draw : toolSounds.holster)({ x: o.pos.x, y: o.pos.y + 1.1, z: o.pos.z });
        });
        mist.update(input.paused ? 0 : dt, cam.position);
        if (!input.paused) {
          const since = w.t - (w.trip?.hitAt ?? Infinity);
          // Hits hard, settles over a few seconds, then comes in slow waves until the call is over.
          const to = !tripping(w)
            ? 0
            : 0.7 + 0.12 * Math.sin(since * 0.5) + 0.75 * Math.exp(-Math.max(0, since) / 2.2);
          trip += (to - trip) * (1 - Math.exp(-dt * (to > trip ? 9 : 1.6)));
          if (trip < 0.004) trip = 0;
        }
        sfx.tripHum(input.paused ? 0 : trip);
        const prevPhase = stepPhase;
        stepPhase += Math.hypot(w.officer.vel.x, w.officer.vel.z) * dt * 2.3;
        if (Math.floor(prevPhase / Math.PI) !== Math.floor(stepPhase / Math.PI))
          sfx.step(surfaceAt(w.level, w.officer.pos.x, w.officer.pos.z));
        carSounds(w, held);
        // Driving turns the bodycam with the car.
        const mine = seatOf(w, w.officers.indexOf(w.officer));
        if (mine && !Number.isNaN(lastCarYaw)) input.kick(0, wrapAngle(mine.car.yaw - lastCarYaw));
        // Just sat down: look out of the windshield, as the sim has the officer do.
        else if (mine) input.face(seatYaw(mine.car));
        lastCarYaw = mine ? mine.car.yaw : NaN;
        d.views.level.strobe(w.t);
        d.views.level.shiftAt(
          shift ? (shift.opts.freeRoam ? (shift.t / 3600) % 1 : shift.t / shift.length) : undefined,
        );
        gore.update(input.paused ? 0 : dt);
        d.views.flashes.update(dt);
        if (warmNext) {
          // A new place (plan W15): build every shader it needs now, while the screen is still
          // changing over, so none is built the first time the player turns to look at something.
          warmNext = false;
          d.views.readyForAnything();
          d.renderer.gl.compile(d.views.scene, cam);
          d.renderer.warmShadows();
        }
        d.renderer.render(
          d.views.scene,
          cam,
          {
            damage: drone ? 0 : damage,
            angVel: r.angVel * d.settings.camFx,
            rollShutter: r.rollShutter * d.settings.camFx,
            fx: d.settings.camFx,
            // Hundreds of rounds at a bright sky: a full flash for each would be a strobe.
            flash: f.swarm ? flash * 0.22 : flash,
            recon: false,
            drops: gore.lens,
            trip,
            muck: muckAt(w.events, net ? net.me : 0, w.t),
            smoke: smokeSeen(w.frames.at(-1), cam),
            wet: Math.max(0, 1 - Math.max(0, w.t - wetAt) / WET_S),
            fade:
              camOff?.black || sceneDark(w)
                ? 1
                : w.officer.alive || seen
                  ? 0
                  : Math.min(w.officer.down ? 0.25 : 0.7, w.officer.deathT / 5),
          },
          dt,
        );
        // Key hints and the use outline: only while you are actually playing.
        const wheelUp = wheel.open || wheel.gear.open;
        const idle = input.paused || wheelUp || !!camOff || !w.officer.alive;
        hint = hints.update(w, dt, {
          keys: keyMap,
          notesOpen: input.showNotes,
          busy: idle || !!tutorialState(w, keyMap) || !!shift?.opts.mods?.includes('manual'),
        });
        target = d.settings.useOutlines && !idle ? useTarget(w) : null;
        let outline: Box | null = null;
        if (target) {
          cam.updateMatrixWorld();
          outline = screenBox(target, project);
        }
        let waypoint: HudState['waypoint'] = null;
        lostFor = isLost(w, shift) ? lostFor + dt : 0;
        const wp = idle
          ? null
          : // A new player's first three shifts always show the marker, whatever the setting (plan W12).
            ((d.settings.waypoints || !!shift?.opts.early || !!shift?.opts.firstShift
              ? waypointFor(w, shift)
              : null) ?? helpWaypoint(w, shift, lostFor));
        if (wp) {
          const o = w.officer;
          const dx = wp.pos.x - o.pos.x;
          const dz = wp.pos.z - o.pos.z;
          const side = dx * Math.cos(o.yaw) - dz * Math.sin(o.yaw) < 0 ? -1 : 1;
          const ahead = -dx * Math.sin(o.yaw) - dz * Math.cos(o.yaw) > 0;
          cam.updateMatrixWorld();
          const at = project({ x: wp.pos.x, y: 1.8, z: wp.pos.z });
          waypoint = { wp, spot: waypointScreen(at, !ahead, side), side, dist: Math.hypot(dx, dz) };
        }
        setTextScale(d.settings.textScale);
        if (f.swarm) cam.updateMatrixWorld();
        const sky = f.swarm && !seen ? swarmHud(w, f, cam, own.yaw, project, d.settings.camFx) : undefined;
        drawPlayHud(d.renderer.ctx, w, {
          lens: { fov: cam.fov, fx: d.settings.camFx },
          ...(sky && !input.paused ? { swarm: sky } : {}),
          ...(flyIn !== undefined && !input.paused ? { flyIn: true } : {}),
          ...(drone
            ? {
                fpv: {
                  f: drone,
                  since: drone.phase === 'fly' ? w.t - drone.at : -1,
                  marks: fpvMarks(w, drone, project),
                  mates: fpvMates(w, f.fpv!, flier, project),
                },
              }
            : {}),
          hint,
          outline,
          faces: wheel.quick.lines.length ? facesOnScreen(d.views.people(), cam.position, project) : [],
          waypoint,
          captions,
          hits: hitMarks,
          showHelp: input.showHelp,
          showNotes: input.showNotes,
          cueHints: d.settings.bodyLanguageHints,
          paused: input.paused,
          ...(camOff ? { camOff } : {}),
          dark: sceneDark(w),
          ...(seen ? { watching: officerName(w.officers[watching]!, watching) } : {}),
          wheel,
          ...(shift ? { shift } : {}),
          captionPx: Math.round(CAPTION_PX[d.settings.captionSize] * d.settings.textScale),
          keys: keyMap,
          ...(d.settings.micMode ? { mic: mic.hud() } : {}),
          ...(d.settings.voiceCommands && !d.settings.micMode
            ? {
                voice: {
                  listening: voice.listening,
                  blocked: voice.blocked,
                  ...(heard && performance.now() - heard.at < 2500
                    ? { heard: { text: heard.text, ok: heard.ok } }
                    : {}),
                },
              }
            : {}),
        });
      }
      damage = Math.max(0, damage - dt * 0.6);
      for (const m of hitMarks) m.age += dt;
      if (hitMarks.length && hitMarks[0]!.age > HIT_MARK_S)
        hitMarks = hitMarks.filter((m) => m.age <= HIT_MARK_S);
      flash = Math.max(0, flash - dt * 10);
      // Hides once per call; after that Tab is in charge.
      if (helpAutoHide && w.t > 12) helpAutoHide = input.showHelp = false;
      return shift ? shift.ended : isFinished(w);
    },
  };
}
export type Play = ReturnType<typeof createPlay>;
