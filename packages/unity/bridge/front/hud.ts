/** The world as the display shows it, once a picture, for Front/Hud/Hud.cs: `HudFacts`. `cues`: the setting for body language is on. */
import {
  aidSecondsLeft,
  allSuspects,
  BANDAGE_S,
  canAid,
  canBandage,
  canClear,
  commandTarget,
  gunsIn,
  handsFull,
  sceneHasCall,
  sceneOffers,
  seesSuspect,
  someoneInView,
  targetSuspect,
  trunkCar,
  useHint,
  visibleCues,
  type Shift,
  type World,
} from '@ci/sim';
import { shownClock } from '../../../client/src/render/timeOfDay';
import { crosshairFacts } from './crosshair';
import { notebookFacts } from './notebook';
import { objectivesFacts } from './objectives';
import { shiftFacts } from './shift';
import { tutorialFacts } from './tutorial';

/** Whether what the person you face is doing can be seen: never "KNIFE" through a wall. (A bystander you face always is.) */
function facingInSight(w: World): boolean {
  if (commandTarget(w).kind === 'civilian') return true;
  const d = allSuspects(w)[targetSuspect(w)];
  return !!d && seesSuspect(w, d);
}

export function hudFacts(w: World, { shift, cues }: { shift?: Shift | null; cues?: boolean } = {}) {
  const o = w.officer;
  const { roles, fpv } = w.incident;
  const car = trunkCar(w, o);
  return {
    t: w.t,
    clock: w.scene?.clock ?? shownClock(w.incident.clock),
    later: w.scene?.later,
    name: o.name,
    alive: o.alive,
    seated: !!o.seated,
    hp: o.hp,
    deathT: o.deathT,
    weapon: o.weapon,
    ammo: o.ammo,
    magSize: w.equipment.pistol.magSize,
    mags: o.mags,
    taser: !!o.taser,
    taserSpares: o.taserSpares,
    pepper: o.pepper,
    gun: o.longGun && {
      id: o.longGun.id,
      loading: !!o.longGun.loadAt,
      mag: o.longGun.mag,
      spare: o.longGun.spare,
    },
    handsFull: handsFull(o),
    reloadUntil: o.reloadUntil,
    cuffProg: o.cuffProg,
    bleed: o.wound?.bleed,
    bandage: o.wound?.bandage,
    bandageS: BANDAGE_S,
    pos: o.pos,
    yaw: o.yaw,
    down: o.down && { until: o.down.until, prog: o.down.prog, soon: !!(o.down.tased || o.down.winded) },
    refused: o.refused,
    missionRefused: w.mission.refused,
    ended: !!w.mission.ended,
    patrol: !!w.opts.patrol,
    choosing: sceneOffers(w).length > 0,
    talking: sceneHasCall(w),
    inView: someoneInView(w),
    use: useHint(w),
    trunk: car && gunsIn(car, w.equipment).map((g) => g.id),
    aid: canAid(w) ? aidSecondsLeft(w.driver) : null,
    canBandage: canBandage(o),
    canClear: canClear(w),
    cues: cues && facingInSight(w) ? visibleCues(w) : [],
    one: roles.driver.label,
    two: roles.extras?.[0]?.label,
    fpvTitle: fpv?.open.title,
    fpvSub: fpv?.open.sub,
    aim: crosshairFacts(w),
    objectives: objectivesFacts(w),
    tutorial: tutorialFacts(w),
    notebook: notebookFacts(w),
    shift: shift ? shiftFacts(shift) : null,
  };
}
