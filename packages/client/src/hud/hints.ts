import {
  canClear,
  commandEnabled,
  fleetCar,
  lowOnAmmo,
  needsFix,
  sceneChoices,
  sceneHasCall,
  seatOf,
  commandTarget,
  someoneInView,
  type World,
} from '@ci/sim';
import { shownClock } from '../render/timeOfDay';
import { keyLabel, type Action, type KeyMap } from '../keys';
import { W, H } from '../render/renderer';
import { drawPrompt } from './prompt';
import { fs } from './scale';

export type HintId =
  | 'ammo'
  | 'repair'
  | 'talk'
  | 'light'
  | 'reload'
  | 'notes'
  | 'lights'
  | 'crouch'
  | 'sprint'
  | 'search'
  | 'codeFour'
  | 'trunk';
export type Hint = { id: HintId; key: string; text: string };

/** A hint retires once its action has been used this many times (saved with the player). */
export const HINT_USES = 3;
/** The condition must hold this long before the hint shows, so nothing flickers. */
const SETTLE_S = 0.8;
/** One hint shows at most this long per call, then keeps quiet. */
const SHOW_S = 12;

/** Where the hints read and write what the player has already learned. */
export type HintStore = {
  enabled(): boolean;
  uses(id: HintId): number;
  use(id: HintId): void;
};

/** What the hints need to know about the moment. */
export type HintCtx = {
  keys: KeyMap;
  /** The notebook is open. */
  notesOpen: boolean;
  /** Something else owns the screen (wheel, pause, tutorial, camera off): no hints. */
  busy: boolean;
};

/** It's dark out when the call's clock is between 7pm and 6am. */
export function isDark(w: World): boolean {
  const h = Number((w.scene?.clock ?? shownClock(w.incident.clock) ?? '02:14:07').split(':')[0]);
  return h >= 19 || h < 6;
}

/** Which hints would apply right now, most useful first. Pure: no timing, no memory. */
export function hintsNow(w: World, notesOpen: boolean): HintId[] {
  const o = w.officer;
  if (!o.alive || w.mission.ended) return [];
  // On patrol: lights while driving with them off. (Get in and get out are on the use bar.)
  if (w.opts.patrol) {
    const seat = seatOf(w, 0);
    const car = seat?.car ?? fleetCar(w);
    if (car && needsFix(car) && !w.fleet?.jobs.length && commandEnabled(w, 'repair')) return ['repair'];
    // A pursuit asked for a spike strip and none is out yet: the strips are in the trunk (plan K7).
    const p = w.pursuit;
    if (!seat && p && (p.phase === 'coming' || p.phase === 'chase') && !o.strip && !w.strips?.length)
      return ['trunk'];
    return seat?.seat === 0 && seat.car.speed > 4 && !seat.car.lights ? ['lights'] : [];
  }
  const out: HintId[] = [];
  // In a real call the scene does the talking until there is a choice to make.
  const watching = sceneHasCall(w) && !sceneChoices(w).length;
  const d = w.driver;
  const near = Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
  // Being shot at: get low.
  const shotAt = w.events.some((e) => e.type === 'shot' && e.by === 'driver' && w.t - e.t < 3);
  if (shotAt && !o.crouch) out.push('crouch');
  if (d.state === 'flee' && near > 4) out.push('sprint');
  if (lowOnAmmo(w) && !w.fleet && commandEnabled(w, 'ammo')) out.push('ammo');
  const emptyGun = o.weapon === 1 && o.ammo === 0 && o.mags > 0;
  const emptyTaser = o.weapon === 2 && o.taser === 0 && o.taserSpares > 0;
  if ((emptyGun || emptyTaser) && w.t >= o.reloadUntil) out.push('reload');
  // Cuffed is not checked: pat him down, then call Code 4.
  const searched = w.events.some((e) => e.type === 'search');
  if (d.state === 'cuffed' && !searched && near < 3 && !watching) out.push('search');
  if (canClear(w) && (d.state === 'cuffed' ? searched : w.t > 20) && w.t > 8) out.push('codeFour');
  if (!o.fl && isDark(w) && w.t > 3) out.push('light');
  // Nobody chats with the dead, unless somebody else is standing there.
  const answers = d.hp > 0 || commandTarget(w).kind === 'civilian';
  if (answers && someoneInView(w) && near < 12 && !watching) out.push('talk');
  if (!notesOpen && w.events.some((e) => e.type === 'note')) out.push('notes');
  return out;
}

