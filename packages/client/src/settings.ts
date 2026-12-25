import type { RagdollStyleName } from '@ci/shared';
import { cleanMods, type DriverMode, type ModId } from '@ci/sim';
import { cleanCustom, QUALITY, QUALITY_NAMES, type GraphicsChoice, type QualityPreset } from './quality';

export type GoreLevel = 'full' | 'reduced' | 'off';
/** `models` uses the imported character pack when present; `boxes` keeps the code-built people. */
export type Bodies = 'models' | 'boxes';
export type Settings = {
  /** Incident id of the selected mission (unknown ids fall back to the first mission). */
  mission: string;
  gore: GoreLevel;
  driver: DriverMode;
  sens: number;
  /** A preset, `auto` (picked from a quick probe, then kept inside the frame budget: see perf.ts), or `custom` (see `custom`). */
  quality: GraphicsChoice;
  /** The player's own graphics mix, used while `quality` is `custom` (starts as High). */
  custom: QualityPreset;
  /** 0-1. Everything, and voices on top of that. */
  volume: number;
  voiceVolume: number;
  ragdoll: RagdollStyleName;
  /** Off by default: nothing is blurred unless the player asks for it. */
  faceBlur: boolean;
  /** Words like "calm" or "hands not visible" under the crosshair. Off by default: the player reads people for themselves. */
  bodyLanguageHints: boolean;
  /** Small key prompts that appear when they matter ("T Talk") and retire once you've used them. */
  hints: boolean;
  /** A soft glow round the person, door or car door you can use. */
  useOutlines: boolean;
  /** A marker showing where to go: the call's address on a shift, the scene on a call. */
  waypoints: boolean;
  /** Say orders out loud into the microphone (off by default: the browser's speech service hears it). */
  voiceCommands: boolean;
  /** Mic mode: hold the mic key and say the order (off by default; Q and the wheel always work). */
  micMode: boolean;
  /** Who turns mic-mode speech into words: a small model on this computer (private, every browser) or the browser's speech service (Chrome/Edge, sends audio to it). */
  micListener: 'offline' | 'browser';
  bodies: Bodies;
  /** Your name on co-op calls (empty until you type one). */
  name: string;
  /** Shows the Developer button on the main menu. Off for players; the ` key opens it anyway. */
  devButton: boolean;
  /** 0-1: how strong the bodycam's lens warp, wobble, head bob and hit shake are (comfort). */
  camFx: number;
  /** Vertical field of view in degrees. */
  fov: number;
  captionSize: CaptionSize;
  /** On-screen text (the HUD's prompts, captions, objectives): 1, 1.25 or 1.5 times. */
  textScale: TextScale;
  /** The menus pick their own size from the screen; off once the player picks a text size. */
  textAuto: boolean;
  /** 0-1: world sounds, and the shoulder radio (dispatch). */
  sfxVolume: number;
  radioVolume: number;
  /** 0-1: the music on the title screens. */
  musicVolume: number;
  invertY: boolean;
  /** Right mouse toggles the raised weapon instead of holding it up. */
  aimToggle: boolean;
  /** Your own keys: action -> KeyboardEvent.code. Missing actions use the defaults in keys.ts. */
  keys: Partial<Record<string, string>>;
  /** Modifiers switched on for a normal Patrol Shift ("mutators"). */
  mutators: ModId[];
  /** Thirty minutes on patrol instead of fifteen. */
  longShift: boolean;
  /** Anonymous beta numbers (plan B2): on unless the player turns it off. */
  shareNumbers: boolean;
  /** Keep the last ~15 seconds of play (picture and sound) ready to attach to a bug report (F8). */
  bugClips: boolean;
};
export type CaptionSize = 'small' | 'medium' | 'large';
export type TextScale = 1 | 1.25 | 1.5;
export const TEXT_SCALES: readonly TextScale[] = [1, 1.25, 1.5];
export const CAPTION_PX: Record<CaptionSize, number> = { small: 18, medium: 22, large: 30 };
export const FOV_RANGE = [60, 90] as const;

export const GORE_AMOUNT: Record<GoreLevel, number> = { full: 1, reduced: 0.35, off: 0 };
export const DEFAULT_SETTINGS: Settings = {
  mission: 'traffic-stop',
  gore: 'full',
  driver: 'asHappened',
  sens: 1,
  // Auto picks a preset for this machine. A test page pins Medium: a software renderer would send
  // Auto down to Low and change the look (and the shaders) the checks are made against.
  quality: typeof location !== 'undefined' && /[?&]test=1\b/.test(location.search) ? 'medium' : 'auto',
  custom: { ...QUALITY.high },
  volume: 0.8,
  voiceVolume: 1,
  ragdoll: 'floppy',
  faceBlur: false,
  bodyLanguageHints: false,
  hints: true,
  useOutlines: true,
  waypoints: true,
  voiceCommands: false,
  micMode: false,
  micListener: 'offline',
  shareNumbers: true,
  bugClips: true,
  bodies: 'models',
  name: '',
  devButton: false,
  camFx: 1,
  fov: 74,
  captionSize: 'medium',
  textScale: 1,
  textAuto: true,
  sfxVolume: 1,
  radioVolume: 1,
  musicVolume: 0.7,
  invertY: false,
  aimToggle: false,
  keys: {},
  mutators: [],
  longShift: false,
};

