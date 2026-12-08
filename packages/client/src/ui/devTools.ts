import { browserVoiceOn, setBrowserVoice } from '../audio/speech';
import { PERSONALITIES, RANKS, rankIndex, xpProgress, type ModId } from '@ci/sim';
import type { Incident, TimeOfDay } from '@ci/shared';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Records a traffic stop driver can have (the cast ids of content/incidents/traffic-stop.json). */
export const STOP_RECORDS = ['clean', 'suspended', 'expired', 'dui', 'warrant', 'stolen'] as const;

/** What the developer pinned for the traffic stop; a missing key keeps the seeded roll. */
export type StopOverrides = { personality?: string; reason?: string; record?: string };

export type DevDeps = {
  /** The traffic stop call, for its list of stop reasons. */
  trafficStop: Incident | undefined;
  /** Starts a Patrol Shift with these modifiers (and as the first shift, or not). */
  startShift(o: { mods: ModId[]; firstShift: boolean; time: TimeOfDay }): void;
  /** The save's XP, and a way to set it. */
  xp(): number;
  setXp(xp: number): void;
  /** Marks the ride-along as not done, so Play starts it again. */
  resetRideAlong(): void;
  /** Whether every case on the board is open whatever the rank, and a way to switch that. */
  allCases(): boolean;
  setAllCases(on: boolean): void;
  /** How many shapes, pictures and shader programs the graphics card is holding right now. */
  memory(): { geometries: number; textures: number; programs: number };
  /** "Voices this call: 41 real, 3 murmur", with the murmured lines (the sound ledger). */
  voices(): string;
  modifiers: readonly { id: ModId; name: string; blurb: string }[];
  /** Fills a checklist of the modifiers (the same one the Play screen uses). */
  bindModList(root: HTMLElement, get: () => ModId[], set: (m: ModId[]) => void): () => void;
};

const option = (value: string, text: string) => {
  const o = document.createElement('option');
  o.value = value;
  o.textContent = text;
  return o;
};

/**
 * The developer menu's test tools for the newer systems: traffic stop overrides (personality,
 * reason, record), a Patrol Shift quick start with chosen modifiers and the first-shift switch,
 * and career tools (set XP or rank, reset the ride-along). Returns the current overrides and a
 * refresh for the career line.
 */
export function bindDevTools(d: DevDeps): { stop(): StopOverrides; refresh(): void } {
  const pers = $<HTMLSelectElement>('devPersonality');
  pers.replaceChildren(
    option('random', 'Random (by seed)'),
    ...PERSONALITIES.map((p) => option(p.id, p.name)),
  );
  const reason = $<HTMLSelectElement>('devReason');
  const reasons = d.trafficStop?.story?.vars?.reason ?? [];
  reason.replaceChildren(option('random', 'Random (by seed)'), ...reasons.map((r) => option(r, r)));
  const record = $<HTMLSelectElement>('devRecord');
  record.replaceChildren(option('random', 'Random (by seed)'), ...STOP_RECORDS.map((r) => option(r, r)));

  let mods: ModId[] = [];
  const syncMods = d.bindModList(
    $('devModList'),
    () => mods,
    (m) => (mods = m),
  );
  syncMods();
  const first = $<HTMLInputElement>('devFirstShift');
  const time = $<HTMLSelectElement>('devTime');
  $('devShiftBtn').addEventListener('click', () =>
    d.startShift({ mods: [...mods], firstShift: first.checked, time: time.value as TimeOfDay }),
  );

  const rank = $<HTMLSelectElement>('devRank');
  rank.replaceChildren(...RANKS.map((r, i) => option(String(i), `${i + 1}. ${r.title} (${r.xp} XP)`)));
  const xp = $<HTMLInputElement>('devXp');
  const now = $('devCareerNow');
  // A count that keeps climbing call after call means something is never freed (a memory leak).
  const mem = $('devMemory');
  const mem0 = d.memory();
  const refresh = () => {
    const m = d.memory();
    mem.textContent =
      `Now: ${m.geometries} shapes, ${m.textures} pictures, ${m.programs} shaders. ` +
      `When the game opened: ${mem0.geometries}, ${mem0.textures}, ${mem0.programs}. ` +
      `If these keep growing after every call, tell Claude.`;
    $('devVoices').textContent = d.voices();
    const p = xpProgress(d.xp());
    now.textContent = `Now: ${p.title}, ${Math.floor(d.xp())} XP.`;
    rank.value = String(p.rank);
    xp.value = String(Math.floor(d.xp()));
    $<HTMLInputElement>('devAllCases').checked = d.allCases();
  };
  // Picking a rank fills in the XP it takes; Apply writes whatever the number says.
  rank.addEventListener('change', () => (xp.value = String(RANKS[Number(rank.value)]!.xp)));
  xp.addEventListener('input', () => {
    const v = Math.max(0, Math.floor(Number(xp.value) || 0));
    rank.value = String(rankIndex(v));
  });
  $('devXpApply').addEventListener('click', () => {
    d.setXp(Math.max(0, Math.floor(Number(xp.value) || 0)));
    refresh();
  });
  $('devRideReset').addEventListener('click', () => {
    d.resetRideAlong();
    refresh();
  });
  const all = $<HTMLInputElement>('devAllCases');
  all.addEventListener('change', () => {
    d.setAllCases(all.checked);
    refresh();
  });
  // Lines with no recorded clip: radio static (default) or the browser's own voice.
  const tts = $<HTMLInputElement>('devBrowserVoice');
  tts.checked = browserVoiceOn();
  tts.addEventListener('change', () => setBrowserVoice(tts.checked));
  refresh();

  const pick = (sel: HTMLSelectElement) => (sel.value === 'random' ? undefined : sel.value);
  return {
    stop: () => {
      const o: StopOverrides = {};
      const p = pick(pers);
      const r = pick(reason);
      const rec = pick(record);
      if (p) o.personality = p;
      if (r) o.reason = r;
      if (rec) o.record = rec;
      return o;
    },
    refresh,
  };
}
