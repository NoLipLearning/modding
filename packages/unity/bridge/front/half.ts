/**
 * The other half of client/src/app.ts, for when the menus are C# (`hosts.menus`, Assets/Scripts/Menus/ScriptDoors.cs): the renderer, the
 * views, the play, sound, co-op, the video, films and reports. No menu, no save. app.ts is not in here; what it does from where a
 * world is made is, in the same order.
 *
 * What goes over: once a picture one text with how the play stands and what happened (`Turn`), and its answer is what C# wants done.
 * A button is a call of its own (`menus`). Worlds, shifts and recordings stay here, under a number.
 */
import * as THREE from 'three';
import {
  addOfficer,
  callEnding,
  clearAt,
  computeReview,
  createShift,
  createWorld,
  hordeCivilians,
  isFinished,
  newCar,
  PERSONALITIES,
  shiftWorld,
  spawnAmbient,
  toRecording,
  type ModId,
  type Recording,
  type Review,
  type Shift,
  type World,
} from '@ci/sim';
import {
  callTime,
  checkCallFiles,
  siteLevel,
  TOWN_SECRETS,
  type Incident,
  type Level,
  type Site,
  type TimeOfDay,
} from '@ci/shared';
import { pickBestMoment, pickMoments, planBest } from '@ci/director';
import { ledgerClock, markCall, voicesLine } from '../../../client/src/audio/ledger';
import {
  gameAudioStream,
  initAudio,
  setScene,
  setVolumes,
  sfx,
  sting,
  updateClipMics,
  type Scene,
  type Sting,
} from '../../../client/src/audio/sfx';
import { browserVoiceOn, setBrowserVoice, stopSpeech } from '../../../client/src/audio/speech';
import {
  CASE_INCIDENTS,
  CATALOG,
  EQUIPMENT,
  FULL_COUNTS,
  incidentById,
  levelById,
  PLAY_INCIDENTS,
  RAGDOLL_STYLES,
  RAW_LEVELS,
  REAL_CALLS,
  RIDE_ALONG_ID,
  setTryOut,
} from '../../../client/src/content';
import { setRankNow } from '../../../client/src/cosmetics';
import type { HintId } from '../../../client/src/hud/hints';
import { createCapture } from '../../../client/src/mic/capture';
import { deleteAll, replayVoice, setReplayVoice } from '../../../client/src/mic/store';
import { createCoop, joinLink, serverUrl, useServer } from '../../../client/src/net/coop';
import { lagReport } from '../../../client/src/net/lag';
import { keepForLater, savedSeat } from '../../../client/src/net/savedSeat';
import { createVoice } from '../../../client/src/net/voice';
import { createPerfGovernor, createProbe, FRAME_BUDGET_MS, presetFromProbe } from '../../../client/src/perf';
import { createPlay } from '../../../client/src/play';
import { presetKey, QUALITY, type QualityPreset } from '../../../client/src/quality';
import { setLivery } from '../../../client/src/render/car';
import { elsewhere } from '../../../client/src/render/elsewhere';
import { setSculptQuality } from '../../../client/src/render/sculpt';
import { lookFor } from '../../../client/src/render/style';
import { setSleeveColor } from '../../../client/src/render/weaponModels';
import { loadSettings, type Settings } from '../../../client/src/settings';
import { actSleeve } from '../../../client/src/ui/actScene';
import { createVideoPlayer, type ReelPart } from '../../../client/src/video/player';
import type { ClipFormat } from '../../../client/src/video/vertical';
import { createWorldViews } from '../../../client/src/views';
import {
  BUILD_ID,
  createBeta,
  createBugClipRecorder,
  createCallRecorder,
  installCrashReporter,
  isHostedGame,
  sendReport,
  zipJson,
  type BetaEvent,
  type ReportContext,
} from '../bugs';
import { clipUnsupported } from '../clip';
import { AudioContext as MicContext, navigator as mics } from '../mic';
import type { FilmBlob } from '../record';
import { createRenderer } from '../renderer';
import { sendClipToSentry, sentryEnabled } from '../sentry';
import { hands, held } from '../web';
import { actFacts } from './actScene';
import { radioStrip } from './display';
import { hordeFacts } from './hordeHud';
import { idOf } from './id';
import { raccoonFacts } from './raccoonHud';
import { reviewFacts, shiftReportFacts } from './review';
import { bar } from './videoControls';

