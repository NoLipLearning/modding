import type { GestureId } from './render/gestures';
import { createVisualAudit } from './render/visualAudit';
import { photoTools } from './photo';
import { showDuelToast, showFoundToast, showSearchToast } from './ui/searchToast';
import { clearCallToasts, showCode4Toast } from './ui/code4Toast';
import { createHordeHud, hordeFound } from './hordeHud';
import { createRaccoonHud } from './raccoonHud';
import { buildItemSet } from './render/itemModels';
import {
  callTime,
  SHIFT_NAMES,
  SHIFT_TAGLINES,
  siteLevel,
  TOWN_SECRETS,
  type SimEvent,
  type TownSecret,
} from '@ci/shared';
import * as THREE from 'three';
import {
  addOfficer,
  clearAt,
  computeReview,
  shiftAwards,
  createShift,
  LONG_SHIFT_LENGTH,
  createWorld,
  rookieBot,
  PERSONAS,
  type PersonaId,
  dailyMods,
  dailySeed,
  MODIFIERS,
  shiftWorld,
  newCar,
  spawnAmbient,
  driverSkeleton,
  hitVolumes,
  tripping,
  officerEye,
  lineOfSight,
  toRecording,
  type ModId,
  type Recording,
  type Review,
  type Shift,
  choicesFor,
  type PlayerInput,
  type World,
  ACT_S,
  actRole,
  actRolling,
  actSpot,
  type MissionPick,
} from '@ci/sim';
import {
  CASE_INCIDENTS,
  FULL_COUNTS,
  EQUIPMENT,
  incidentById,
  REAL_CALLS,
  levelById,
  PLAY_INCIDENTS,
  RAGDOLL_STYLES,
  RIDE_ALONG_ID,
} from './content';
import { elsewhere } from './render/elsewhere';
import { createRenderer } from './render/renderer';
import { createWorldViews } from './views';
import type { HumanView } from './render/humanView';
import { bindMenu } from './ui/menu';
import { bindUiScale, uiScale } from './ui/uiScale';
import { bindPause } from './ui/pause';
import {
  hideReview,
  revealReview,
  showAutoReplay,
  showReview,
  type BestNote,
  type CaseNote,
} from './ui/review';
import { copyText, createClipPanel } from './ui/clipUi';
import { clipUnsupported } from './video/clipEncoder';
import { clipFormat } from './video/clipFormat';
import { downloadBlob } from './video/export';
import { showShiftReport, type ShiftEndingNote } from './ui/shiftReport';
import { bindDevTools } from './ui/devTools';
import { createSecretWatch, showSecretToast } from './ui/secrets';
import { bindDailyPanel, bindDailyStrip, bindMutators, hideShiftCard, showShiftCard } from './ui/daily';
import { todayUtc } from './daily';
import { lookFor } from './render/style';
import { loadSettings, saveSettings, type Settings } from './settings';
import { desktop, firstAppRun } from './desktop';
import { isCommunity } from '@ci/shared';
import { createBeta, NOTICE_KEY, quitWhere, SEND_EVERY } from './beta';
import { DEMO, DEMO_SHIFTS, showDemoEnd } from './demo';
import { bindWelcome } from './ui/welcome';
import { addQuestions } from './ui/questions';
import { fillCredits } from './ui/credits';
import { bindCommunity } from './ui/community';
import { mountEditor } from './editor/mount';
import { installDebugApi, type DebugHost, type StartOpts } from './debugApi';
import { assetStatus } from './render/assets';
import { createPlay } from './play';
import {
  audioLog,
  gameAudioStream,
  initAudio,
  updateClipMics,
  sceneLevels,
  setScene,
  setVolumes,
  sting,
} from './audio/sfx';
import {
  clipFileName,
  createBugClipRecorder,
  createCallRecorder,
  downloadClip,
  zipJson,
  type BugClip,
} from './bugClip';
import { keyLabel, resolveKeys } from './keys';
import { makeWay } from './ui/makeWay';
import { bindRateCalls, type Played } from './ui/rateCalls';
import { actSleeve, bindActCard, bindActPicks, createActHud, sendScene, type ActedFilm } from './ui/actScene';
import { sendClipToSentry } from './sentry';
import { clipStats } from './audio/clips';
import {
  clearLedger,
  ledger,
  ledgerClock,
  markCall,
  summary as soundSummary,
  voicesLine,
} from './audio/ledger';
import { sampleStats } from './audio/samples';
import { createPerfGovernor, createProbe, FRAME_BUDGET_MS, presetFromProbe } from './perf';
import {
  beginDaily,
  dailyVsBest,
  caseStamp,
  careerText,
  casesUnlockedByDev,
  withCaseStamp,
  withDevCases,
  hintUses,
  loadSave,
  recordRun,
  recordShift,
  rideAlongDone,
  isFirstShift,
  shiftBonuses,
  type DailyRun,
  foundSecrets,
  withSecret,
  withTutorial,
  writeSave,
} from './saves';
import { radioStrip } from './hud/draw';
import type { HintId } from './hud/hints';
import { bindSaveTools } from './ui/saveTools';
import { bindCareer } from './ui/career';
import { bindBackdrop } from './ui/backdrop';
import { bindCases, caseOpen } from './ui/cases';
import { bindRealCalls } from './ui/realCalls';
import { showRealSources } from './ui/realSources';
import type { XpShown } from './ui/xp';
import { tomorrowLines } from './ui/tomorrow';
import { setLivery } from './render/car';
import type { HandLook } from './render/handSculpt';
import { setSleeveColor } from './render/weaponModels';
import { setRankNow, uniformOf, wearable } from './cosmetics';
import {
  hordeCivilians,
  callEnding,
  endingsFound,
  headlineFor,
  isFinished,
  rankIndex,
  stampCase,
  xpProgress,
} from '@ci/sim';
import { pickBestMoment, pickMoments, planBest, type Moment } from '@ci/director';
import { presetKey, QUALITY, type QualityPreset } from './quality';
import { sculptStats, setSculptQuality } from './render/sculpt';
import { stopSpeech } from './audio/speech';
import { createVideoPlayer, type ClipResult, type ReelPart } from './video/player';
import { createCoop } from './net/coop';
import { keepForLater, savedSeat } from './net/savedSeat';
import { createVoice } from './net/voice';
import { coopHudText } from './ui/coopHud';
import { teammateRows } from './ui/voiceUi';
import { BUILD_ID, installCrashReporter, isHostedGame, sendReport, type ReportContext } from './report';
import { renderLagPanel } from './ui/lagPanel';
import { lagReport } from './net/lag';
import { bindCoopPanel } from './ui/coopPanel';

/** Spike Strip in the co-op room's call list: not a call but a shift with only the chase in it. */
const SPIKE_STRIP = 'spike-strip';

/** Where a rendered body stands and whether it is on show (test hook). */
const onShow = (h: HumanView) => ({ visible: h.root.visible, x: h.root.position.x, z: h.root.position.z });

export type Mode = 'menu' | 'play' | 'review' | 'video' | 'clip';

