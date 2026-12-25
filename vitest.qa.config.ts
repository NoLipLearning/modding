import { defineConfig } from 'vitest/config';
import LongestFirst from './tools/test-order.ts';

/**
 * `npm run qa`: the quick check every pull request runs before it merges. Sim only, no browser,
 * about two minutes on four cores. Our own checks live in packages/sim/qa; the rest are the
 * fastest existing tests for the things a friend notices first (stops, tasers, cuffs, K9, silence
 * of the dead, voice lines overlapping, state between calls, co-op sync).
 */
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 60000,
    sequence: { sequencer: LongestFirst },
    include: [
      'packages/sim/qa/**/*.qa.test.ts',
      // Scenes: every way through, and what happens when the player goes off script.
      'packages/sim/test/scene.test.ts',
      // The eighty dollar stop, window to back seat, and every way a player can wreck it.
      'packages/sim/test/eightyDollar.test.ts',
      // The gas station fire: a taser by the pump lights him, the truck gets moved, and every other way out.
      'packages/sim/test/tenDollars.test.ts',
      // The raccoon flood: the whole talk, every way out of it, and that all of them can be shot.
      'packages/sim/test/raccoons.test.ts',
      // In Use: the whole talk to the back seat, the slip on the evidence, and cuffed early (a second one on top).
      'packages/sim/test/inUse.test.ts',
      // The bank heist: every way through, the shootout only when it is time, and the held gun as a threat.
      'packages/sim/test/bankHeist.test.ts',
      // Third Time Today: the whole day to a peaceful end, saying nothing at all, and every other way out.
      'packages/sim/test/thirdTime.test.ts',
      // Gestures on the words, and none on calls that don't ask for them.
      'packages/sim/test/lineBeats.test.ts',
      // Faces, gestures and glances on every line of the ordinary calls.
      'packages/sim/test/lineActing.test.ts',
      'packages/sim/test/filledLines.test.ts',
      'packages/sim/test/friends.test.ts',
      'packages/sim/test/streetReactions.test.ts',
      'packages/sim/test/replayGrip.test.ts',
      'packages/client/test/heldGun.test.ts',
      // Paused means still; calm heads stay put; things are in the fist; folded arms are folded.
      'packages/client/test/loop.test.ts',
      'packages/client/test/calmHead.test.ts',
      'packages/client/test/holding.test.ts',
      // Bags hang firmly and never go through whoever carries them, on every build, walls included.
      'packages/client/test/bagsClear.test.ts',
      // The bank's dye pack goes up as pink smoke, never as lumps of blood.
      'packages/client/test/dyeSmoke.test.ts',
      // Water from a hose cuts holes in flames and smoke.
      'packages/client/test/waterCuts.test.ts',
      // Hands stay out of faces and never snap; nobody in a call wears anybody else's top.
      'packages/client/test/peopleHands.test.ts',
      // Everyone's clothes have their seams and pockets, and wounds and blood still win over them.
      'packages/client/test/clothes.test.ts',
      'packages/sim/test/wardrobe.test.ts',
      // Hats fit over every hairdo and head, and straps, cords and bags lie on every body.
      'packages/client/test/hatFit.test.ts',
      'packages/client/test/roofFit.test.ts',
      // Feet stay where they are put, knees bend the right way, and nobody glides along on stiff legs.
      'packages/sim/test/gait.test.ts',
      // Hurt and panicking people lurch and twitch, and still get where they are going.
      'packages/sim/test/unsteady.test.ts',
      // The taser, as drawn: it shakes hard, nobody hops, and heads stay above the floor.
      'packages/client/test/tased.test.ts',
      'packages/client/test/steps.test.ts',
      'packages/client/test/ankle.test.ts',
      // The fallen lie on the ground, not in it, and so do hands and knees.
      'packages/client/test/offFloor.test.ts',
      // Arms and guns stop at walls.
      'packages/client/test/offWalls.test.ts',
      // No gesture puts a hand in a head or throws an arm.
      'packages/client/test/posesClear.test.ts',
      'packages/director/test/plan.test.ts',
      'packages/director/test/adaptive.test.ts',
      // The video of the newer calls says who and what was really there.
      'packages/director/test/newCalls.test.ts',
      // Traffic and patrol.
      'packages/sim/test/laneSide.test.ts',
      'packages/client/test/bloodPools.test.ts',
      'packages/client/test/clothImpact.test.ts',
      'packages/sim/test/traffic.test.ts',
      'packages/sim/test/shift.test.ts',
      // Traffic stops, end to end.
      'packages/sim/test/stop.test.ts',
      'packages/sim/test/staysInCar.test.ts',
      // Cars and people: thirty real hits in a row, and co-op players seeing the same fall.
      'packages/sim/test/carHit.test.ts',
      'packages/sim/test/officerDown.test.ts',
      // Horde.
      'packages/sim/test/horde.test.ts',
      'packages/sim/test/hordeFall.test.ts',
      'packages/sim/test/hordeCoop.test.ts',
      'packages/client/test/hordeDrawCalls.test.ts',
      // The town stays light to draw: far shops are drawn simply, a clean street draws no blood.
      'packages/client/test/townDetail.test.ts',
      // Shooting, death, ragdoll, taser, cuffing, K9.
      'packages/sim/test/combat.test.ts',
      'packages/sim/test/ragdoll-world.test.ts',
      'packages/sim/test/struggle.test.ts',
      'packages/sim/test/friendlyFire.test.ts',
      // The dead stay silent, and voice lines do not talk over each other.
      'packages/sim/test/checkins.test.ts',
      'packages/sim/test/floor.test.ts',
      'packages/sim/test/interrupt.test.ts',
      'packages/client/test/speechQueue.test.ts',
      'packages/client/test/expressions.test.ts',
      'packages/sim/test/expressions.test.ts',
      'packages/client/test/npcSpeech.test.ts',
      // Every person has a card, and a second suspect his own voice.
      'packages/client/test/castSheet.test.ts',
      // Every call's story holds together, and every name a driver can have is in the voice list.
      'packages/sim/test/stories.test.ts',
      'packages/client/test/arcadeDialogue.test.ts',
      'packages/client/test/localTranscript.test.ts',
      // Every person's body, picture and voice are the same sex.
      'packages/sim/test/sexes.test.ts',
      'packages/sim/test/pronouns.test.ts',
      'packages/client/test/voiceTone.test.ts',
      // Co-op stays in sync.
      'packages/sim/test/netcode.test.ts',
      'packages/sim/test/shiftNet.test.ts',
      'packages/sim/test/coop.test.ts',
      // A resync leaves the blood, the hands and the markers as they are.
      'packages/client/test/resyncScene.test.ts',
    ],
  },
});