/** What C# has for this half (ScriptDoors.cs). */
export type MenusHost = {
  /** How it all stands and what is new; gives what to do, as `Answer`, or '' for nothing. */
  Turn(text: string): string;
  /** How often a hint on the display was used. */
  HintUses(id: string): number;
  /** What a crash report carries. */
  Context(): string;
};
type Mode = 'menu' | 'play' | 'review' | 'video' | 'clip';
type Answer = {
  /** What to do, in this order: a name and what goes with it. */
  q?: [string, ...unknown[]][];
  /** What the menus say of themselves, when it changed. */
  f?: Partial<typeof none>;
};
const none = {
  /** A clip is being made behind the review; a film covers the title screen; watching the host's video; the ride-along was done. */
  making: false,
  covers: false,
  following: false,
  ride: false,
  /** Friends' voices go into a film. */
  voices: false,
  /** How large the window is, in a page's units. */
  size: [1280, 720] as [number, number],
};
type Kept = { rec: Recording; review: Review };
type StartOf = {
  mission?: string;
  seed: number;
  driverMode?: World['opts']['driverMode'];
  twists?: World['opts']['twists'];
  ragdoll?: string;
  levelId?: string;
  suspectAt?: string;
  site?: Site;
  car?: boolean;
  traffic?: boolean;
  civilians?: Incident['civilians'];
  horde?: boolean;
  bigJump?: boolean;
  k9?: boolean;
  boom?: number;
  temper?: World['opts']['temper'];
  personality?: string;
  reason?: string;
  record?: string;
  officers?: string[];
  time?: TimeOfDay;
};
type ShiftOf = Omit<Parameters<typeof createShift>[1], 'incidents' | 'equipment' | 'ragdoll' | 'tutorial'> & {
  tutorial?: string;
  ragdoll?: string;
};
/** Only these of a world's events are for the menus. */
const TOLD = new Set(['search', 'found', 'duel', 'secret']);
const Q = JSON.stringify;

