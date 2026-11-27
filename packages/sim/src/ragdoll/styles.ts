import type { RagdollStyle } from '@ci/shared';

/** The "floppy" style; must stay equal to content/physics/ragdoll.json (a test checks). */
export const DEFAULT_RAGDOLL_STYLE: RagdollStyle = {
  impulse: 1.8,
  gravity: 1,
  damping: 0.992,
  limitLoose: 0.25,
  bounce: 0.15,
  spin: 0.6,
  twitch: 1.0,
  stiffDuration: 0.9,
  maxSpeed: 12,
  dramaChance: 0.3,
  dramaBoost: 2.6,
};