const TEXT: Record<HintId, string> = {
  ammo: 'Hold: Radio for more ammo',
  repair: 'Hold: Radio to get your car fixed',
  talk: 'Talk',
  light: 'Flashlight',
  reload: 'Reload',
  notes: 'Notebook',
  lights: 'Lights (hold: siren)',
  crouch: 'Get down',
  sprint: 'Sprint after them',
  search: 'Hold: Pat down',
  codeFour: 'Code 4, call done',
  trunk: 'Spike strip: back of your car',
};
const KEY_OF: Record<HintId, Action> = {
  ammo: 'talk',
  repair: 'talk',
  talk: 'talk',
  light: 'light',
  reload: 'reload',
  notes: 'notes',
  lights: 'light',
  crouch: 'crouch',
  sprint: 'sprint',
  search: 'talk',
  codeFour: 'codeFour',
  trunk: 'use',
};

/**
 * Contextual key hints. Each shows only while it matters (and for a few seconds per call), with the
 * player's own key, and retires for good after the action has been used `HINT_USES` times.
 */
export function createHints(store: HintStore) {
  let world: World | null = null;
  let seen = 0;
  let wasLight = true;
  let wasNotes = false;
  let wasCrouch = false;
  let wasLights = false;
  const holding = new Map<HintId, number>();
  const shown = new Map<HintId, number>();

  const reset = (w: World) => {
    world = w;
    seen = w.events.length;
    wasLight = w.officer.fl;
    wasNotes = false;
    holding.clear();
    shown.clear();
  };

  return {
    /** Per frame; `dt` is real seconds. Returns the hint to draw, or null. */
    update(w: World, dt: number, ctx: HintCtx): Hint | null {
      if (w !== world) reset(w);
      // Count what the player does, even with hints off, so they retire on their own.
      for (; seen < w.events.length; seen++) {
        const e = w.events[seen]!;
        if ((e.oi ?? 0) !== 0) continue;
        if (e.type === 'search') store.use('search');
        if (e.type === 'cmd' && (e.id === 'ammo' || e.id === 'repair')) store.use(e.id);
        else if (e.type === 'cmd' || e.type === 'ask') store.use('talk');
        else if (e.type === 'reload') store.use('reload');
        else if (e.type === 'end' && e.reason === 'cleared') store.use('codeFour');
        else if (e.type === 'stripTaken') store.use('trunk');
      }
      if (w.officer.fl && !wasLight) store.use('light');
      wasLight = w.officer.fl;
      if (ctx.notesOpen && !wasNotes) store.use('notes');
      if (w.officer.crouch && !wasCrouch) store.use('crouch');
      wasCrouch = w.officer.crouch;
      const lights = !!seatOf(w, 0)?.car.lights;
      if (lights && !wasLights) store.use('lights');
      wasLights = lights;
      if (Math.hypot(w.officer.vel.x, w.officer.vel.z) > 5) store.use('sprint');
      wasNotes = ctx.notesOpen;

      if (!store.enabled() || ctx.busy) {
        holding.clear();
        return null;
      }
      const now = hintsNow(w, ctx.notesOpen);
      for (const id of Object.keys(TEXT) as HintId[]) {
        if (now.includes(id)) holding.set(id, (holding.get(id) ?? 0) + dt);
        else holding.delete(id);
      }
      const pick = now.find(
        (id) =>
          store.uses(id) < HINT_USES && (holding.get(id) ?? 0) >= SETTLE_S && (shown.get(id) ?? 0) < SHOW_S,
      );
      if (!pick) return null;
      shown.set(pick, (shown.get(pick) ?? 0) + dt);
      return { id: pick, key: keyLabel(ctx.keys[KEY_OF[pick]]), text: TEXT[pick] };
    },
  };
}
export type Hints = ReturnType<typeof createHints>;

/** A key cap and a word, under the crosshair (`above`: clear of a prompt there), on the prompt plate every key prompt uses. */
export function drawHint(ctx: CanvasRenderingContext2D, h: Hint, above = H): void {
  const y = Math.min(H / 2 + 74, above - fs(46));
  drawPrompt(ctx, [{ key: h.key, text: h.text }], W / 2, y, { size: 17 });
}