export function createApp(screen: HTMLCanvasElement) {
  const settings: Settings = loadSettings();
  const governor = createPerfGovernor(
    settings.quality === 'auto' || settings.quality === 'custom' ? 'medium' : settings.quality,
  );
  /** The graphics in force: a preset, the governor's pick (Auto) or the player's own mix (Custom). */
  const preset = (): QualityPreset =>
    settings.quality === 'custom'
      ? settings.custom
      : QUALITY[settings.quality === 'auto' ? governor.quality : settings.quality];
  // Sculpted bodies are meshed once at a grid size; low detail uses a coarser one (for bodies made from now on).
  setSculptQuality(preset().sculpt);
  const renderer = createRenderer(screen, preset());
  /** What the graphics card is holding: the developer menu's memory check reads this. */
  const graphicsMemory = () => ({
    geometries: renderer.gl.info.memory.geometries,
    textures: renderer.gl.info.memory.textures,
    programs: renderer.gl.info.programs?.length ?? 0,
  });
  /** The selected call and its level. */
  const mission = () => {
    const incident = incidentById(settings.mission);
    return { incident, level: levelById(incident.level) };
  };
  const views = createWorldViews(mission().level, renderer.gl.capabilities.getMaxAnisotropy());
  const play = createPlay({
    views,
    renderer,
    settings,
    screen,
    rideAlongDone: () => rideAlongDone(save),
    dressHands: (look) => {
      if (look) setSleeveColor(actSleeve(look));
      else applyCosmetics();
    },
    hints: {
      enabled: () => settings.hints,
      uses: (id: HintId) => hintUses(save, id),
      use: (id: HintId) => {
        save = withTutorial(save, `hint.${id}`, hintUses(save, id) + 1);
        writeSave(save);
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
  const applyUiScale = bindUiScale(settings);
  const applyQuality = () => {
    applyUiScale();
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
  let save = loadSave();
  const career = document.getElementById('careerLine');
  /** Dresses the officer, sleeves and patrol car in what the player picked and has unlocked. */
  const applyCosmetics = () => {
    const rank = xpProgress(save.career.xp).rank;
    setRankNow(rank);
    const w = wearable(save.cosmetics, rank);
    const u = uniformOf(w.uniform);
    setLivery(w.livery);
    setSleeveColor(u.sleeve);
    views.setUniform(u.top, u.bottom);
  };
  let careerUi: { refresh(): void } | null = null;
  let caseBoard: { refresh(): void } | null = null;
  let realCalls: ReturnType<typeof bindRealCalls> | null = null;
  /** What the co-op room plays when it is not an ordinary call: a case, a Real Call or the Spike Strip chase. */
  let coopPickId: string | null = null;
  const daily = { start: () => startShift({ daily: todayUtc() }) };
  const refreshPanel = bindDailyPanel(document.getElementById('dailyPanel')!, daily);
  const refreshStrip = bindDailyStrip(document.getElementById('dailyStrip')!, daily);
  const refreshDaily = (s: typeof save) => {
    refreshPanel(s);
    refreshStrip(s);
  };
  const syncMutators = bindMutators(
    document.getElementById('mutatorList')!,
    () => settings.mutators,
    (mods) => {
      settings.mutators = mods;
      saveSettings(settings);
    },
    MODIFIERS,
  );
  /** Menu bits that follow the save (set once the menu exists). */
  let onSaveShown: () => void = () => {};
  const showCareer = () => {
    onSaveShown();
    applyCosmetics();
    careerUi?.refresh();
    caseBoard?.refresh();
    realCalls?.refresh();
    refreshDaily(save);
    if (!career) return;
    career.hidden = save.career.calls === 0;
    career.textContent = careerText(save, mission().incident.id);
  };
  showCareer();
  careerUi = bindCareer(
    () => save,
    (kind, id) => {
      save = { ...save, cosmetics: { ...save.cosmetics, [kind]: id } };
      writeSave(save);
      showCareer();
    },
  );
  bindSaveTools(
    () => save,
    (s) => {
      save = s;
      showCareer();
    },
  );
  applyQuality();
  let mode: Mode = 'menu';
  const video = createVideoPlayer({
    views,
    renderer,
    chest: play.chest,
    gore: play.gore,
    mist: play.mist,
    wires: play.tasers.wires,
    screen,
    faceBlur: () => settings.faceBlur,
    onShare: (r) => void shareClip(r),
    onExit: () => {
      if (hostingWatch()) coop.watch({ on: false, t: 0, paused: false });
      // A guest who closes the shared video stays out of it until the host's next one.
      if (following) declined = true;
      following = false;
      mode = 'review';
      setScene('quiet');
      if (lastShift) showShiftReport(lastShift, shiftHandlers, lastGain, lastDaily, lastTomorrow);
      else if (lastReview) {
        showReview(lastReview, reviewHandlers, bestNote, lastGain);
        schedulePrep();
      }
      labelAgain();
    },
  });
  let lastWorld: World | null = null;
  /** Following the co-op host's video (it opened because theirs did). */
  let following = false;
  let watchClock = 0;
  let sentWatch: ReturnType<typeof video.watchState> | undefined;
  let declined = false;
  /** The host of a co-op room watching their call's video: the room watches along. */
  const hostingWatch = () =>
    coop.isHost && (!!coop.world || !!coop.shift) && (coop.status === 'ended' || coop.status === 'lobby');
  /** The shift just finished (its report is up), else null. */
  let lastShift: Shift | null = null;
  let lastReview: Review | null = null;
  let bestNote: BestNote | undefined;
  /** The XP the call or shift just finished paid (none for the ride-along). */
  let lastGain: XpShown | undefined;

  /** The ride-along tutorial: the sergeant's scripted call, with a compliant driver and no twists. */
  const startRideAlong = () => start({ rideAlong: true });
  // The Spike Strip mission: just the pursuit, the crash, and the driver (Eric, Dec 12).
  document
    .getElementById('spikeBtn')
    ?.addEventListener('click', () => start({ shift: { pursuitRun: true } }));
  document.getElementById('swarmBtn')?.addEventListener('click', () => start({ mission: 'data-center' }));
  /** Done or skipped: the title screen stops pushing it. */
  const markRideAlong = () => {
    save = withTutorial(save, 'rideAlong', true);
    writeSave(save);
    menu.setRideAlongDone(true);
  };

  const menu = bindMenu(
    settings,
    PLAY_INCIDENTS,
    () => {
      saveSettings(settings);
      applyQuality();
      views.setLevel(mission().level);
      showCareer();
    },
    () => start({}),
    (id) => start({ mission: id, ...(id === 'traffic-stop' ? { stop: devTools.stop() } : {}) }),
    startRideAlong,
    () => startShift(),
    { current: preset },
    {
      cases: CASE_INCIDENTS,
      others: [
        { label: 'Real Calls', calls: REAL_CALLS.map((c) => ({ id: c.id, title: c.title.split(':')[0]! })) },
        { label: 'Chase', calls: [{ id: SPIKE_STRIP, title: 'Spike Strip' }] },
      ],
      get: () => coopPickId,
      set: (id) => (coopPickId = id),
      open: (id) => {
        const c = incidentById(id).case;
        return !!c && caseOpen(c, save);
      },
    },
  );
  fillCredits(document.getElementById('creditsBody'));
  // Plan 13: "Mandatory Overtime". Five clicks on the title's badge within 3 s, or the dev menu.
  const hordeHud = createHordeHud(() => graphicsMemory());
  const raccoonHud = createRaccoonHud();
  // Hosting a co-op room still in the lobby: the whole room goes into the arena together.
  const startHordeRun = () =>
    coop.isHost && (coop.status === 'lobby' || coop.status === 'ended')
      ? coop.start(hordePick())
      : start({ horde: true, driverMode: 'comply' });
  {
    const badge = document.querySelector<HTMLElement>('section.home .eyebrow');
    let clicks: number[] = [];
    badge?.addEventListener('click', () => {
      const now = performance.now();
      clicks = [...clicks.filter((t) => now - t < 3000), now];
      if (clicks.length >= 5) {
        clicks = [];
        startHordeRun();
      }
    });
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'devCall';
    b.textContent = 'Mandatory Overtime (horde)';
    b.addEventListener('click', startHordeRun);
    document.getElementById('devCalls')?.prepend(b);
  }
  const hordeToast = (text: string) => {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText =
      'position:fixed;bottom:40px;left:50%;transform:translateX(-50%);z-index:50;background:#111d;color:#ffd23f;' +
      'padding:10px 18px;border-radius:8px;font:600 16px sans-serif';
    document.body.append(t);
    setTimeout(() => t.remove(), 6000);
  };
  // Call files from the desktop app's calls folder (plan D6).
  bindCommunity(document.getElementById('communityCalls'), (id) => {
    menu.hide();
    start({ mission: id, driverMode: 'random', twists: 'random' });
  });
  /** Picks it for the co-op room and opens the co-op screen. */
  const hostCoop = (id: string) => {
    coopPickId = id;
    menu.go('coop');
  };
  document.getElementById('spikeCoopBtn')?.addEventListener('click', () => hostCoop(SPIKE_STRIP));
  document.getElementById('swarmCoopBtn')?.addEventListener('click', () => hostCoop('data-center'));
  caseBoard = bindCases(document.getElementById('caseBoard')!, {
    cases: CASE_INCIDENTS,
    save: () => save,
    play: (id) => start({ mission: id, driverMode: 'random', twists: 'random' }),
    hostCoop,
  });
  caseBoard.refresh();
  realCalls = bindRealCalls(document.getElementById('realGrid')!, {
    calls: REAL_CALLS,
    save: () => save,
    play: (id) => start({ mission: id, driverMode: 'asHappened', twists: 'asHappened' }),
    hostCoop,
  });
  realCalls.refresh();
  showRealSources(document.getElementById('devRealSources')!, REAL_CALLS);
  menu.setRideAlongDone(rideAlongDone(save));
  /** Developer menu tools for the newer systems (traffic stop overrides, shift quick start, career). */
  const devTools = bindDevTools({
    trafficStop: PLAY_INCIDENTS.find((i) => i.id === 'traffic-stop'),
    startShift: (o) => start({ shift: {}, ...o }),
    xp: () => save.career.xp,
    setXp: (xp) => {
      save = { ...save, career: { ...save.career, xp } };
      writeSave(save);
      showCareer();
    },
    allCases: () => casesUnlockedByDev(save),
    setAllCases: (on) => {
      save = withDevCases(save, on);
      writeSave(save);
      showCareer();
    },
    resetRideAlong: () => {
      save = withTutorial(save, 'rideAlong', false);
      writeSave(save);
      menu.setRideAlongDone(false);
    },
    memory: () => graphicsMemory(),
    voices: () => voicesLine(),
    modifiers: MODIFIERS,
    bindModList: (root, get, set) => bindMutators(root, get, set, MODIFIERS),
  });
  onSaveShown = () => {
    menu.setFirstShift(isFirstShift(save));
    devTools.refresh();
  };
  onSaveShown();
  document.getElementById('shiftOptBtn')?.addEventListener('click', syncMutators);
  syncMutators();

  // Browsers start sound only from a click or key press: the first one on the title screen
  // starts the menu music.
  const wakeAudio = () => {
    removeEventListener('pointerdown', wakeAudio, true);
    removeEventListener('keydown', wakeAudio, true);
    initAudio();
  };
  addEventListener('pointerdown', wakeAudio, true);
  addEventListener('keydown', wakeAudio, true);

  /** How the solo call or shift under way was started (seed included), so Restart can run it again. */
  let lastRun: StartOpts = {};
  /** The same run with a new seed (a Daily Shift keeps the day's own, and plays as practice). */
  const freshSeed = (o: StartOpts): StartOpts => {
    const { seed: _old, ...rest } = o;
    return rest;
  };
  /** What a bug or crash report carries, so the developers can replay it. */
  const reportContext = (): ReportContext => {
    const w = play.world;
    return {
      build: BUILD_ID,
      mode,
      call: w?.incident.id,
      seed: w?.seed ?? lastRun.seed,
      shift: play.shift ? `seed ${play.shift.seed}, ${Math.round(play.shift.t)} s in` : undefined,
      at: w ? `${Math.round(w.t)} s into the call` : undefined,
      coop: play.coop
        ? `room ${coop.code}, ${coop.names.length} players, ${coop.lag.summary().verdict}`
        : undefined,
      fps: governor.avgMs > 0 ? Math.round(1000 / governor.avgMs) : undefined,
      graphics: settings.quality,
      browser: navigator.userAgent,
      screen: `${innerWidth}x${innerHeight}`,
      // Inside the desktop app: its version and the latest lines of its own log (plan D3).
      ...(desktop()?.logTail ? { appLog: desktop()!.logTail!().slice(-3000) } : {}),
    };
  };
  if (isHostedGame() && !new URLSearchParams(location.search).has('test'))
    installCrashReporter(reportContext);
  // Anonymous beta numbers (plan B2): off in test runs unless a test asks (?beta=1), and whenever the
  // player turns "Share anonymous numbers" off.
  const params = new URLSearchParams(location.search);
  const betaAllowed = !params.has('test') || params.has('beta');
  const beta = createBeta({ enabled: () => betaAllowed && settings.shareNumbers });
  beta.track({ type: 'session' });
  setInterval(() => beta.flush(), SEND_EVERY * 1000);
  addEventListener('pagehide', () =>
    beta.close(quitWhere(mode, !!play.shift, !!play.shift?.opts.tutorial, !!play.shift?.call)),
  );
  const notice = document.getElementById('betaNotice');
  const noticeDone = () => {
    try {
      localStorage.setItem(NOTICE_KEY, '1');
    } catch {
      /* private window: shown again next time */
    }
    if (notice) notice.hidden = true;
  };
  try {
    if (notice && betaAllowed && settings.shareNumbers && !localStorage.getItem(NOTICE_KEY))
      notice.hidden = false;
  } catch {
    /* no storage */
  }
  document.getElementById('betaNoticeOk')?.addEventListener('click', noticeDone);
  // Getting in (plan B4): beta stamp, what's new for returning players, browser warnings.
  bindWelcome({ build: BUILD_ID, returning: save.career.calls + save.career.shifts > 0 });
  // The desktop app's first launch offers to bring a browser career over (plan D3).
  const bring = document.getElementById('bringSave');
  if (bring && firstAppRun) bring.hidden = false;
  document.getElementById('bringSaveOk')?.addEventListener('click', () => bring && (bring.hidden = true));
  document.getElementById('betaNoticeOff')?.addEventListener('click', () => {
    settings.shareNumbers = false;
    saveSettings(settings);
    const off = document.getElementById('shareNumbersOff') as HTMLInputElement | null;
    if (off) off.checked = true;
    noticeDone();
  });
  /** Test only: seeds handed out in order to runs started without one (the first-hour run replays). */
  const pinnedSeeds: number[] = [];
  const withSeed = (o: StartOpts): StartOpts => ({
    ...o,
    seed: o.seed ?? pinnedSeeds.shift() ?? Math.floor(Math.random() * 2 ** 31),
  });

  /** Bug clips: the last 10-20 s of play, picture and sound, ready for a bug report (F8). */
  const bugClips = createBugClipRecorder(screen, gameAudioStream);
  let pendingClip: Promise<BugClip | null> | null = null;
  const bugSaveCopy = document.getElementById('bugSaveCopy') as HTMLInputElement | null;
  const bugClipNote = document.getElementById('bugClipNote');
  const showClipNote = async () => {
    if (!bugClipNote) return;
    const wrap = bugClipNote.closest<HTMLElement>('.bugClip');
    if (!pendingClip) {
      bugClipNote.textContent = !settings.bugClips
        ? 'Bug clips are off (Settings), so no video goes with this one.'
        : lastRun.rate
          ? 'The whole call is being filmed for its score, so no extra video goes with this one.'
          : !(mode === 'play' && play.world)
            ? 'Not in a call, so no video goes with this one. Just tell us what happened.'
            : bugClips.supported
              ? 'No clip this time: the recording starts a few seconds into a call.'
              : "This browser can't record the game, so no video goes with this one.";
      if (wrap) wrap.dataset.has = 'no';
      return;
    }
    bugClipNote.textContent = 'Saving the last seconds of video…';
    const c = await pendingClip;
    bugClipNote.textContent = c
      ? `Video of the last ${Math.round(c.seconds)} seconds is attached (${(c.blob.size / 1e6).toFixed(1)} MB, with sound).`
      : 'The video could not be saved this time.';
    if (wrap) wrap.dataset.has = c ? 'yes' : 'no';
  };
  /** A whole call or scene is twenty megabytes or more: a slow line needs its time. */
  const FILM_WAIT_MS = 5 * 60_000;
  /** Rate the calls: the film of the call being scored, and what was played in it. */
  const callFilm = createCallRecorder(screen, gameAudioStream);
  let rated: { film: Promise<BugClip[]>; world: World } | null = null;
  const sendRating = async (p: Played): Promise<{ ok: boolean; message: string }> => {
    const clips = (await rated?.film) ?? [];
    const w = rated?.world;
    const call = incidentById(p.id);
    const words = p.text || '(no comment)';
    const about = {
      build: BUILD_ID,
      call: p.id,
      title: call.title.split(':')[0],
      score: p.score,
      favorite: p.fav,
      seed: w?.seed,
      driver: lastRun.driverMode,
      seconds: w ? Math.round(w.t) : undefined,
      ending: lastReview?.outcome,
      grade: lastReview?.grade,
    };
    // What everybody did, so the call can be watched again from any side.
    const replay = w ? await zipJson(toRecording(w)) : null;
    const sent: string[] = [];
    let saved = false;
    for (const [i, c] of clips.entries()) {
      const name = clipFileName(c.ext).replace('bug', `${p.id}${clips.length > 1 ? `-part${i + 1}` : ''}`);
      const id = await sendClipToSentry(
        `${about.title}: ${p.score} of 10. ${words}`,
        c,
        name,
        about,
        replay && i === 0
          ? [{ filename: `${p.id}-replay.json.gz`, data: replay, contentType: 'application/gzip' }]
          : [],
        FILM_WAIT_MS,
      );
      if (id) sent.push(id);
      if (p.copy || !id) {
        downloadClip(c, name);
        saved = true;
      }
    }
    const film = clips.length
      ? `${clips.map((c) => `${c.seconds} s, ${(c.blob.size / 1e6).toFixed(1)} MB`).join(' + ')}${sent.length ? `, Sentry feedback ${sent.join(', ')}` : ', not uploaded'}`
      : 'none';
    const r = await sendReport({ kind: 'rating', text: words, context: { ...about, film } });
    const inDownloads = saved ? ' The video is in your Downloads.' : '';
    return r.ok
      ? { ok: true, message: `Sent.${inDownloads}` }
      : { ok: false, message: `${r.reason} Your score is kept on this computer.${inDownloads}` };
  };
  const rateUi = bindRateCalls(document.getElementById('rateGrid')!, document.getElementById('rateAsk')!, {
    calls: [...REAL_CALLS, ...PLAY_INCIDENTS, ...CASE_INCIDENTS],
    play: (id) => {
      const how = incidentById(id).real ? 'asHappened' : 'random';
      start({ mission: id, driverMode: how, twists: how, rate: true });
    },
    send: sendRating,
    list: () => {
      rated = null;
      toMenu();
      menu.go('rate');
    },
  });
  /** Acting out a scene: the clock over the picture, the film, and the card that sends it. */
  const actHud = createActHud();
  let acted: ActedFilm | null = null;
  const actName = (c: BugClip) => clipFileName(c.ext).replace('bug', 'scene');
  const actCard = bindActCard(document.getElementById('actAsk')!, {
    send: async (text) => {
      const words = text || '(no comment)';
      const about = { build: BUILD_ID, spot: acted?.spot, role: acted?.role };
      const r = await sendScene(acted, words, {
        film: (c) =>
          sendClipToSentry(`Acted scene, ${about.spot}: ${words}`, c, actName(c), about, [], FILM_WAIT_MS),
        words: (film) => sendReport({ kind: 'scene', text: words, context: { ...about, film } }),
      });
      if (r.ok) acted = null;
      return r;
    },
    save: async () => {
      const clips = (await acted?.film) ?? [];
      for (const c of clips) downloadClip(c, actName(c));
      return clips.length ? 'Saved in your Downloads.' : 'There is no film to save.';
    },
    leave: () => {
      acted = null;
    },
  });
  /** The scene is over (or the host stopped it): the film goes to the card, never anywhere by itself. */
  const endScene = (world: World) => {
    const mine = (play.coop?.me ?? 0) === 0;
    const seconds = ACT_S - (world.act?.left ?? ACT_S);
    const film = mine && seconds > 5 ? callFilm.take() : null;
    callFilm.stop();
    play.stop();
    stopSpeech();
    toCoop();
    if (film) {
      const spot = actSpot(world.opts.act?.spot).name;
      const role = actRole(world, 1)?.name ?? '';
      acted = { film, spot, role, sent: new Map() };
      actCard.ask({ seconds, spot, role });
    } else if (!mine && seconds > 5) actCard.done();
  };
  /**
   * F8, or the bug button that is always in the bottom right, opens the bug report: in a call it
   * pauses first (the clip is kept); anywhere else (menus, lobby, results) it opens on its own.
   */
  let bugOnPause = false;
  const openBugReport = () => {
    // A new report never carries the last one's video, even if no frame was drawn since that closed.
    if (!pauseUi.visible) pendingClip = null;
    if (mode === 'play' && play.world) {
      if (pauseUi.visible) pauseUi.openBug();
      else {
        bugOnPause = true;
        play.input.pause();
      }
    } else if (!pauseUi.visible) pauseUi.openBugAlone();
  };
  addEventListener(
    'keydown',
    (e) => {
      if (e.code !== 'F8' || e.repeat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openBugReport();
    },
    true,
  );
  const bugHint = document.getElementById('bugHint');
  const bugView = document.querySelector<HTMLElement>('#pause section[data-view="bug"]');
  bugHint?.addEventListener('click', (e) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).blur();
    openBugReport();
  });

  const pauseUi = bindPause(
    settings,
    () => {
      saveSettings(settings);
      applyQuality();
    },
    {
      report: async (text) => {
        // The clip of the last seconds (taken when the bug screen opened): saved to the player's
        // Downloads and sent to Sentry, whose id goes in the GitHub issue.
        const clip = pendingClip ? await pendingClip : null;
        pendingClip = null;
        const ctx = reportContext();
        let clipNote = '';
        if (clip) {
          const name = clipFileName(clip.ext);
          const copy = bugSaveCopy?.checked !== false;
          if (copy) downloadClip(clip, name);
          const id = await sendClipToSentry(text, clip, name, {
            build: BUILD_ID,
            call: String(ctx.call ?? ''),
            seed: String(ctx.seed ?? ''),
          });
          if (!id && !copy) downloadClip(clip, name);
          const mb = (clip.blob.size / 1e6).toFixed(1);
          ctx.clip = `${clip.seconds} s, ${mb} MB, ${name}${id ? `, Sentry feedback ${id}` : ", not uploaded (saved on the player's computer)"}`;
          clipNote = id ? ' The video clip went with it.' : ` The clip is in your Downloads as ${name}.`;
        }
        const r = await sendReport({ kind: 'bug', text, context: ctx });
        if (r.ok)
          return {
            ok: true,
            message: `${r.issue ? `Sent as report #${r.issue}.` : 'Sent.'}${clipNote} Thank you!`,
          };
        // No server to take it: copy it, so it can be pasted to the developers instead.
        const copied = await navigator.clipboard
          ?.writeText(`${text}\n\n${JSON.stringify(reportContext(), null, 1)}`)
          .then(
            () => true,
            () => false,
          );
        return {
          ok: false,
          message: `${r.reason}${copied ? ' Your report is copied: paste it to us instead.' : ''}`,
        };
      },
      resume: () => play.input.resume(),
      openBug: () => {
        // Freeze the clip the moment the bug screen opens, so it shows the bug, not the typing.
        if (!pendingClip && bugClips.recording) pendingClip = bugClips.take();
        void showClipNote();
      },
      restart: (sameSeed) => start(sameSeed ? lastRun : freshSeed(lastRun)),
      skip: () => {
        markRideAlong();
        pauseUi.hide();
        pendingClip = null;
        play.stop();
        stopSpeech();
        toMenu();
      },
      quit: () => {
        pauseUi.hide();
        // A clip taken but not sent belongs to the call being left, not to the next bug report.
        pendingClip = null;
        const inCall = !!play.coop && coop.status === 'playing';
        if (inCall && coop.isHost && play.world?.act) {
          coop.stop();
          endScene(play.world);
          return;
        }
        play.stop();
        stopSpeech();
        // Co-op: back to the room's lobby, not out of the room (playtest round 2). The host ends
        // the call for everyone; a guest steps out and joins the next one.
        if (inCall) {
          if (coop.isHost) coop.stop();
          else coop.stepOut();
          toMenu();
          panel.status(
            coop.isHost
              ? 'Call ended. Start the next one when everyone is ready.'
              : 'You stepped out. Your officer waits for you, out of harm.',
          );
          return;
        }
        leaveRoom();
        toMenu();
      },
    },
  );

  function leaveRoom(): void {
    if (coop.status === 'idle') return;
    voice.stop();
    coop.leave();
    panel.refresh();
    panel.status('');
  }

  function start(o: StartOpts): void {
    leaveRoom();
    initAudio();
    hideReview();
    o = withSeed(o);
    lastRun = o;
    callFilm.stop();
    rateUi.hide();
    markCall();
    if (o.shift || o.daily || o.rideAlong) return startShift(o);
    beta.track({ type: 'start', what: o.mission && incidentById(o.mission).case ? 'case' : 'quick' });
    const driverMode = o.driverMode ?? settings.driver;
    let { incident, level } = mission();
    if (o.mission) {
      incident = incidentById(o.mission);
      level = levelById(incident.level);
    }
    if (o.levelId && o.site) level = levelById(o.levelId);
    else if (o.levelId) {
      level = levelById(o.levelId);
      const driver = { ...incident.roles.driver, onFoot: true, seat: o.suspectAt ?? 'playerStart' };
      // Borrow the level's own site kind so any call can run there.
      const kind = level.sites?.[0]?.kinds[0] ?? incident.site.kind;
      incident = { ...incident, site: { kind }, roles: { ...incident.roles, driver } };
    }
    if (o.civilians) incident = { ...incident, civilians: o.civilians };
    if (o.horde) {
      // Plan 13: the horde runs on the bar fight's corner of town, its bystanders swapped for rioters.
      incident = incidentById('bar-fight');
      level = levelById(incident.level);
      incident = { ...incident, civilians: hordeCivilians(incident.civilians![0]!) };
    }
    // Tests ask for night, which here means the level's own sky.
    views.setLook(null, o.time === 'night' ? null : (o.time ?? callTime(incident, level)), !o.time);
    const world = createWorld(level, incident, {
      seed: o.seed!,
      driverMode,
      twists: o.twists ?? (driverMode === 'asHappened' ? 'asHappened' : 'random'),
      ragdoll: RAGDOLL_STYLES[settings.ragdoll],
      equipment: EQUIPMENT,
      ...(o.horde ? { horde: true, bigJump: new URLSearchParams(location.search).has('bigjump') } : {}),
      ...(o.site ? { site: o.site } : {}),
      ...(new URLSearchParams(location.search).has('k9') ? { k9: true } : {}),
      // ?boom on the page's address: every ambulance that leaves with somebody blows up.
      ...(new URLSearchParams(location.search).has('boom') ? { boom: 1 } : {}),
      ...(o.temper ? { temper: o.temper } : {}),
      ...(o.stop?.personality ? { personality: o.stop.personality } : {}),
      ...(o.stop?.record ? { record: o.stop.record } : {}),
      ...(o.stop?.reason ? { storyVars: { reason: o.stop.reason } } : {}),
    });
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
    mode = 'play';
    setScene('world');
    menu.hide();
  }

  /** A Patrol Shift on the patrol map: every call that fits one of its sites can come in. */
  function startShift(o: StartOpts = {}): void {
    initAudio();
    hideReview();
    const level = levelById('neighborhood');
    // The Daily Shift: today's seed and today's two modifiers, the same for everyone. The first
    // start of the UTC day is the official attempt (marked in the save now, so quitting does not
    // buy a second go); any later one is practice.
    let seed = o.seed;
    let mods: ModId[] = o.rideAlong ? [] : (o.mods ?? settings.mutators);
    dailyRun = null;
    if (o.daily) {
      seed = dailySeed(o.daily);
      mods = dailyMods(o.daily);
      const began = beginDaily(save, o.daily, mods, Date.now());
      if (began.save !== save) {
        save = began.save;
        writeSave(save);
        showCareer();
      }
      dailyRun = { date: o.daily, official: began.official };
    }
    lastRun = { ...withSeed({ ...o, ...(seed !== undefined ? { seed } : {}) }), shift: o.shift ?? {}, mods };
    // A new player's first shift is short and starts with an easy call; never on the Daily.
    beta.track({ type: 'start', what: o.rideAlong ? 'ride' : o.daily ? 'daily' : 'shift' });
    const firstShift =
      !o.daily &&
      !o.rideAlong &&
      !o.shift?.pursuitRun &&
      !o.shift?.freeRoam &&
      (o.firstShift ?? isFirstShift(save));
    const ride = o.rideAlong ? incidentById(RIDE_ALONG_ID) : undefined;
    const shift = createShift(level, {
      ...(ride ? { tutorial: ride, time: o.time ?? 'dusk' } : {}),
      seed: lastRun.seed!,
      incidents: PLAY_INCIDENTS,
      // The Daily is the same length for everyone.
      ...(o.shift?.length
        ? { length: o.shift.length }
        : settings.longShift && !o.daily && !ride && !firstShift && !o.shift?.pursuitRun && !o.shift?.freeRoam
          ? { length: LONG_SHIFT_LENGTH }
          : {}),
      ...(o.shift?.spike ? { spike: o.shift.spike } : {}),
      ...(o.shift?.pursuitRun ? { pursuitRun: true } : {}),
      ...(o.shift?.freeRoam ? { freeRoam: true } : {}),
      ...(firstShift ? { firstShift } : {}),
      // A new player's first three shifts have shorter gaps between calls.
      ...(!o.daily && !o.rideAlong && save.career.shifts < 3 ? { early: true } : {}),
      driverMode: o.driverMode ?? settings.driver,
      twists: o.twists ?? 'random',
      ragdoll: RAGDOLL_STYLES[settings.ragdoll],
      equipment: EQUIPMENT,
      ...(mods.length ? { mods } : {}),
      ...(o.daily ? { daily: o.daily } : {}),
      // The demo keeps the town at dusk (plan D10).
      ...(DEMO && !ride ? { time: 'dusk' as const } : {}),
      ...(o.time ? { time: o.time } : {}),
    });
    views.setLook(lookFor(mods), shift.time);
    views.setLevel(shift.patrol.level);
    renderer.resetExposure();
    play.startShift(shift);
    mode = 'play';
    setScene('world');
    menu.hide();
    const when = SHIFT_NAMES[shift.time];
    if (o.daily)
      showShiftCard(
        `${when} · Daily · ${o.daily} · ${dailyRun!.official ? 'official run' : 'practice run'}`,
        'Two modifiers. No refunds.',
        dailyRun!.official
          ? 'One official run a day. Make it count, or at least make it look like you tried.'
          : "Practice run: it never replaces today's official result.",
        mods,
      );
    else if (o.shift?.freeRoam)
      showShiftCard(
        'Free roam',
        'Nobody is timing you.',
        `${keyLabel(resolveKeys(settings.keys).use)} stops anyone on the street, and holding it puts the cuffs on. Take the calls or don't. Press ${keyLabel(resolveKeys(settings.keys).answer)} twice to sign off.`,
        mods,
        true,
      );
    else if (mods.length)
      showShiftCard(
        `${when} · Mutators on`,
        'Your rules. Your fault.',
        'Switched on in the Patrol Shift menu. Not part of the Daily.',
        mods,
      );
    // The night is what everyone expects; a day or swing shift gets named so it isn't a surprise.
    else if (shift.time !== 'night' && !o.rideAlong)
      showShiftCard(when, SHIFT_TAGLINES[shift.time], '', [], true);
  }
  /** The Daily Shift being played (solo), if any. */
  let dailyRun: DailyRun | null = null;

  /** The shift is over: save each call it ran, and show the report. */
  /** Finds and stamps the named ending of every call run in a shift: call number to its note. */
  function stampShiftEndings(shift: Shift): Map<number, ShiftEndingNote> {
    const out = new Map<number, ShiftEndingNote>();
    for (const c of shift.calls) {
      const inc = PLAY_INCIDENTS.find((i) => i.id === c.incidentId);
      if (!c.recording || !inc?.endings) continue;
      const r = computeReview(c.recording);
      const ending = callEnding(inc, r);
      if (!ending) continue;
      const prev = caseStamp(save, inc.id);
      const stamp = stampCase(prev, r, ending.id);
      save = withCaseStamp(save, inc.id, stamp);
      out.set(c.n, {
        name: ending.name,
        isNew: !prev?.endings.includes(ending.id),
        found: endingsFound(inc.endings, stamp),
      });
    }
    if (out.size) writeSave(save);
    return out;
  }

  function finishShift(shift: Shift): void {
    // The ride-along ends on its one call's review, like a single call (it doesn't count).
    if (shift.opts.tutorial) {
      if (play.lastCall) return finish(play.lastCall);
      markRideAlong();
      return toMenu();
    }
    play.stop();
    stopSpeech();
    hideShiftCard();
    const xpBefore = save.career.xp;
    const run = shift.opts.daily ? dailyRun : null;
    save = recordShift(save, shift, Date.now(), run ?? undefined);
    writeSave(save);
    showCareer();
    lastShift = shift;
    const xp = save.career.xp - xpBefore;
    const bonuses = shiftBonuses(shift, run ?? undefined);
    const rookie = save.shifts[0]?.rookie ?? 0;
    const extra = bonuses.reduce((a, [, p]) => a + p, 0) + rookie;
    lastGain = {
      xp,
      parts: [
        ['Calls', xp - extra],
        ...bonuses,
        ...(rookie ? [['Rookie bonus', rookie] as [string, number]] : []),
      ],
      from: rankIndex(xpBefore),
      to: rankIndex(save.career.xp),
      total: save.career.xp,
    };
    const endingNotes = stampShiftEndings(shift);
    const rec = save.shifts[0]!;
    for (const grade of rec.grades) beta.track({ type: 'callDone', grade });
    beta.track({ type: 'shiftDone', n: Math.min(99, save.career.shifts) });
    lastDaily = run
      ? {
          rec: { date: run.date, mods: shift.opts.mods ?? [], grades: rec.grades, score: rec.score },
          practice: !run.official,
          ...(run.official ? { best: dailyVsBest(save, run.date) } : {}),
        }
      : undefined;
    lastTomorrow = coop.shift ? undefined : tomorrowLines(save.career.xp, CASE_INCIDENTS);
    // The shift ends in a clip: your three best moments, then the report.
    const parts = bestOn ? bestParts(shift) : [];
    if (!parts.length) return report();
    showBest(parts, report);
    function report(): void {
      mode = 'review';
      setScene('quiet');
      endSting(lastGain, rec.grades.includes('F'));
      showShiftReport(shift, shiftHandlers, lastGain, lastDaily, lastTomorrow, endingNotes);
      labelAgain();
      afterReport(shift);
    }
  }
  function afterReport(shift: Shift): void {
    if (DEMO && !shift.opts.tutorial && save.career.shifts >= DEMO_SHIFTS)
      showDemoEnd(FULL_COUNTS.calls, FULL_COUNTS.cases);
    if (betaAllowed && settings.shareNumbers) addQuestions('shift', save.career.shifts, beta.track);
  }
  let lastTomorrow: string[] | undefined;
  /** Test pages go straight to the report, unless asked. */
  const bestOn = !params.has('test') || params.has('best');
  /** The shift's best moments, the best one last, with the fall of the night in slow motion. */
  function bestParts(shift: Shift, asked = false): ReelPart[] {
    const recs = shift.calls.flatMap((c) => (c.recording ? [c.recording] : []));
    const levels = recs.map((r) => {
      const base = levelById(r.levelId);
      return siteLevel(base, r.site ?? base.sites?.find((x) => x.id === r.siteId) ?? null);
    });
    const best = planBest(recs, (i, f, from, to) => clearAt(levels[i]!, f, from, to));
    // Asked for by hand on a shift where nothing happened: the last call's talk.
    if (!best.length && asked && recs.length) {
      const { start, label } = pickBestMoment(recs.at(-1)!);
      best.push({
        index: recs.length - 1,
        start,
        end: Math.min(start + 8, recs.at(-1)!.duration),
        label,
      });
    }
    return best.map(({ index, ...p }) => ({ ...p, rec: recs[index]!, review: computeReview(recs[index]!) }));
  }
  function showBest(parts: ReelPart[], done: () => void): void {
    initAudio();
    hideReview();
    mode = 'video';
    setScene('world');
    video.playBest(parts, play.coop?.me ?? 0, done);
  }
  /** The sting under a review: a promotion beats everything, then a disaster, else a clean finish. */
  function endSting(gain: { from: number; to: number } | undefined, bad: boolean, good = !bad): void {
    if (gain && gain.to > gain.from) sting('rankUp');
    else if (bad) sting('disaster');
    else if (good) sting('clean');
  }
  /** The share line's facts for the shift just finished, when it was a Daily Shift. */
  let lastDaily: Parameters<typeof showShiftReport>[3];
  const shiftHandlers = {
    watch: (n: number) => {
      const rec = lastShift?.calls.find((x) => x.n === n)?.recording;
      if (!rec) return;
      showVideo(rec, computeReview(rec), play.coop?.me ?? 0);
      watchN = n;
    },
    // After a co-op shift the host starts another for everyone; the others wait for that.
    again: () =>
      !coop.shift
        ? startShift(freshSeed(lastRun))
        : coop.isHost && coop.status !== 'closed'
          ? coop.start(coop.mission!)
          : toCoop(),
    // The Daily has only the day's seed (its "again" is the practice run), and a co-op shift is the host's.
    get sameSeed() {
      return coop.shift || lastRun.daily ? null : () => startShift(lastRun);
    },
    menu: toMenu,
    reel: () => void shareReel(),
    best: () => {
      const shift = lastShift;
      if (!shift) return;
      showBest(bestParts(shift, true), () => {
        mode = 'review';
        setScene('quiet');
        showShiftReport(shift, shiftHandlers, lastGain, lastDaily, lastTomorrow);
        labelAgain();
      });
    },
  };
  document.getElementById('shiftBtn')?.addEventListener('click', () => startShift());
  document
    .getElementById('roamBtn')
    ?.addEventListener('click', () => startShift({ shift: { freeRoam: true } }));
  // Test pages keep the plain 3D menu (a film on top of software drawing starves everything), unless asked.
  const backdrop = bindBackdrop(!params.has('test') || params.has('film'));
  const editing = mountEditor(start, menu);

  function toMenu(): void {
    hideReview();
    stopSpeech();
    mode = 'menu';
    hideShiftCard();
    views.setLook(null);
    // The title screen's camera is placed for the picked call's own level, not for the map the last
    // call or shift left on show (the same backdrop every time).
    views.setLevel(mission().level);
    setScene('menu');
    if (editing.backFromCall()) return;
    const inRoom = coop.status === 'lobby' || coop.status === 'playing' || coop.status === 'ended';
    // "On the call as ..." is over.
    if (inRoom) panel.status('');
    menu.show(inRoom ? 'coop' : menu.screen === 'dev' ? 'dev' : 'home');
  }

  /** To the Co-op screen: the lobby, or the form when the room is gone. */
  function toCoop(): void {
    toMenu();
    menu.go('coop');
  }

  /** Rate the calls: the film ends with the call, and the score card comes up over the review. */
  function askScore(world: World): void {
    if (!lastRun.rate) return;
    rated = { film: callFilm.take(), world };
    rateUi.ask(world.incident.id);
  }

  function finish(world: World): void {
    if (world.act) return endScene(world);
    if (world.horde) {
      // No review, career or XP: a results line, then back to the title screen.
      const me = play.coop?.me ?? 0;
      play.stop();
      stopSpeech();
      const text = hordeHud.finish(world, me);
      toMenu();
      hordeToast(text);
      return;
    }
    play.stop();
    stopSpeech();
    lastWorld = world;
    lastShift = null;
    lastReview = computeReview(toRecording(world));
    // Co-op: whose personnel file this review lands in (friendly fire goes to the shooter's).
    if (world.officers.length > 1) lastReview.you = world.officers.indexOf(world.officer);
    if (world.incident.tutorial || isCommunity(world.incident.id)) {
      // The ride-along is practice, and community calls don't count either: no career, rank or bests.
      if (world.incident.tutorial) markRideAlong();
      bestNote = undefined;
      lastGain = undefined;
      mode = 'review';
      setScene('quiet');
      showReview(lastReview, reviewHandlers, bestNote);
      labelAgain();
      schedulePrep();
      return;
    }
    const prevBest = save.career.best[world.incident.id];
    const rec = recordRun(
      save,
      {
        incidentId: world.incident.id,
        score: lastReview.score,
        grade: lastReview.grade,
        outcome: lastReview.outcome,
        at: Date.now(),
      },
      lastReview,
    );
    save = rec.save;
    writeSave(save);
    showCareer();
    bestNote = {
      prev: prevBest ? { grade: prevBest.grade, score: prevBest.score } : null,
      newBest: rec.newBest,
    };
    lastGain = rec.gain ?? undefined;
    beta.track({ type: 'callDone', grade: lastReview.grade });
    endSting(
      lastGain,
      lastReview.grade === 'F' || lastReview.officerDown,
      lastReview.grade === 'S' || lastReview.grade === 'A' || lastReview.grade === 'B',
    );
    // A story call from the case board: find the ending, stamp the case, show it on the review.
    // Everyday calls have named endings too: same note, "Call closed".
    const def = world.incident.case;
    let caseNote: CaseNote | undefined;
    const ending = callEnding(world.incident, lastReview);
    const list = def?.endings ?? world.incident.endings;
    if (list && ending) {
      const prevStamp = caseStamp(save, world.incident.id);
      const stamp = stampCase(prevStamp, lastReview, ending.id);
      save = withCaseStamp(save, world.incident.id, stamp);
      writeSave(save);
      showCareer();
      caseNote = {
        title: def?.title ?? world.incident.title,
        ...(def ? {} : { eyebrow: 'Call closed' }),
        ending,
        isNew: !prevStamp?.endings.includes(ending.id),
        found: endingsFound(list, stamp),
      };
    }
    mode = 'review';
    setScene('quiet');
    showReview(lastReview, reviewHandlers, bestNote, lastGain, caseNote);
    labelAgain();
    if (betaAllowed && settings.shareNumbers) addQuestions('call', save.career.shifts, beta.track);
    if (lastRun.rate) askScore(world);
    else schedulePrep();
  }

  /** After a shift: the number of the call whose video is open (the room opens the same one). */
  let watchN: number | undefined;
  function showVideo(rec: Recording, r: Review, me = 0): void {
    watchN = undefined;
    sentWatch = undefined;
    initAudio();
    hideReview();
    mode = 'video';
    setScene('world');
    video.start(rec, r, me);
  }
  function watch(): void {
    if (lastWorld && lastReview) showVideo(toRecording(lastWorld), lastReview, play.coop?.me ?? 0);
  }
  const reviewHandlers = {
    watch,
    // After a co-op call the host runs it again for everyone; the others wait for that.
    again: () => {
      if (!coop.world) return start(freshSeed(lastRun));
      if (coop.isHost && coop.status !== 'closed') coop.start(coopPick());
      else toCoop();
    },
    get sameSeed() {
      return coop.world ? null : () => start(lastRun);
    },
    menu: toMenu,
    share: () => void shareClip(),
    moments: () => (lastWorld && !lastShift ? pickMoments(toRecording(lastWorld)) : []),
    clipMoment: (m: Moment) => void shareClip({ start: m.start, end: m.end }),
    copyHeadline: () => {
      if (lastReview) void copyText(headlineText(lastReview));
    },
  };
  const headlineText = (r: Review) => {
    const h = headlineFor(r);
    return `${h.headline}\n${h.sub}\n— ${h.paper}`;
  };

  /** The second click: the device's share sheet with the clip in it, where the browser has one. */
  function shareSheet(blob: Blob, name: string, title: string): (() => void) | undefined {
    try {
      const file = new File([blob], name, { type: blob.type });
      if (!navigator.canShare?.({ files: [file] })) return undefined;
      return () => void navigator.share({ files: [file], title }).catch(() => undefined);
    } catch {
      return undefined;
    }
  }
  /** Share clip: render the best moment (or a marked range from the video) off-screen and download it. */
  const clipPanel = createClipPanel();
  let clipRun: AbortController | null = null;
  /** Tests only: cap the clip's footage to this many seconds. */
  let testClipMax = 0;
  /** Tests only: the next clips fail to encode. */
  let testClipFail = false;
  /** The stretch of the call a clip shows: the marked range, or the best moment. */
  function clipRange(rec: Recording, range?: { start: number; end: number }): { start: number; end: number } {
    const moment = range ?? pickBestMoment(rec);
    const { start } = moment;
    let { end } = moment;
    if (end - start < 2) end = Math.min(rec.duration, start + 8);
    if (end - start > 30) end = start + 30;
    if (testClipMax) end = Math.min(end, start + testClipMax);
    return { start, end };
  }
  const clipKey = (rec: Recording, r: { start: number; end: number }, format: string) =>
    `${rec.incidentId}:${rec.seed}:${rec.duration}:${r.start}:${r.end}:${format}`;
  /**
   * The best-moment clip is made behind the review while the player reads it, so Share clip can hand
   * it over at once. One clip is kept at a time. Off under `?test=1` unless a test turns it on.
   */
  let prepOn = !new URLSearchParams(location.search).has('test');
  let prepTimer: ReturnType<typeof setTimeout> | null = null;
  let prep: {
    key: string;
    ctl: AbortController;
    done: Promise<ClipResult>;
    onProgress: ((p: number) => void) | null;
  } | null = null;
  let clipReady: { key: string; res: ClipResult } | null = null;
  function stopPrep(): void {
    if (prepTimer) clearTimeout(prepTimer);
    prepTimer = null;
    prep?.ctl.abort();
    prep = null;
  }
  /** Call when a call's review comes up. */
  function schedulePrep(): void {
    stopPrep();
    if (!prepOn) return;
    prepTimer = setTimeout(() => {
      prepTimer = null;
      prepClip();
    }, 1200);
  }
  function prepClip(): void {
    if (prep || clipRun || mode !== 'review' || lastShift || !lastWorld || !lastReview) return;
    if (clipUnsupported(screen)) return;
    const rec = toRecording(lastWorld);
    const format = clipFormat();
    const range = clipRange(rec);
    const key = clipKey(rec, range, format);
    if (clipReady?.key === key) return;
    const ctl = new AbortController();
    video.start(rec, lastReview, play.coop?.me ?? 0, true);
    const done = video.makeClip(range, {
      signal: ctl.signal,
      format,
      background: true,
      onProgress: (p) => me.onProgress?.(p),
    });
    const me = (prep = { key, ctl, done, onProgress: null as ((p: number) => void) | null });
    done
      .then(
        (res) => {
          if (prep === me) {
            clipReady = { key, res };
            // Polish: show the best moment looping under the news card while the player reads.
            if (mode === 'review') showAutoReplay(res.blob);
          }
        },
        () => undefined,
      )
      .finally(() => {
        if (prep === me) prep = null;
      });
  }
  async function shareClip(range?: { start: number; end: number }): Promise<void> {
    if (clipRun || (mode !== 'review' && mode !== 'video') || !lastWorld || !lastReview) return;
    const from = mode;
    const review = lastReview;
    const rec = toRecording(lastWorld);
    const back = () => {
      clipPanel.hide();
      clipRun = null;
      if (from === 'review') {
        mode = 'review';
        setScene('quiet');
        revealReview();
      } else {
        mode = 'video';
        video.chrome(true);
      }
    };
    const bad = clipUnsupported(screen);
    mode = 'clip';
    if (from === 'review') hideReview();
    else video.chrome(false);
    if (bad) {
      clipPanel.done(bad, false, back);
      return;
    }
    const { start, end } = clipRange(rec, range);
    const format = clipFormat();
    const key = clipKey(rec, { start, end }, format);
    // Already made, or being made, behind the review: use that one.
    const ready = clipReady?.key === key ? clipReady.res : null;
    const making = !ready && prep?.key === key ? prep : null;
    if (!making) stopPrep();
    if (from === 'review' && !ready && !making) video.start(rec, review, play.coop?.me ?? 0, true);
    const ctl = (clipRun = making?.ctl ?? new AbortController());
    const cancel = () => ctl.abort();
    if (!ready) clipPanel.progress(0, cancel);
    try {
      let res: ClipResult;
      if (testClipFail) throw new Error('forced by a test');
      if (ready) res = ready;
      else if (making) {
        making.onProgress = (p) => clipPanel.progress(p, cancel);
        res = await making.done;
      } else
        res = await video.makeClip(
          { start, end },
          { signal: ctl.signal, onProgress: (p) => clipPanel.progress(p, cancel), format },
        );
      clipReady = { key, res };
      const name = `paid-leave-pd-${rec.incidentId}-${format === 'vertical' ? 'vertical' : 'clip'}.${res.ext}`;
      const ok = downloadBlob(res.blob, name);
      const mb = (res.blob.size / 1e6).toFixed(1);
      clipPanel.done(
        ok
          ? `Saved ${name} (${res.seconds.toFixed(0)} s, ${mb} MB). Post it anywhere.`
          : 'The browser would not start the download. Try again, or allow downloads for this page.',
        ok,
        back,
        {
          copy: () => void copyText(headlineText(review)),
          share: shareSheet(res.blob, name, headlineFor(review).headline),
        },
      );
      clipRun = null;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return back();
      clipRun = null;
      // Say so plainly, and offer the moment as a picture instead.
      const why = e instanceof Error ? e.message : String(e);
      const still = async () => {
        try {
          const png = await video.makeStill((start + end) / 2, format);
          const pic = `paid-leave-pd-${rec.incidentId}.png`;
          const ok = downloadBlob(png, pic);
          clipPanel.done(
            ok
              ? `Saved ${pic}: the moment as a picture, headline included.`
              : 'The browser would not start the download.',
            ok,
            back,
            { copy: () => void copyText(headlineText(review)), title: ok ? 'Picture saved' : 'No picture' },
          );
        } catch (e2) {
          clipPanel.done(
            `The picture did not work either: ${e2 instanceof Error ? e2.message : String(e2)}`,
            false,
            back,
          );
        }
      };
      clipPanel.done(`The video clip could not be made on this device (${why}).`, false, back, {
        still: () => void still(),
      });
    }
  }
  /** The shift's best moments, then the awards card, as one file. */
  async function shareReel(): Promise<void> {
    const shift = lastShift;
    if (clipRun || mode !== 'review' || !shift) return;
    const calls = shift.calls.flatMap((c) => (c.recording ? [{ c, rec: c.recording }] : []));
    if (!calls.length) return;
    const back = () => {
      clipPanel.hide();
      clipRun = null;
      mode = 'review';
      setScene('quiet');
      revealReview();
    };
    stopPrep();
    mode = 'clip';
    hideReview();
    const bad = clipUnsupported(screen);
    if (bad) return clipPanel.done(bad, false, back);
    const parts = bestParts(shift, true);
    const names = shift.patrol.officers.map((o, i) => o.name ?? `Unit ${i + 1}`);
    const awards = shiftAwards(
      calls.map((x) => x.rec),
      names,
    );
    const title = `${calls.length} call${calls.length === 1 ? '' : 's'} · Paid Leave PD`;
    const lines = awards.length
      ? []
      : parts.map((p) => `${incidentById(p.rec.incidentId).title.split(':')[0]}: ${p.review.grade}`);
    const format = clipFormat();
    const ctl = (clipRun = new AbortController());
    const cancel = () => ctl.abort();
    clipPanel.progress(0, cancel);
    try {
      if (testClipFail) throw new Error('forced by a test');
      const res = await video.makeReel(
        parts.map((p) =>
          testClipMax
            ? {
                ...p,
                end: Math.min(p.end, p.start + testClipMax),
              }
            : p,
        ),
        { title, awards, lines, faceBlur: settings.faceBlur },
        {
          signal: ctl.signal,
          onProgress: (p) => clipPanel.progress(p, cancel),
          format,
          startCam: play.coop?.me ?? 0,
        },
      );
      const name = `paid-leave-pd-shift-${format === 'vertical' ? 'vertical' : 'reel'}.${res.ext}`;
      const ok = downloadBlob(res.blob, name);
      const mb = (res.blob.size / 1e6).toFixed(1);
      clipPanel.done(
        ok
          ? `Saved ${name} (${res.seconds.toFixed(0)} s, ${mb} MB): your ${parts.length} best moment${parts.length === 1 ? '' : 's'}.`
          : 'The browser would not start the download. Try again, or allow downloads for this page.',
        ok,
        back,
        { share: shareSheet(res.blob, name, 'My shift at the Paid Leave PD') },
      );
      clipRun = null;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return back();
      clipRun = null;
      const why = e instanceof Error ? e.message : String(e);
      clipPanel.done(`The shift reel could not be made on this device (${why}).`, false, back);
    }
  }
  // R on the review or shift report: run it again (Shift+R: the same seed).
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode !== 'review' || document.getElementById('review')!.hidden) return;
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    e.preventDefault();
    const h = lastShift ? shiftHandlers : reviewHandlers;
    if (e.shiftKey) h.sameSeed?.();
    else h.again();
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyC' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode !== 'review' || document.getElementById('review')!.hidden) return;
    if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select')) return;
    e.preventDefault();
    void shareClip();
  });

  // Co-op: the server steps the call, this page plays its copy as one of the officers.
  const coopHud = document.getElementById('coopHud')!;
  const showCoopHud = (lost = false) => {
    // The pause card has its own connection box (and its title sits where this line is).
    // A line from dispatch has the same place at the top: the status waits, or goes under it when it matters.
    const radio = radioStrip();
    const waits = !!radio && !lost && !voice.talking;
    coopHud.hidden = mode !== 'play' || !play.coop || pauseUi.visible || waits;
    const r = radio && !coopHud.hidden ? screen.getBoundingClientRect() : null;
    coopHud.style.top = r ? `${Math.round(r.top + (radio!.bottom / 720) * r.height + 8) / uiScale()}px` : '';
    coopHud.classList.toggle('lost', lost);
    coopHud.dataset.lag = lost ? 'bad' : coop.lag.summary().grade;
    if (lost) coopHud.textContent = 'Connection lost. Your seat is saved. Getting you back in.';
    else coopHud.textContent = coopHudText(coop, voice);
  };
  // The pause screen's connection box, and the report Eric pastes after a laggy session.
  const lagWrap = document.getElementById('pauseLag')!;
  const lagBox = document.getElementById('pauseLagBox')!;
  const copyLag = document.getElementById('copyLagBtn')!;
  let lagShownAt = -Infinity;
  copyLag.addEventListener('click', () => {
    const text = lagReport(coop.lag.summary(), {
      room: coop.code,
      players: coop.names.length,
      when: new Date(),
      fps: governor.avgMs > 0 ? 1000 / governor.avgMs : undefined,
    });
    const done = (ok: boolean) => {
      copyLag.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => (copyLag.textContent = 'Copy lag report'), 1600);
    };
    if (!navigator.clipboard) return done(false);
    navigator.clipboard.writeText(text).then(
      () => done(true),
      () => done(false),
    );
  });
  // The pause screen's team voices: a volume and mute per teammate, and what is wrong if anything.
  const pauseVoice = document.getElementById('pauseVoice')!;
  const showPauseVoice = () => {
    const mates = coop.players.filter((p) => p.id !== coop.id);
    pauseVoice.hidden = !play.coop || !mates.length;
    if (pauseVoice.hidden) return;
    document
      .getElementById('pauseMates')!
      .replaceChildren(...teammateRows(mates, coop.id, coop.players[0]?.id, voice));
    document.getElementById('pauseVoiceNote')!.textContent = voice.trouble();
  };
  const coopPick = (): MissionPick => {
    const { ragdoll } = settings;
    const call = mission().incident.id;
    if (coopPickId === SPIKE_STRIP)
      return { incidentId: call, driverMode: settings.driver, ragdoll, shift: { pursuitRun: true } };
    return { incidentId: coopPickId ?? call, driverMode: coopPickId ? 'random' : settings.driver, ragdoll };
  };
  const hordePick = (): MissionPick => {
    const { shift: _s, ...pick } = coopPick();
    return { ...pick, horde: true, driverMode: 'comply' };
  };
  const coop = createCoop({
    onRoom: () => {
      panel.refresh();
      labelAgain();
      voice.sync();
    },
    onSignal: (from, data) => void (elsewhere.heard?.(data) || voice.onSignal(from, data)),
    onStart: (world, me) => coopBegin(world, null, me),
    onStartShift: (shift, me) => coopBegin(shiftWorld(shift), shift, me),
    onShift: (shift) => play.replaceShift(shift),
    onWorld: (world) => play.replaceWorld(world),
    onError: (text) => panel.status(text),
    // Watching together: the host's video drives everyone's (playtest round 2).
    watching: () => mode === 'video' && following,
    onWatch: (s) => {
      if (!s || typeof s.on !== 'boolean') return;
      if (!s.on) {
        if (mode === 'video' && following) video.exit();
        declined = false;
        return;
      }
      if (declined) return;
      // Open the same video the host opened: after a shift that is the call they picked.
      const sameCall = s.n === undefined || s.n === watchN;
      if (mode === 'review' || (mode === 'video' && following && !sameCall)) {
        if (s.n !== undefined && lastShift) shiftHandlers.watch(s.n);
        else if (lastWorld && lastReview) watch();
        following = mode === 'video';
      }
      if (mode !== 'video' || !following) return;
      if (s.n === watchN) video.followWatch(s);
    },
    // The host ended the call early: whoever is still on it goes back to the lobby. A call that
    // finished normally shows its review instead (the play loop gets there first).
    onEnd: () => {
      const callShift = play.shift;
      const callWorld = play.world;
      setTimeout(() => {
        if (mode !== 'play' || !play.coop) return;
        // A new call started in the meantime: this end belongs to the old one.
        if (play.shift !== callShift || (!callShift && play.world !== callWorld)) return;
        const done = play.shift ? play.shift.ended : !!play.world && isFinished(play.world);
        if (done) return;
        // A scene of their own: the friend reads where the film went.
        if (callWorld?.act) endScene(callWorld);
        else {
          play.stop();
          stopSpeech();
          toMenu();
        }
        panel.status('The host ended the call. Back in the lobby.');
      }, 400);
    },
    onClose: () => {
      voice.stop();
      panel.status(
        coop.rejoining
          ? 'Connection lost. Your seat is saved. Getting you back in.'
          : 'Disconnected from the co-op server.',
      );
      if (mode === 'play' && play.coop) showCoopHud(true);
      panel.refresh();
      labelAgain();
    },
    // The call on screen can't go on: never leave the player looking at a frozen one.
    onStranded: (why) => {
      if (why === 'back') return panel.status('You are back in the room.');
      const text =
        why === 'over'
          ? 'The call ended while you were away. Back in the lobby.'
          : why === 'reopened'
            ? 'Your room had closed. It is open again with the same code, so start the call again.'
            : 'The room is gone, so the call could not go on. Host a new one or join a friend.';
      if (why === 'gone') leaveRoom();
      if (mode === 'play' && play.coop) {
        play.stop();
        stopSpeech();
        toMenu();
        menu.go('coop');
      }
      panel.status(text);
    },
  });
  /** After a co-op call only the host can run the next one: the others' button says where it goes. */
  function labelAgain(): void {
    const b = document.getElementById('againBtn');
    if (!b?.firstChild || !(coop.world || coop.shift)) return;
    const own = (b.dataset.own ??= b.firstChild.textContent ?? '');
    const runs = coop.isHost && coop.status !== 'closed';
    b.firstChild.textContent = runs
      ? own
      : coop.status === 'closed'
        ? 'Back to co-op '
        : 'Back to the lobby ';
    if (!runs) b.removeAttribute('title');
  }
  /** A co-op call or shift starts (or you joined one under way). */
  function coopBegin(world: World, shift: Shift | null, me: number): void {
    initAudio();
    makeWay({
      watching: mode === 'video',
      exitVideo: () => video.exit(),
      hideReview,
      // A film that is not sent yet stays on the screen.
      hideCard: () => !acted && actCard.hide(),
    });
    declined = false;
    views.setLook(lookFor(shift?.opts.mods), shift?.time ?? callTime(world.incident, world.level), !shift);
    views.setLevel(world.level);
    renderer.resetExposure();
    if (shift) play.startShift(shift, coop);
    else play.start(world, coop);
    void voice.start();
    mode = 'play';
    setScene('world');
    menu.hide();
    panel.status(`On the ${shift ? 'shift' : 'call'} as ${coop.names[me] ?? 'an officer'}.`);
    if (shift?.opts.mods?.length)
      showShiftCard(
        'Mutators on',
        'Your rules. Your fault.',
        "The host's shift, the host's mutators.",
        shift.opts.mods,
      );
  }
  ledgerClock(() => (play.world ? play.world.t : null));
  const voice = createVoice(coop, () => play.world);
  elsewhere.room = () =>
    play.coop && coop.me >= 0
      ? { me: coop.me, all: coop.players.map((p) => ({ id: p.id, seat: p.oi })), tell: coop.signal }
      : null;
  const panel = bindCoopPanel(coop, settings, {
    mute: (id, on) => voice.mute(id, on),
    muted: (id) => voice.muted(id),
    setVolume: (id, v) => voice.setVolume(id, v),
    volume: (id) => voice.volume(id),
    host: (name) => coop.host(name, coopPick()),
    join: (code, name) => coop.join(code, name),
    start: () => coop.start(coopPick()),
    startShift: () =>
      coop.start({
        ...coopPick(),
        shift: {
          ...(settings.mutators.length ? { mods: settings.mutators } : {}),
          ...(settings.longShift ? { length: LONG_SHIFT_LENGTH } : {}),
        },
      }),
    startRoam: () =>
      coop.start({
        ...coopPick(),
        shift: { freeRoam: true, ...(settings.mutators.length ? { mods: settings.mutators } : {}) },
      }),
    startHorde: () => coop.start(hordePick()),
    hordeFound,
    stepIn: () => coop.stepIn(),
    leave: leaveRoom,
    save: () => saveSettings(settings),
  });

  bindActPicks((act) => coop.start({ incidentId: 'traffic-stop', act }));

  let lastNow = 0;
  const secretDir = new THREE.Vector3();
  const markSecret = (found: TownSecret) => {
    if (foundSecrets(save).includes(found.id)) return;
    save = withSecret(save, found.id);
    writeSave(save);
    showSecretToast(found, foundSecrets(save));
    showCareer();
  };
  const secretWatch = createSecretWatch(() => foundSecrets(save), markSecret);
  // The do-something secrets come from the sim as events; only this player's own count.
  let secretWorld: unknown = null;
  let secretSeen = 0;
  // Pat-down results: a card listing what the search found (playtest Dec 10).
  let searchWorld: unknown = null;
  let searchSeen = 0;
  function readSearchEvents(w: { events: readonly SimEvent[] }): void {
    if (w !== searchWorld) {
      searchWorld = w;
      searchSeen = w.events.length;
    }
    for (; searchSeen < w.events.length; searchSeen++) {
      const e = w.events[searchSeen]!;
      // Only your own pat-down gets a card (a partner's is theirs).
      if (e.type === 'search' && (e.oi ?? 0) === (play.coop?.me ?? 0)) showSearchToast(e.finds ?? []);
      if (e.type === 'found') {
        const by = e.oi ?? 0;
        showFoundToast(e.text, by === (play.coop?.me ?? 0) ? undefined : play.world?.officers[by]?.name);
      }
      if (e.type === 'duel') {
        const names = play.world?.officers.map((o) => o.name ?? 'Partner') ?? [];
        showDuelToast(e.shown, e.still, e.loser, play.coop?.me ?? 0, names);
      }
    }
  }
  // Code 4 on patrol (Dec 20 audit): the moment a shift's call ends, the department covers for you.
  let code4Shift: unknown = null;
  let code4Seen = 0;
  function watchCode4(s: NonNullable<typeof play.shift>): void {
    const done = s.calls.filter((c) => c.state === 'done' && c.result);
    if (s !== code4Shift) {
      code4Shift = s;
      code4Seen = done.length;
      return;
    }
    if (done.length <= code4Seen) return;
    code4Seen = done.length;
    const last = done[done.length - 1]!;
    const ia = last.result!.ia;
    // The ride-along teaches; its calls get no stamp.
    if (!ia || s.opts.tutorial) return;
    showCode4Toast({ outcome: last.result!.outcome, ...ia });
  }
  function readSecretEvents(w: { events: readonly SimEvent[] }): void {
    if (w !== secretWorld) {
      secretWorld = w;
      secretSeen = 0;
    }
    for (; secretSeen < w.events.length; secretSeen++) {
      const e = w.events[secretSeen]!;
      if (e.type !== 'secret' || (e.oi ?? 0) !== (play.coop?.me ?? 0)) continue;
      const s = TOWN_SECRETS.find((x) => x.id === e.id);
      if (s) markSecret(s);
    }
  }
  let toastMode: Mode = mode;
  function frame(dt: number, now: number): void {
    if ((prep || prepTimer) && mode !== 'review' && mode !== 'clip') stopPrep();
    const ms = lastNow ? now - lastNow : FRAME_BUDGET_MS;
    backdrop.show(mode === 'menu' && menu.visible);
    lastNow = now;
    if (settings.quality === 'auto' && (mode === 'play' || mode === 'video')) {
      const q = governor.frame(ms);
      if (q) applyPreset(QUALITY[q]);
    }
    if (bugClips.recording || lastRun.rate || play.world?.act) updateClipMics();
    if (mode !== toastMode) {
      if (toastMode === 'play') clearCallToasts();
      toastMode = mode;
    }
    // The bug button stays in the corner everywhere, except over the bug report it opens.
    const bugOpen = pauseUi.visible && !!bugView && !bugView.hidden;
    if (bugHint && bugHint.hidden !== bugOpen) bugHint.hidden = bugOpen;
    // A clip taken but not sent goes with its report: the next report must not get the old video.
    if (!pauseUi.visible) pendingClip = null;
    bugClips.tick(
      ms,
      settings.bugClips && mode === 'play' && !!play.world && !lastRun.rate && !play.world.act,
      mode === 'play' && play.input.paused,
    );
    const scene = mode === 'play' && play.world?.act ? play.world : null;
    actHud.update(
      scene,
      play.coop?.me ?? 0,
      keyLabel(resolveKeys(settings.keys).use),
      ['denied', 'unsupported'].includes(voice.micState),
    );
    // Only the host films, and only while everybody in it has said yes.
    if (scene) {
      if ((play.coop?.me ?? 0) === 0) callFilm.tick(ms, !actRolling(scene));
    } else if (lastRun.rate && mode === 'play' && play.world) callFilm.tick(ms, play.input.paused);
    else if (mode === 'menu') callFilm.stop();
    raccoonHud.update(mode === 'play' ? (play.world ?? null) : null);
    if (mode === 'play') {
      hordeHud.update(play.world ?? null, play.world?.t ?? 0, play.coop?.me ?? 0);
      if (play.world) readSearchEvents(play.world);
      if (play.shift) watchCode4(play.shift);
      if (play.frame(dt)) {
        if (play.shift) finishShift(play.shift);
        else if (play.world) finish(play.world);
      }
      // Town secrets: what the bodycam looks at on the patrol map (this player's own list only).
      if (play.world?.level.id === 'neighborhood' && !play.input.paused) {
        const cam = views.camera;
        cam.getWorldDirection(secretDir);
        secretWatch.update(dt, cam.position.x, cam.position.z, secretDir.x, secretDir.z);
      }
      if (play.world?.level.id === 'neighborhood') readSecretEvents(play.world);
      // A call started under a bug report being written (co-op goes on without you): the report stays
      // open, over the new call.
      let started = '';
      if (bugOpen && play.world && !play.input.paused) {
        play.input.pause();
        pauseUi.hide();
        bugOnPause = true;
        started = 'A new call started. Your report is still here.';
      }
      if (play.input.paused !== pauseUi.visible && !(pauseUi.alone && !play.world)) {
        if (play.input.paused) {
          // Nothing of the line being spoken should hang on, or leave the radio turned down.
          stopSpeech();
          lagWrap.hidden = !play.coop;
          lagShownAt = -Infinity;
          showPauseVoice();
          pauseUi.show({
            coop: !!play.coop,
            host: !!play.coop && coop.isHost,
            shift: !!play.shift,
            tutorial: !!play.world?.incident.tutorial,
            ...(play.shift?.opts.daily && dailyRun
              ? { daily: dailyRun.official ? ('official' as const) : ('practice' as const) }
              : {}),
          });
          if (bugOnPause) pauseUi.openBug(started);
          bugOnPause = false;
        } else {
          pauseUi.hide();
          // Back to playing: a clip taken but not sent is dropped; recording carries on.
          pendingClip = null;
        }
      }
      if (play.coop) {
        voice.update();
        showCoopHud(coop.status !== 'playing' && coop.status !== 'ended');
        if (pauseUi.visible && now - lagShownAt > 500) {
          lagShownAt = now;
          renderLagPanel(lagBox, coop.lag.summary());
        }
      } else coopHud.hidden = true;
      return;
    }
    coopHud.hidden = true;
    if (pauseUi.visible && !pauseUi.alone) {
      pauseUi.hide();
      // The call ended under a bug report being written: it stays open, with its clip.
      if (bugOpen) pauseUi.openBugAlone('The call ended. Your report is still here.');
      else pendingClip = null;
    }
    if (mode === 'clip') return;
    // A clip is being made behind the review: the canvas is its to draw on until it is done.
    if (prep && mode === 'review') return;
    if (mode === 'video') {
      video.tick(dt);
      video.render(dt);
      if (hostingWatch() && !video.showing()) {
        // Send edges immediately. A heartbeat covers late arrivals and clients coming back from stalls.
        watchClock += dt;
        const state = video.watchState();
        if (
          !sentWatch ||
          watchClock >= (state.phase === 'play' && !state.paused ? 0.1 - 1e-8 : 0.25) ||
          sentWatch.phase !== state.phase ||
          sentWatch.dispatch !== state.dispatch ||
          sentWatch.holdIndex !== state.holdIndex ||
          ((state.holdIndex ?? -1) >= 0 && (sentWatch.elapsed ?? 0) < 1.5 && (state.elapsed ?? 0) >= 1.5) ||
          sentWatch.paused !== state.paused ||
          sentWatch.seekId !== state.seekId ||
          Math.abs(sentWatch.t - state.t) > 1
        ) {
          watchClock = 0;
          sentWatch = state;
          coop.watch({ ...state, ...(watchN === undefined ? {} : { n: watchN }) });
        }
      }
      return;
    }
    const cam = views.camera;
    const t = now / 1000;
    views.level.strobe(t);
    // Slow drift behind the menu, from the level's `menuCam` towards `menuLook` (or the start point).
    const pts = mission().level.points;
    const from = pts.menuCam ?? { x: -1.2, y: 1.45, z: -7 };
    const to = pts.menuLook ?? pts.playerStart;
    cam.position.set(from.x + Math.sin(t * 0.07) * 1.5, from.y, from.z + Math.sin(t * 0.05) * 1.2);
    cam.lookAt(to.x, to.y || 1, to.z);
    views.flashes.update(dt);
    // Nothing is held out in front of the title screen, and the chest light stays off.
    play.chest.set(0, 0, 0, 0, 0, false);
    play.chest.camOff(0, 0, 0);
    const probing = settings.quality === 'auto' && !probe.done;
    // A film covers all of this; only the speed check still needs it drawn.
    if (backdrop.covering && !probing) return;
    // The last call's people (or nobody's suspect, arms out, waiting for a first one) aren't extras here.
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
    if (probing) {
      renderer.gl.getContext().finish();
      const work = probe.feed(performance.now() - t0);
      if (work !== null) {
        const q = presetFromProbe(work, gpuName());
        governor.reset(q);
        applyPreset(preset());
      }
    }
  }

  let audit: ReturnType<typeof createVisualAudit> | undefined;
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
    stats: () => ({
      decals: play.gore.count(),
      events: play.world?.events.length ?? 0,
      memory: graphicsMemory(),
    }),
    extra: {
      paused: () => play.input.paused,
      ...photoTools(renderer, views),
      visualAudit: () => (audit ??= createVisualAudit())(views, play.world),
      /** Proof pictures: stop the sim running on its own between pictures. */
      freeze: (on: boolean) => {
        play.frozen = on;
      },
      /** Proof pictures: hold an arm gesture (plan 13 step 5) at fraction `k`, or null to let go. */
      gesture: (id: GestureId | null, k = 0.5) => {
        play.gestureHold = id ? { id, k } : null;
      },
      /** Holds the bodycam at (x, z) facing (dx, dz) for `seconds`, as the secret watch sees it. */
      secretLook: (x: number, z: number, dx: number, dz: number, seconds: number) => {
        for (let t = 0; t < seconds; t += 0.1) secretWatch.update(0.1, x, z, dx, dz);
      },
      wheel: () => play.wheel.snapshot(),
      assets: () => ({ ...assetStatus }),
      audio: () => [...audioLog],
      /** The sound ledger: every sound with who, what, how loud and from where. */
      sound: { ledger, clear: clearLedger, summary: soundSummary },
      /** Which sound scene is on, and the ambience and menu music levels. */
      soundScene: () => sceneLevels(),
      clips: () => clipStats(),
      /** Test only: cap a share clip's footage to this many seconds (0 = no cap). */
      clipMax: (seconds: number) => (testClipMax = seconds),
      clipFail: (on: boolean) => (testClipFail = on),
      /** Turns the behind-the-review clip making on (it is off in tests) and starts it now. */
      clipPrep: () => {
        prepOn = true;
        prepClip();
      },
      clipPrepState: () => (clipReady ? 'ready' : prep ? 'making' : 'idle'),
      sounds: () => sampleStats(),
      perf: () => ({ avgMs: governor.avgMs, quality: shownPreset }),
      /**
       * Test only: what the 3D scene costs from where the camera is now (one render of the scene
       * itself, without the bodycam pass): draw calls, triangles, lights that are on, and the average
       * time of `frames` full frames (the bodycam pass included). `shadowCalls`: the shadow maps' draw
       * calls on top (the sun's by day, lamps' at night).
       */
      renderInfo: (
        frames = 10,
        at?: { x: number; y: number; z: number; yaw: number },
        opts: { cars?: boolean; people?: boolean } = {},
      ) => {
        const gl = renderer.gl;
        // `cars: false` leaves out every car, so a town budget doesn't move with where traffic is.
        const hidden: THREE.Object3D[] = [];
        // `people: false` does the same for everyone on foot, who also wander with the seed.
        if (opts.cars === false || opts.people === false)
          views.scene.traverse((o) => {
            const out =
              (opts.cars === false && o.userData.car) || (opts.people === false && o.userData.person);
            if (out && o.visible) {
              o.visible = false;
              hidden.push(o);
            }
          });
        // With `at`, a fixed camera there (yaw 0 looks toward -z), so the numbers don't depend on
        // where the bodycam happens to be pointing.
        const cam = at
          ? new THREE.PerspectiveCamera().copy(views.camera as THREE.PerspectiveCamera, false)
          : views.camera;
        if (at) {
          cam.position.set(at.x, at.y, at.z);
          cam.rotation.set(0, at.yaw, 0, 'YXZ');
          cam.updateMatrixWorld(true);
        }
        // The view itself, then again with the shadow maps redrawn: the difference is their cost.
        gl.info.autoReset = false;
        gl.shadowMap.autoUpdate = false;
        gl.shadowMap.needsUpdate = false;
        gl.info.reset();
        gl.render(views.scene, cam);
        const { calls, triangles } = gl.info.render;
        gl.shadowMap.needsUpdate = true;
        gl.info.reset();
        gl.render(views.scene, cam);
        const shadowCalls = gl.info.render.calls - calls;
        gl.shadowMap.autoUpdate = true;
        gl.info.autoReset = true;
        let lights = 0;
        views.scene.traverseVisible((o) => {
          if ((o as THREE.Light).isLight && (o as THREE.Light).intensity > 0) lights++;
        });
        const look = { damage: 0, angVel: 0, rollShutter: 0, flash: 0, recon: false, fade: 0 };
        renderer.render(views.scene, cam, look, 0);
        gl.getContext().finish();
        const t0 = performance.now();
        for (let i = 0; i < frames; i++) renderer.render(views.scene, cam, look, 1 / 60);
        gl.getContext().finish();
        const ms = (performance.now() - t0) / frames;
        for (const o of hidden) o.visible = true;
        return { calls, triangles, shadowCalls, lights, ms };
      },
      /**
       * Test only: what the page is holding on to (GPU geometries and textures, objects in the scene,
       * and the script heap where the browser reports it), to catch a leak across many calls.
       */
      memory: () => {
        let objects = 0;
        views.scene.traverse(() => objects++);
        const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        return {
          geometries: renderer.gl.info.memory.geometries,
          textures: renderer.gl.info.memory.textures,
          objects,
          heap: heap?.usedJSHeapSize ?? 0,
        };
      },
      /** Shader programs built so far: a jump mid-call means a frame stalled to compile. */
      programs: () => renderer.gl.info.programs?.length ?? 0,
      /** What each of those programs is for, so a test can say which one turned up late. */
      programNames: () =>
        (renderer.gl.info.programs ?? []).map((p) => `${p.name}|${String(p.cacheKey).slice(0, 400)}`),
      /** Test only: every lamp the shaders reckon with now, by where it hangs. A change of number rebuilds them all. */
      lamps: () => {
        const seen: string[] = [];
        views.scene.traverseVisible((o) => {
          if (!(o as THREE.Light).isLight) return;
          const up: string[] = [];
          for (let p: THREE.Object3D | null = o; p && p !== views.scene; p = p.parent)
            up.push(p.name || p.type);
          seen.push(`${o.type}${o.castShadow ? '+shadow' : ''} ${up.join(' < ')}`);
        });
        return seen;
      },
      /** Test only: lays out every item model (phone, knife, bottle, wallet, cuffs...) at (x, y, z). */
      showItems: (x: number, y: number, z: number) => {
        const set = buildItemSet();
        set.position.set(x, y, z);
        views.level.root.add(set);
      },
      save: () => save,
      video: () => video.info(),
      showing: () => video.showing(),
      /** The Patrol Shift under way (or just finished), if any. */
      shift: () => play.shift ?? lastShift,
      /** Test only: what the frames of the drive to a call build ahead, all at once; ms for each frame's share. */
      warmAll: () => play.warmAll(),
      /** Test only: a new-player bot plays from now on (null: the keyboard again), as a persona. */
      autopilot: (seed: number | null, persona: PersonaId = 'rookie') => {
        play.autopilot = seed === null ? null : rookieBot(seed, PERSONAS[persona] ?? PERSONAS.rookie);
      },
      /** Test only: every officer on the call played by `f` (film.mjs --crew), and what each could say now. */
      crew: (f: ((w: World, oi: number) => Partial<PlayerInput>) | null) => {
        play.crewInput = f;
      },
      choicesOf: (oi: number) => choicesFor(play.world!, oi),
      /** Test only: the seeds the next runs started from the menu get, in order. */
      pinSeeds: (seeds: number[]) => {
        pinnedSeeds.splice(0, pinnedSeeds.length, ...seeds);
      },
      /** Test only: where the first-hour run is (see tools in packages/client/firsthour). */
      /**
       * Test only: what is in the middle third of the view now. `near`: the closest thing hit along
       * a 5 by 5 grid of rays there (anything within 3 m blocks the opening view). `seen`: whether
       * each of `points` is on screen with nothing solid in front of it.
       */
      viewBlock: (points: { x: number; y: number; z: number }[] = []) => {
        const cam = views.camera;
        cam.updateMatrixWorld(true);
        const ray = new THREE.Raycaster();
        const solid = (o: THREE.Object3D) => {
          for (let a: THREE.Object3D | null = o; a; a = a.parent) if (!a.visible || a === cam) return false;
          const m = o as THREE.Mesh;
          return !!m.isMesh && !(o as THREE.Sprite).isSprite;
        };
        const first = () =>
          ray.intersectObjects(views.scene.children, true).find((h) => solid(h.object)) ?? null;
        const near: { d: number; name: string }[] = [];
        for (let i = 0; i < 5; i++)
          for (let j = 0; j < 5; j++) {
            ray.setFromCamera(new THREE.Vector2(-1 / 3 + (i / 4) * (2 / 3), -1 / 3 + (j / 4) * (2 / 3)), cam);
            const h = first();
            if (h)
              near.push({ d: h.distance, name: h.object.name || h.object.parent?.name || h.object.type });
          }
        near.sort((a, b) => a.d - b.d);
        const seen = points.map((p) => {
          const v = new THREE.Vector3(p.x, p.y, p.z);
          const ndc = v.clone().project(cam);
          if (ndc.z > 1 || Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) return false;
          const from = cam.getWorldPosition(new THREE.Vector3());
          const dist = from.distanceTo(v);
          ray.set(from, v.clone().sub(from).normalize());
          const h = first();
          return !h || h.distance > dist - 2.5;
        });
        return { near: near.slice(0, 5), seen };
      },
      firstHour: (since = 0, radioSince = 0) => {
        const w = play.world;
        const s = play.shift ?? lastShift;
        const bot = play.autopilot;
        return {
          mode,
          clock: bot?.clock ?? 0,
          stuck: bot ? [...bot.stuck] : [],
          call: w
            ? {
                id: w.incident.id,
                seed: w.seed,
                t: w.t,
                tut: w.mission.tut?.step ?? null,
                steps: w.incident.tutorial?.length ?? 0,
              }
            : null,
          events: (w?.events ?? []).slice(since).map((e) => ({
            t: e.t,
            type: e.type,
            ...('text' in e && typeof e.text === 'string' ? { text: e.text } : {}),
          })),
          shift: s
            ? {
                t: s.t,
                length: s.length,
                ended: s.ended,
                radio: s.radio.slice(radioSince).map((r) => ({ t: r.t, who: r.who, text: r.text })),
                radioCount: s.radio.length,
                calls: s.calls.map((c) => ({
                  n: c.n,
                  kind: c.kind,
                  state: c.state,
                  offeredAt: c.offeredAt,
                  acceptedAt: c.acceptedAt ?? null,
                  startedAt: c.startedAt ?? null,
                  endedAt: c.endedAt ?? null,
                })),
              }
            : null,
          captions: play.liveCaptions(),
          at: w ? { x: w.officer.pos.x, z: w.officer.pos.z, seated: !!w.officer.seated } : null,
        };
      },
      /** Test only: what carving wounds has cost so far, and how many pristine body parts are cached. */
      sculptStats: () => sculptStats(),
      /** Test only: which tool is on screen and how far up it is, and which models are showing. */
      hand: () => play.chest.hand(),
      /** Test only: the pistol's slide and spent cases, and where its sights are on screen. */
      pistolLook: () => play.chest.pistolLook(),
      sights: (height: number) => play.chest.sights(height),
      /** Test only: the tool's sway (tuck against a wall, low ready), and whether anything is between the eye and its tip. */
      swayLook: () => {
        const w = play.world;
        const eye = views.camera.position;
        const tip = play.chest.muzzleWorld();
        return {
          ...play.chest.swayLook(),
          tip: tip.toArray(),
          clear: !w || lineOfSight(w, { x: eye.x, y: eye.y, z: eye.z }, { x: tip.x, y: tip.y, z: tip.z }),
        };
      },
      /** Test only: the spray can's guard and gauge, the clouds in the air, and how hard the view stings. */
      sprayLook: () => ({ ...play.chest.sprayLook(), clouds: play.mist.look(), sting: play.mist.sting() }),
      /** Test only: your taser's readout and arc, the wires still joined to something, and the wires left lying. */
      taserLook: () => ({
        ...play.chest.taserLook(),
        wires: play.tasers.wires.look(),
        lying: play.tasers.wires.lying(),
        muzzle: play.chest.muzzleWorld().toArray(),
      }),
      /** Test only: the tool in each partner's hand (0 none, 1 pistol, 2 taser, 3 spray), how far it is drawn and its kick. */
      mateTools: () => views.teammates.map((h) => (h ? { ...h.tools.look(), shown: h.gun.visible } : null)),
      /** Test only: recolours the first-person hands. */
      handLook: (look: HandLook) => play.chest.setHandLook(look),
      /** Test only: holds up the empty left hand that switches the bodycam off (0 = away, 1 = at the lens). */
      offHand: (reach: number, press = 0) => play.chest.camOff(0, reach, press),
      /** Test only: where shots leave from (the officer's eye). */
      officerEye: () => (play.world ? officerEye(play.world) : null),
      /** Test only: the middle of each of the main suspect's hit capsules, in `HIT_PARTS` order. */
      driverHitParts: () => {
        const w = play.world;
        if (!w) return [];
        return hitVolumes(driverSkeleton(w), tripping(w)).map((h) => ({
          zone: h.zone,
          x: (h.a.x + h.b.x) / 2,
          y: (h.a.y + h.b.y) / 2,
          z: (h.a.z + h.b.z) / 2,
        }));
      },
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
      /** Rendered bystanders: where each one stands and whether it is on show. */
      viewCivilians: () => views.civilians.map(onShow),
      /** Co-op connection state. */
      coop: () => ({
        status: coop.status,
        code: coop.code,
        me: coop.me,
        names: [...coop.names],
        host: coop.isHost,
        players: coop.players.map((p) => p.name),
      }),
      coopHost: (name: string) => coop.host(name, coopPick()),
      coopJoin: (code: string, name: string) => coop.join(code, name),
      coopStart: () => coop.start(coopPick()),
      voice: () => voice.info(),
      /** Rendered teammates (null for your own officer). */
      viewTeammates: () => views.teammates.map((h) => h && onShow(h)),
      editor: editing.editor,
      toMenu,
      /** The key hint on screen, and what the use outline is on (ids), for tests. */
      hint: () => play.hint,
      /** Spike strips drawn on the road, and whether the carry outline is showing. */
      strips: () => views.strips.shown(),
      /** Smashed building fronts showing. */
      crashes: () => views.crashes.shown(),
      useTarget: () => (play.useTarget ? { kind: play.useTarget.kind, id: play.useTarget.id } : null),
      /** Starts the ride-along tutorial, as the title screen's button does. */
      rideAlong: startRideAlong,
      /** Marks the ride-along done, as finishing or skipping it does (so Play opens the Play screen). */
      skipRideAlong: markRideAlong,
      /** Tutorial step now: its id and number, or null. */
      tutorial: () => {
        const w = play.world;
        const t = w?.mission.tut;
        const s = w?.incident.tutorial?.[t?.step ?? -1];
        return s ? { id: s.id, n: t!.step } : null;
      },
      /** Captions showing now: who is speaking and what (test hook). */
      captions: () => play.liveCaptions(),
      lines: () => play.spokenLines(),
      reactions: () => play.reactions(),
      /** Which menu screen is up (null while the menu is hidden). */
      menuScreen: () => (menu.visible ? menu.screen : null),
      /** Which camera the incident video is showing: body, dash, sec (a shop's security camera), dog (the K9's) or fall. */
      videoShot: () => video.shot(),
      videoAdvance: (seconds: number) => {
        for (let s = 0; s < seconds - 1e-9; s += 1 / 30) video.tick(1 / 30);
        video.render(0);
      },
    },
  };
  installDebugApi(host);
  addEventListener('pagehide', () => keepForLater());
  // The page was reloaded in the middle of a co-op game: straight back in, unless the link is for another room.
  const invited = new URLSearchParams(location.search).get('room')?.toUpperCase();
  const seat = savedSeat();
  if (seat && (!invited || invited === seat.code) && coop.comeBack()) {
    menu.go('coop');
    panel.status('Your seat is saved. Getting you back in.');
  }
  return {
    frame,
    host,
    /** Resolves once the title screen's shaders are built (or the browser gave up on doing it ahead). */
    ready: renderer.prewarm(views.scene, views.camera).catch(() => undefined),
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
    /** For the checks that play co-op without anybody at the buttons. */
    coop,
  };
}