export function createHalf(screen: HTMLCanvasElement, to: MenusHost) {
  const settings: Settings = loadSettings();
  let menus = none;
  let mode: Mode = 'menu';

  // ---- The picture: app.ts from its first line to `applyQuality` ----
  const governor = createPerfGovernor(
    settings.quality === 'auto' || settings.quality === 'custom' ? 'medium' : settings.quality,
  );
  /** The graphics in force: a preset, the governor's pick (Auto) or the player's own mix (Custom). */
  const preset = (): QualityPreset =>
    settings.quality === 'custom'
      ? settings.custom
      : QUALITY[settings.quality === 'auto' ? governor.quality : settings.quality];
  setSculptQuality(preset().sculpt);
  const renderer = createRenderer();
  const mission = () => {
    const incident = incidentById(settings.mission);
    return { incident, level: levelById(incident.level) };
  };
  const views = createWorldViews(mission().level, renderer.gl.capabilities.getMaxAnisotropy());
  /** What the officer and the cars wear; null until the menus have said. */
  let wears: { rank: number; livery: string; sleeve: number; top: number; bottom: number } | null = null;
  const dress = () => {
    if (!wears) return;
    setRankNow(wears.rank);
    setLivery(wears.livery);
    setSleeveColor(wears.sleeve);
    views.setUniform(wears.top, wears.bottom);
  };
  /** Asked for once a call: the display wants to know in every picture. */
  const hintUses = new Map<string, number>();
  const usesOf = (id: string) => {
    let n = hintUses.get(id);
    if (n === undefined) hintUses.set(id, (n = to.HintUses(id)));
    return n;
  };
  const play = createPlay({
    views,
    renderer,
    settings,
    screen,
    rideAlongDone: () => menus.ride,
    dressHands: (look) => {
      if (look) setSleeveColor(actSleeve(look));
      else dress();
    },
    hints: {
      enabled: () => settings.hints,
      uses: (id: HintId) => usesOf(id),
      use: (id: HintId) => {
        hintUses.set(id, usesOf(id) + 1);
        tell('hintUsed', id);
      },
    },
  });
  let shownPreset: string | null = null;
  const applyPreset = (q: QualityPreset) => {
    const key = presetKey(q);
    if (key === shownPreset) return;
    shownPreset = key;
    setSculptQuality(q.sculpt);
    renderer.setQuality(q);
    views.level.setShadowMapSize(q.shadowMap);
  };
  /** Auto's first guess comes from timing a few menu frames; set again each time Auto is picked. */
  let probe = createProbe();
  let wasAuto = settings.quality === 'auto';
  const gpuName = () => {
    const gl = renderer.gl.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    return info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
  };
  const applyQuality = () => {
    if (settings.quality !== 'auto' && settings.quality !== 'custom') governor.reset(settings.quality);
    if (settings.quality === 'auto' && !wasAuto) {
      probe = createProbe();
      governor.reset('medium');
    }
    wasAuto = settings.quality === 'auto';
    applyPreset(preset());
    views.useCharacterModels(settings.bodies === 'models');
    setVolumes({
      master: settings.volume,
      voice: settings.voiceVolume,
      sfx: settings.sfxVolume,
      radio: settings.radioVolume,
      music: settings.musicVolume,
    });
  };
  applyQuality();
  const fps = () => (governor.avgMs > 0 ? 1000 / governor.avgMs : undefined);

  // ---- Between the two ----
  let news: unknown[][] = [];
  /** Goes over with the next picture. */
  const tell = (...what: unknown[]) => void news.push(what);
  bar.tell = tell;
  /** What C# knows already, part by part. */
  const known: Record<string, string> = {};
  let eventsOf: World | null = null;
  let eventsSeen = 0;
  let slowAt = -Infinity;
  /** The room and the voices in it: only while there is a room, or was one a picture ago. */
  let roomWas = false;

  /** How it all stands, as the inside of a JSON object: what changed, and with `turn` what is only of this picture. */
  function stand(turn: { dt: number; now: number } | null): string {
    let out = '';
    const put = (name: string, what: unknown) => {
      const text = Q(what) ?? 'null';
      if (known[name] === text) return;
      known[name] = text;
      out += `,"${name}":${text}`;
    };
    const { world: w, shift: s, coop: net } = play;
    put('is', {
      world: w ? idOf(w) : 0,
      shift: s ? idOf(s) : 0,
      coop: !!net,
      me: net?.me ?? 0,
      call: w?.incident.id,
      tutorial: !!w?.incident.tutorial,
      seed: w?.seed,
      shiftSeed: s?.seed,
      shiftTutorial: !!s?.opts.tutorial,
      shiftDaily: !!s?.opts.daily,
      patrol: w?.level.id === 'neighborhood',
      officers: w?.officers.map((o) => o.name ?? null),
    });
    const done = s?.calls.filter((c) => c.state === 'done' && c.result);
    const last = done?.at(-1)?.result;
    put('how', {
      paused: play.input.paused,
      held: held(),
      onCall: !!s?.call,
      over: s ? s.ended : !!w && isFinished(w),
      done: done?.length ?? 0,
      last: last && { outcome: last.outcome, ia: last.ia },
      raccoons: raccoonFacts(w),
    });
    put('act', actFacts(w));
    put('horde', hordeFacts(w));
    const inRoom = coop.status !== 'idle';
    if (inRoom || roomWas) {
      roomWas = inRoom;
      put('room', {
        status: coop.status,
        code: coop.code,
        id: coop.id,
        me: coop.me,
        host: coop.isHost,
        stepIn: coop.canStepIn,
        again: coop.rejoining,
        world: !!coop.world,
        shift: !!coop.shift,
        ping: coop.pingMs,
        names: coop.names,
        mission: coop.mission,
        players: coop.players.map((p) => [
          p.id,
          p.name,
          coop.pingOf(p.id),
          voice.muted(p.id),
          voice.volume(p.id),
        ]),
      });
      put('voice', [voice.micState, voice.selfMuted, voice.talking, voice.trouble()]);
      put('radio', radioStrip()?.bottom ?? null);
      if (mode === 'video') put('watch', video.watchState());
    }
    const at = performance.now();
    if (!turn || at - slowAt > 500) {
      slowAt = at;
      put('look', { fps: fps(), graphics: preset(), lag: inRoom ? coop.lag.summary() : undefined });
    }
    if (tested) put('mic', [tested.state, tested.level]);
    if (!turn) return out;
    put('bar', mode === 'video' ? bar.now : null);
    const { position: p } = views.camera;
    const dir = views.camera.getWorldDirection(looks);
    out += `,"b":${Q([turn.now, turn.dt, w?.t ?? 0, s?.t ?? 0, p.x, p.z, dir.x, dir.z])}`;
    if (w !== eventsOf) [eventsOf, eventsSeen] = [w, 0];
    if (w && eventsSeen < w.events.length) {
      const fresh = w.events.slice(eventsSeen).filter((e) => TOLD.has(e.type));
      eventsSeen = w.events.length;
      if (fresh.length) out += `,"e":${Q(fresh)}`;
    }
    return out;
  }
  const looks = new THREE.Vector3();

  /** Over with it, and then what C# wants done. */
  function hand(turn: { dt: number; now: number } | null): void {
    const what = news;
    news = [];
    const back = to.Turn(`{"t":${turn ? 1 : 0},"n":${Q(what)}${stand(turn)}}`);
    if (!back) return;
    const { q, f } = JSON.parse(back) as Answer;
    if (f) {
      menus = { ...menus, ...f };
      if (f.size) Object.assign(globalThis, { innerWidth: f.size[0], innerHeight: f.size[1] });
    }
    for (const [name, ...how] of q ?? [])
      try {
        run(name, how);
      } catch (e) {
        console.error(e);
      }
  }
  const run = (name: string, how: unknown[]): unknown => {
    const f = (can as Record<string, (...a: never[]) => unknown>)[name];
    if (!f) throw new Error(`the menus ask for "${name}", and nobody here knows it`);
    return f(...(how as never[]));
  };

  // ---- Footage. It is found again by its number, also after the call: its video, its clip and its rating want it. ----
  const footage = new Map<number, Kept>();
  /** The numbers of each call or shift that finished; the oldest go. */
  const runs: number[][] = [];
  const keep = (rec: Recording, review: Review): number => {
    const film = idOf(rec);
    footage.set(film, { rec, review });
    runs.at(-1)!.push(film);
    return film;
  };
  const newRun = () => {
    runs.push([]);
    while (runs.length > 3) for (const old of runs.shift()!) footage.delete(old);
  };
  const kept = (rec: { film: number }): Kept => {
    const k = footage.get(rec.film);
    if (!k) throw new Error(`footage ${rec.film} is gone`);
    return k;
  };
  const slim = (film: number, rec: Recording) => ({
    film,
    incidentId: rec.incidentId,
    seed: rec.seed,
    duration: rec.duration,
  });

  /** Everything the menus are told of a call that is over. */
  function callFacts(world: World) {
    const inc = world.incident;
    const rec = toRecording(world);
    const review = computeReview(rec);
    // Co-op: whose personnel file this review lands in (friendly fire goes to the shooter's).
    if (world.officers.length > 1) review.you = world.officers.indexOf(world.officer);
    return {
      id: inc.id,
      title: inc.title,
      seed: world.seed,
      t: world.t,
      tutorial: !!inc.tutorial,
      caseTitle: inc.case?.title,
      endings: inc.case?.endings ?? inc.endings,
      ending: callEnding(inc, review) ?? undefined,
      review: reviewFacts(review),
      recording: slim(keep(rec, review), rec),
      moments: pickMoments(rec),
      best: pickBestMoment(rec),
    };
  }
  function finish(world: World): void {
    newRun();
    if (world.act) tell('call', { act: actFacts(world) });
    else if (world.horde) tell('call', { horde: hordeFacts(world) });
    else tell('call', callFacts(world));
    hand(null);
  }
  function finishShift(shift: Shift): void {
    newRun();
    if (shift.opts.tutorial) {
      tell('shift', { tutorial: true, ...(play.lastCall ? { lastCall: callFacts(play.lastCall) } : {}) });
      return hand(null);
    }
    const recs = shift.calls.flatMap((c) => (c.recording ? [c.recording] : []));
    const reviews = recs.map((r) => computeReview(r));
    const films = recs.map((r, i) => slim(keep(r, reviews[i]!), r));
    const levels = recs.map((r) => {
      const base = levelById(r.levelId);
      return siteLevel(base, r.site ?? base.sites?.find((x) => x.id === r.siteId) ?? null);
    });
    const part = ({ index, ...p }: ReturnType<typeof planBest>[number]) => ({
      ...p,
      rec: films[index],
      review: reviewFacts(reviews[index]!),
    });
    const best = planBest(recs, (i, f, from, till) => clearAt(levels[i]!, f, from, till)).map(part);
    // Asked for by hand on a shift where nothing happened: the last call's talk.
    let talk: ReturnType<typeof part> | null = null;
    if (!best.length && recs.length) {
      const { start, label } = pickBestMoment(recs.at(-1)!);
      const end = Math.min(start + 8, recs.at(-1)!.duration);
      talk = part({ index: recs.length - 1, start, end, label });
    }
    const facts = shiftReportFacts(shift);
    let n = 0;
    tell('shift', {
      ...facts,
      tutorial: false,
      calls: facts.calls.map((c, i) => {
        const { incidentId, offeredAt, acceptedAt, endedAt, recording } = shift.calls[i]!;
        const own = { ...c, incidentId, offeredAt, acceptedAt, endedAt };
        if (!recording) return own;
        const at = n++;
        const inc = PLAY_INCIDENTS.find((x) => x.id === incidentId);
        const ending = inc?.endings && callEnding(inc, reviews[at]!);
        return {
          ...own,
          review: reviewFacts(reviews[at]!),
          recording: films[at],
          ending: ending ?? undefined,
        };
      }),
      best,
      talk,
    });
    hand(null);
  }

  // ---- The incident video ----
  /** C# closes it itself, so it need not hear of it. */
  let quiet = false;
  const video = createVideoPlayer({
    views,
    renderer,
    chest: play.chest,
    gore: play.gore,
    mist: play.mist,
    wires: play.tasers.wires,
    screen,
    faceBlur: () => settings.faceBlur,
    onShare: (r) => tell('share', r.start, r.end),
    onExit: () => void (quiet || tell('closed')),
  });

  // ---- Films lie on the disk for as long as somebody here knows of them ----
  const films = new Map<string, FilmBlob>();
  const onDisk = (blob: Blob, ext: string, seconds: number) => {
    const f = blob as unknown as FilmBlob;
    films.delete(f.path);
    films.set(f.path, f);
    while (films.size > 16) films.delete(films.keys().next().value!);
    return { path: f.path, ext, seconds, bytes: f.size };
  };
  const making = new Map<number, AbortController>();
  /** A clip on its way: how far, and in the end the film, or why not, or neither when it was called off. */
  const made = (
    id: number,
    start: (more: {
      signal: AbortSignal;
      onProgress(p: number): void;
    }) => Promise<{ blob: Blob; ext: string; seconds: number }>,
  ) => {
    // prettier-ignore
    const off = new AbortController();
    making.set(id, off);
    const over = (...what: unknown[]) => {
      making.delete(id);
      tell('clip', id, ...what);
    };
    // Also what goes wrong before there is a promise.
    void (async () => start({ signal: off.signal, onProgress: (p) => tell('clipping', id, p) }))().then(
      (r) => over(onDisk(r.blob, r.ext, r.seconds), null),
      (e: unknown) =>
        over(
          null,
          (e as Error | undefined)?.name === 'AbortError' ? null : e instanceof Error ? e.message : String(e),
        ),
    );
  };

  // ---- Reports, numbers, the last seconds ----
  const bugClips = createBugClipRecorder(screen, gameAudioStream);
  const callFilm = createCallRecorder(screen, gameAudioStream);
  /** What C# last said of them; the recorders are asked every picture. */
  let bugs = { on: false, paused: false };
  let filming: { paused: boolean } | null = null;
  let allowed = false;
  const beta = createBeta({ enabled: () => allowed });
  const params = new URLSearchParams(location.search);
  if (isHostedGame() && !params.has('test'))
    installCrashReporter(() => JSON.parse(to.Context()) as ReportContext);
  addEventListener('pagehide', () => {
    tell('closing');
    hand(null);
  });

  // ---- The microphone: the lobby's test hears what an analyser hears, the one in the settings how loud it is ----
  const listening = new Map<number, { read(n: number): string; close(): void }>();
  let tested: ReturnType<typeof createCapture> | null = null;

  // ---- Making worlds: app.ts `start` and `startShift` from where everything is decided ----
  const fresh = () => {
    hintUses.clear();
    initAudio();
  };
  function start(o: StartOf): void {
    fresh();
    let incident = incidentById(o.mission ?? settings.mission);
    let level = levelById(incident.level);
    if (o.levelId && o.site) level = levelById(o.levelId);
    else if (o.levelId) {
      level = levelById(o.levelId);
      const driver = { ...incident.roles.driver, onFoot: true, seat: o.suspectAt ?? 'playerStart' };
      // Borrow the level's own site kind so any call can run there.
      const kind = level.sites?.[0]?.kinds[0] ?? incident.site.kind;
      incident = { ...incident, site: { kind }, roles: { ...incident.roles, driver } };
    }
    if (o.civilians) incident = { ...incident, civilians: o.civilians };
    // Plan 13: the horde runs on the bar fight's corner of town, its bystanders swapped for rioters.
    if (o.horde) incident = { ...incident, civilians: hordeCivilians(incident.civilians![0]!) };
    // Tests ask for night, which here means the level's own sky.
    views.setLook(null, o.time === 'night' ? null : (o.time ?? callTime(incident, level)), !o.time);
    const world = createWorld(level, incident, {
      seed: o.seed,
      driverMode: o.driverMode ?? settings.driver,
      twists: o.twists ?? 'random',
      ragdoll: RAGDOLL_STYLES[(o.ragdoll ?? settings.ragdoll) as Settings['ragdoll']],
      equipment: EQUIPMENT,
      ...(o.horde ? { horde: true, bigJump: !!o.bigJump } : {}),
      ...(o.site ? { site: o.site } : {}),
      ...(o.k9 ? { k9: true } : {}),
      ...(o.boom ? { boom: o.boom } : {}),
      ...(o.temper ? { temper: o.temper } : {}),
      ...(o.personality ? { personality: o.personality } : {}),
      ...(o.record ? { record: o.record } : {}),
      ...(o.reason ? { storyVars: { reason: o.reason } } : {}),
    } as Parameters<typeof createWorld>[2]);
    // The call's site may add its own cars and lamps to the map.
    views.setLevel(world.level);
    for (const name of o.officers ?? []) addOfficer(world, name);
    if (o.car) {
      const p = level.points.patrolCarStart ?? { ...world.officer.pos, x: world.officer.pos.x - 1.6 };
      world.cars.push(newCar('unit', p, 0));
    }
    if (o.traffic) spawnAmbient(world, 8, 10);
    renderer.resetExposure();
    play.start(world);
  }
  function startShift({ tutorial, ragdoll, ...o }: ShiftOf): string {
    fresh();
    const shift = createShift(levelById('neighborhood'), {
      ...o,
      ...(tutorial ? { tutorial: incidentById(tutorial) } : {}),
      incidents: PLAY_INCIDENTS,
      ragdoll: RAGDOLL_STYLES[(ragdoll ?? settings.ragdoll) as Settings['ragdoll']],
      equipment: EQUIPMENT,
    });
    views.setLook(lookFor(o.mods ?? []), shift.time);
    views.setLevel(shift.patrol.level);
    renderer.resetExposure();
    play.startShift(shift);
    return shift.time;
  }
  /** A co-op call or shift starts (or you joined one under way). */
  function coopBegin(world: World, shift: Shift | null, me: number): void {
    // What is on the screen makes way first: a video, the review.
    tell('coopStarting');
    hand(null);
    fresh();
    views.setLook(
      lookFor(shift?.opts.mods as ModId[] | undefined),
      shift?.time ?? callTime(world.incident, world.level),
      !shift,
    );
    views.setLevel(world.level);
    renderer.resetExposure();
    if (shift) play.startShift(shift, coop);
    else play.start(world, coop);
    tell('coopStarted', !!shift, me, shift?.opts.mods ?? []);
    hand(null);
  }
  const coop = createCoop({
    onRoom: () => tell('room'),
    onSignal: (from, data) => void (elsewhere.heard?.(data) || voice.onSignal(from, data)),
    onStart: (world, me) => coopBegin(world, null, me),
    onStartShift: (shift, me) => coopBegin(shiftWorld(shift), shift, me),
    onShift: (shift) => play.replaceShift(shift),
    onWorld: (world) => play.replaceWorld(world),
    onError: (text) => tell('roomError', text),
    // Watching together: the host's video drives everyone's (playtest round 2).
    watching: () => mode === 'video' && menus.following,
    onWatch: (s) => tell('roomWatch', s),
    onEnd: () => tell('roomEnded'),
    onClose: () => tell('roomClosed'),
    onStranded: (why) => tell('stranded', why),
  });
  ledgerClock(() => (play.world ? play.world.t : null));
  const voice = createVoice(coop, () => play.world);
  elsewhere.room = () =>
    play.coop && coop.me >= 0
      ? { me: coop.me, all: coop.players.map((p) => ({ id: p.id, seat: p.oi })), tell: coop.signal }
      : null;

  // ---- What C# may ask for (ScriptDoors.cs has the other end of every one of these) ----
  type Pick = Parameters<typeof coop.host>[1];
  const can = {
    start,
    startShift,
    stop: () => play.stop(),
    pause: () => play.input.pause(),
    resume: () => play.input.resume(),
    mode: (m: Mode) => void (mode = m),
    settings(all: Settings) {
      const old = settings as unknown as Record<string, unknown>;
      // The same object: the play and the sound hold on to it. The keys only when they changed, for the display's labels.
      for (const name of Object.keys(old)) if (!(name in all)) delete old[name];
      for (const [name, v] of Object.entries(all)) if (Q(old[name]) !== Q(v)) old[name] = v;
      applyQuality();
    },
    dress(w: NonNullable<typeof wears>) {
      wears = w;
      dress();
    },
    level(id: string, plain: boolean) {
      if (plain) views.setLook(null);
      views.setLevel(levelById(incidentById(id).level));
    },
    tryOut: (level: Level | null) => setTryOut(level),
    memory: () => [
      renderer.gl.info.memory.geometries,
      renderer.gl.info.memory.textures,
      renderer.gl.info.programs?.length ?? 0,
    ],

    wake: () => initAudio(),
    scene: (s: Scene) => setScene(s),
    sting: (s: Sting) => sting(s),
    stopSpeech: () => stopSpeech(),
    markCall: () => markCall(),
    voicesLine: () => voicesLine(),
    sfx: (name: 'hoverTick' | 'click' | 'cardSlam' | 'cardStamp') => sfx[name](),
    browserVoice: () => browserVoiceOn(),
    setBrowserVoice: (on: boolean) => setBrowserVoice(on),

    host: (name: string, pick: Pick) => coop.host(name, pick),
    join: (code: string, name: string) => coop.join(code, name),
    roomStart: (pick: Pick | null) => coop.start(pick ?? undefined),
    roomStop: () => coop.stop(),
    stepOut: () => coop.stepOut(),
    stepIn: () => coop.stepIn(),
    leave: () => coop.leave(),
    watch: (s: Parameters<typeof coop.watch>[0]) => coop.watch(s),
    lagReport: () =>
      lagReport(coop.lag.summary(), {
        room: coop.code,
        players: coop.names.length,
        when: new Date(),
        fps: fps(),
      }),
    seat: () => savedSeat()?.code ?? null,
    comeBack: () => coop.comeBack(),
    keepForLater: () => keepForLater(),
    server: () => serverUrl(),
    useServer: (url: string | null) => useServer(url),
    joinLink: (code: string) => joinLink(code),
    health(id: number, url: string) {
      void fetch(url).then(
        (r) => tell('answer', id, r.ok),
        () => tell('answer', id, false),
      );
    },

    voiceStart: () => void voice.start(),
    voiceStop: () => voice.stop(),
    voiceSync: () => voice.sync(),
    mute: (id: string, on: boolean) => voice.mute(id, on),
    volume: (id: string, v: number) => voice.setVolume(id, v),

    video(rec: { film: number }, me: number, silent: boolean) {
      const k = kept(rec);
      video.start(k.rec, k.review, me, silent);
    },
    best(parts: (Omit<ReelPart, 'rec' | 'review'> & { rec: { film: number } })[], me: number) {
      initAudio();
      video.playBest(
        parts.map((p) => ({ ...p, ...kept(p.rec) })),
        me,
        () => void (quiet || tell('bestDone')),
      );
    },
    exitVideo() {
      quiet = true;
      try {
        video.exit();
      } finally {
        quiet = false;
      }
    },
    follow: (s: Parameters<typeof video.followWatch>[0]) => video.followWatch(s),
    buttons: (on: boolean) => video.chrome(on),
    bar: (what: keyof NonNullable<typeof bar.act>, with_?: unknown) =>
      (bar.act![what] as (x?: unknown) => void)(with_),
    cannotClip: () => clipUnsupported(),
    clip: (id: number, start: number, end: number, format: ClipFormat, background: boolean) =>
      made(id, (more) => video.makeClip({ start, end }, { ...more, format, background })),
    reel: (id: number, parts: (Omit<ReelPart, 'rec' | 'review'> & { rec: { film: number } })[], card: Parameters<typeof video.makeReel>[1], format: ClipFormat, me: number) =>
      made(id, (more) => video.makeReel(parts.map((p) => ({ ...p, ...kept(p.rec) })), card, { ...more, format, startCam: me })), // prettier-ignore
    still: (id: number, at: number, format: ClipFormat) =>
      made(id, async () => ({ blob: await video.makeStill(at, format), ext: 'png', seconds: 0 })),
    cancel: (id: number) => making.get(id)?.abort(),

    filmsSupported: () => bugClips.supported,
    bugFilm: (on: boolean, paused: boolean) => void (bugs = { on, paused }),
    takeBug(id: number) {
      void bugClips.take().then((c) => tell('answer', id, c && onDisk(c.blob, c.ext, c.seconds)));
    },
    callFilm: (paused: boolean) => void (filming = { paused }),
    takeCall(id: number) {
      filming = null;
      void callFilm.take().then((all) => tell('answer', id, all.map((c) => onDisk(c.blob, c.ext, c.seconds)))); // prettier-ignore
    },
    stopCall() {
      filming = null;
      callFilm.stop();
    },

    report(id: number, kind: 'bug' | 'rating' | 'scene', text: string, context: ReportContext) {
      const failed = { ok: false, reason: 'offline' };
      void sendReport({ kind, text, context } as Parameters<typeof sendReport>[0]).then(
        (r) => tell('answer', id, r),
        () => tell('answer', id, failed),
      );
    },
    sendFilm(
      id: number,
      text: string,
      film: { path: string; bytes: number },
      name: string,
      about: Record<string, string>,
      replay: { film: number } | null,
      replayName: string | null,
      waitMs: number,
    ) {
      // prettier-ignore
      const blob = films.get(film.path) ?? { path: film.path, size: film.bytes, type: 'video/mp4' };
      void (async () => {
        const data = replay && footage.has(replay.film) ? await zipJson(footage.get(replay.film)!.rec) : null;
        const more = data ? [{ filename: replayName ?? 'replay.json.gz', data }] : [];
        return sendClipToSentry(text, { blob: blob as unknown as Blob }, name, about, more, waitMs);
      })().then(
        (r) => tell('answer', id, r),
        () => tell('answer', id, null),
      );
    },
    count(what: BetaEvent, may: boolean) {
      allowed = may;
      beta.track(what);
    },
    flush(may: boolean) {
      allowed = may;
      beta.flush();
    },

    micOpen(id: number) {
      mics.mediaDevices.getUserMedia().then(
        (s) => {
          const ctx = new MicContext();
          const ears = ctx.createAnalyser();
          ears.fftSize = 1024;
          ctx.createMediaStreamSource(s).connect(ears);
          listening.set(id, {
            read(n) {
              const to = new Uint8Array(n);
              ears.getByteTimeDomainData(to);
              return to.join();
            },
            close() {
              s.getTracks().forEach((t) => t.stop());
              void ctx.close();
            },
          });
          tell('answer', id, true);
        },
        () => tell('answer', id, false),
      );
    },
    micLast: (id: number, n: number) => listening.get(id)?.read(n) ?? '',
    micClose(id: number) {
      listening.get(id)?.close();
      listening.delete(id);
    },
    testOpen(id: number) {
      void (tested ??= createCapture()).open().then((ok) => tell('answer', id, ok));
    },
    testBegin: () => tested?.begin(),
    testDecay: (dt: number) => tested?.decay(dt),
    testClose: () => tested?.close(),
    replayVoice: () => replayVoice(),
    setReplayVoice: (m: ReturnType<typeof replayVoice>) => setReplayVoice(m),
    deleteVoice: () => deleteAll(),

    freeMouse: () => hands.loose(),
    /** Once, before there are menus: what the game has to play. `files`: the player's own calls folder, or null. */
    contents(files: { file: string; text: string }[] | null) {
      const community = files && checkCallFiles(files, CATALOG);
      for (const c of community ?? [])
        if (c.ok && !CATALOG.incidents.some((i) => i.id === c.incident.id))
          CATALOG.incidents.push(c.incident);
      return {
        calls: PLAY_INCIDENTS,
        cases: CASE_INCIDENTS,
        real: REAL_CALLS,
        rideAlong: RIDE_ALONG_ID,
        catalog: CATALOG.incidents.map((i) => [i.id, i.level]),
        levels: RAW_LEVELS,
        full: FULL_COUNTS,
        secrets: TOWN_SECRETS,
        personalities: PERSONALITIES,
        community,
        build: BUILD_ID,
        system: navigator.userAgent,
        sends: sentryEnabled(),
        cannotClip: clipUnsupported(),
        films: bugClips.supported,
      };
    },
  };

  // ---- One picture ----
  let lastNow = 0;
  function frame(dt: number, now: number): void {
    const ms = lastNow ? now - lastNow : FRAME_BUDGET_MS;
    lastNow = now;
    if (settings.quality === 'auto' && (mode === 'play' || mode === 'video')) {
      const q = governor.frame(ms);
      if (q) applyPreset(QUALITY[q]);
    }
    if (menus.voices) updateClipMics();
    hand({ dt, now });
    bugClips.tick(ms, bugs.on, bugs.paused);
    if (filming) callFilm.tick(ms, filming.paused);
    if (mode === 'play') {
      if (play.frame(dt)) {
        if (play.shift) finishShift(play.shift);
        else if (play.world) finish(play.world);
      }
      if (play.coop) voice.update();
      return;
    }
    if (mode === 'clip') return;
    // A clip is being made behind the review: the picture is its to draw on until it is done.
    if (menus.making && mode === 'review') return;
    if (mode === 'video') {
      video.tick(dt);
      video.render(dt);
      return;
    }
    title(dt, now);
  }
  /** Slow drift behind the menu, from the level's `menuCam` towards `menuLook` (or the start point). */
  function title(dt: number, now: number): void {
    const cam = views.camera;
    const t = now / 1000;
    views.level.strobe(t);
    const pts = mission().level.points;
    const from = pts.menuCam ?? { x: -1.2, y: 1.45, z: -7 };
    const look = pts.menuLook ?? pts.playerStart;
    cam.position.set(from.x + Math.sin(t * 0.07) * 1.5, from.y, from.z + Math.sin(t * 0.05) * 1.2);
    cam.lookAt(look.x, look.y || 1, look.z);
    views.flashes.update(dt);
    // Nothing is held out in front of the title screen, and the chest light stays off.
    play.chest.set(0, 0, 0, 0, 0, false);
    play.chest.camOff(0, 0, 0);
    const probing = settings.quality === 'auto' && !probe.done;
    // A film covers all of this; only the speed check still needs it drawn.
    if (menus.covers && !probing) return;
    // The last call's people aren't extras here.
    const people = [views.driver, ...views.extras, ...views.civilians].filter((h) => h.root.visible);
    for (const h of people) h.root.visible = false;
    const t0 = probing ? performance.now() : 0;
    renderer.render(
      views.scene,
      cam,
      { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: false, fade: 0 },
      dt,
    );
    for (const h of people) h.root.visible = true;
    if (!probing) return;
    renderer.gl.getContext().finish();
    const work = probe.feed(performance.now() - t0);
    if (work === null) return;
    governor.reset(presetFromProbe(work, gpuName()));
    applyPreset(preset());
  }

  return {
    frame,
    views,
    settings,
    renderer,
    coop,
    play,
    ready: renderer.prewarm(views.scene, views.camera).catch(() => undefined),
    /** The same names as in app.ts, for the checks. A film is made without these menus. */
    host: {
      mode: () => mode,
      world: () => play.world,
      start: (o: Partial<StartOf>) => start({ seed: Math.floor(Math.random() * 2147483648), ...o }),
      advance: (s: number) => play.advance(s),
      get testInput() {
        return play.testInput;
      },
      set testInput(p) {
        play.testInput = p;
      },
    },
    /** C# asks for something: `[name, ...]`. Gives what came of it, and what of the state is different now. */
    menus(text: string): string {
      const [name, ...how] = JSON.parse(text) as [string, ...unknown[]];
      const r = run(name, how);
      return `{"r":${(r === undefined ? null : Q(r)) ?? 'null'}${stand(null)}}`;
    },
    /** For the check: how long one picture's text takes to make, in thousandths of a second. */
    cost(times: number): number {
      const from = Date.now();
      for (let i = 0; i < times; i++) stand({ dt: 0.016, now: lastNow });
      return (Date.now() - from) / times;
    },
  };
}
