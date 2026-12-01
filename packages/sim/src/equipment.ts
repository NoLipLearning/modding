import type { Equipment } from '@ci/shared';

/** Default loadout numbers; must stay equal to content/equipment/default.json (a test checks). */
export const DEFAULT_EQUIPMENT: Equipment = {
  pistol: {
    magSize: 15,
    mags: 3,
    fireInterval: 0.16,
    reloadTime: 1.6,
    reloadReadyAt: 1.3,
    spreadHip: 0.05,
    spreadAim: 0.004,
    spreadMove: 0.012,
    range: 250,
    damage: { head: 160, torso: 42, arm: 20, leg: 26 },
  },
  taser: {
    spareCartridges: 2,
    range: 9,
    fireInterval: 0.5,
    reloadTime: 2,
    reloadReadyAt: 1.8,
    tasedFor: 5.5,
  },
  pepper: { charges: 3, range: 3.4, cone: 0.32, fireInterval: 1.2 },
  suspectPistol: {
    damage: [24, 36],
    fireInterval: [0.75, 1.4],
    baseHit: 0.62,
    hitFalloff: 0.022,
    movingPenalty: 0.16,
    crouchPenalty: 0.12,
    hitRange: [0.12, 0.8],
  },
};