const KEY = 'ci-settings-v1';
const GORES: readonly GoreLevel[] = ['full', 'reduced', 'off'];
const DRIVERS: readonly DriverMode[] = ['asHappened', 'random', 'fight', 'comply', 'flee'];
const QUALITIES: readonly GraphicsChoice[] = [...QUALITY_NAMES, 'auto', 'custom'];
const unit = (v: unknown, d: number) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
const RAGDOLLS: readonly RagdollStyleName[] = ['realistic', 'floppy', 'ridiculous'];

/** Keeps only string -> string pairs from a stored key map. */
function cleanKeys(raw: unknown): Partial<Record<string, string>> {
  const out: Partial<Record<string, string>> = {};
  if (raw && typeof raw === 'object')
    for (const [k, v] of Object.entries(raw as Record<string, unknown>))
      if (typeof v === 'string' && v.length < 32) out[k] = v;
  return out;
}

/** Per-viewer convenience only; storage can be missing or throw, so every access is guarded. */
export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Settings> | null;
    if (!raw) return { ...DEFAULT_SETTINGS };
    return {
      mission: typeof raw.mission === 'string' && raw.mission ? raw.mission : DEFAULT_SETTINGS.mission,
      gore: GORES.includes(raw.gore as GoreLevel) ? (raw.gore as GoreLevel) : DEFAULT_SETTINGS.gore,
      driver: DRIVERS.includes(raw.driver as DriverMode)
        ? (raw.driver as DriverMode)
        : DEFAULT_SETTINGS.driver,
      sens: typeof raw.sens === 'number' && raw.sens > 0 && raw.sens < 5 ? raw.sens : DEFAULT_SETTINGS.sens,
      quality: QUALITIES.includes(raw.quality as GraphicsChoice)
        ? (raw.quality as GraphicsChoice)
        : DEFAULT_SETTINGS.quality,
      custom: cleanCustom(raw.custom),
      volume: unit(raw.volume, DEFAULT_SETTINGS.volume),
      voiceVolume: unit(raw.voiceVolume, DEFAULT_SETTINGS.voiceVolume),
      ragdoll: RAGDOLLS.includes(raw.ragdoll as RagdollStyleName)
        ? (raw.ragdoll as RagdollStyleName)
        : DEFAULT_SETTINGS.ragdoll,
      faceBlur: raw.faceBlur === true,
      bodyLanguageHints: raw.bodyLanguageHints === true,
      hints: raw.hints !== false,
      useOutlines: raw.useOutlines !== false,
      waypoints: raw.waypoints !== false,
      voiceCommands: raw.voiceCommands === true,
      micMode: raw.micMode === true,
      micListener: raw.micListener === 'browser' ? 'browser' : 'offline',
      shareNumbers: raw.shareNumbers !== false,
      bugClips: raw.bugClips !== false,
      bodies: raw.bodies === 'boxes' ? 'boxes' : 'models',
      name: typeof raw.name === 'string' ? raw.name.slice(0, 16) : '',
      devButton: raw.devButton === true,
      camFx: unit(raw.camFx, DEFAULT_SETTINGS.camFx),
      fov:
        typeof raw.fov === 'number' && raw.fov >= FOV_RANGE[0] && raw.fov <= FOV_RANGE[1]
          ? raw.fov
          : DEFAULT_SETTINGS.fov,
      captionSize: (['small', 'medium', 'large'] as const).includes(raw.captionSize as CaptionSize)
        ? (raw.captionSize as CaptionSize)
        : DEFAULT_SETTINGS.captionSize,
      textScale: TEXT_SCALES.includes(raw.textScale as TextScale)
        ? (raw.textScale as TextScale)
        : DEFAULT_SETTINGS.textScale,
      // Saved before there was an automatic size: 100 percent was just the default, more was a choice.
      textAuto:
        typeof raw.textAuto === 'boolean' ? raw.textAuto : raw.textScale !== 1.25 && raw.textScale !== 1.5,
      sfxVolume: unit(raw.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      radioVolume: unit(raw.radioVolume, DEFAULT_SETTINGS.radioVolume),
      musicVolume: unit(raw.musicVolume, DEFAULT_SETTINGS.musicVolume),
      invertY: raw.invertY === true,
      aimToggle: raw.aimToggle === true,
      keys: cleanKeys(raw.keys),
      mutators: cleanMods(raw.mutators),
      longShift: raw.longShift === true,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage blocked: settings just won't persist */
  }
}
