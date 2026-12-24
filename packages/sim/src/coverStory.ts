import { aboutPerson, calledInText, type SimEvent } from '@ci/shared';
import type { Recording } from './recorder';
import type { Review } from './review';

/**
 * The department's cover story (Dec 20 audit, Eric's "chaos gets a reaction, not a score"): one line
 * that explains away the worst thing the officer actually did on this call, naming who it happened to.
 * It replaces scolding with spin. Pure and seeded, so every co-op player reads the same line.
 *
 * Picks the most outrageous fact first: a partner, a bystander, a bad shot, a lot of tasing, force
 * before any words, a dead or runaway suspect. A clean call gets suspicion instead.
 */

/** A pick that is the same for the same call (seed) and topic. */
function pick(seed: number, salt: string, list: readonly string[]): string {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (const ch of salt) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return list[h % list.length]!;
}

const fill = (s: string, who: string, n = 0) =>
  s
    .replace(/^\{who\}/, who.charAt(0).toUpperCase() + who.slice(1))
    .replaceAll('The {who}', who.replace(/^the /, 'The '))
    .replaceAll('the {who}', who)
    .replaceAll('{who}', who)
    .replaceAll('{n}', String(n));

const LINES = {
  partnerShot: [
    'The officer\'s partner walked into a round the department describes as "friendly".',
    'Both officers agree the partner was standing where the bullet was going to be.',
  ],
  partnerRoughed: [
    'The officers were conducting an unscheduled training exercise. Both passed.',
    'What looks like one officer assaulting another was a trust exercise. Trust was lost.',
  ],
  medic: [
    'The medic was mistaken for a threat because of his loud uniform.',
    'The department reminds medics that running toward an emergency looks suspicious.',
  ],
  bystanderTaser: [
    '{who} was tased after making what the officer called "aggressive eye contact". {who} has been placed on paid leave.',
    "{who} has been thanked for volunteering for the department's taser calibration program.",
    '{who} "fit the description". The description was "nearby".',
  ],
  bystanderGun: [
    '{who} was struck by a round the department describes as "self-directed".',
    "{who} stepped into the officer's line of fire, which the department considers trespassing.",
  ],
  bystanderSpray: [
    '{who} was lightly seasoned for officer safety. The department does not apologise for flavour.',
    '{who} has been reclassified as a crowd-control success story.',
  ],
  bystanderFist: [
    "{who} walked into the officer's fist at speed. The fist is recovering.",
    '{who} was de-escalated by hand.',
  ],
  bystanderCar: [
    '{who} was struck by a patrol car that the department says had the right of way. It was on the sidewalk.',
    '{who} damaged the hood of a patrol car. The department will be sending {who} the bill.',
  ],
  bystanderBeanbag: [
    '{who} was struck by a "less-lethal" bag of beans, which the department notes was organic.',
  ],
  phoneShot: [
    'The {who} was holding a phone, which the officer reasonably took for a phone with a gun in it.',
    'The {who} was filming the officer. The department considers that a weapon.',
  ],
  badShot: [
    'The {who} was shot while reaching for an explanation.',
    "The officer felt threatened by the {who}'s general vibe, which has been entered into evidence.",
    "The {who} made a sudden movement, in the officer's memory.",
  ],
  manyTases: [
    'The {who} was tased {n} times, once for each concern the officer had.',
    'The {who} was tased {n} times. The department calls this "thorough".',
    '{n} taser cycles were used. The {who} has asked that the department stop counting.',
  ],
  forceFirst: [
    'Force was used before any questions, which saved everyone time.',
    "The officer skipped the talking part, citing the department's commitment to efficiency.",
  ],
  dead: [
    'The {who} died of natural causes, the cause being the officer.',
    'The {who} is no longer a threat to the community, or to anything.',
  ],
  fled: [
    'The {who} is not in custody, by choice. The department respects his choice.',
    'The {who} left the scene to continue the investigation on his own.',
  ],
  sprayed: [
    'The {who} was pepper-sprayed for his own comfort.',
    'The {who} received a complimentary eye rinse, administered in advance.',
  ],
  tased: ['The {who} was tased as a courtesy.', "The {who} was briefly paused for everyone's safety."],
  force: [
    'Force was used. The department puts the amount at "some".',
    'Force was used on the {who}, all of it the approved kind.',
  ],
  clean: [
    'Nothing happened. Internal Affairs is suspicious.',
    'No force was used. The officer has been asked to explain himself.',
    'The call ended without incident. Command staff are monitoring the officer for signs of stress.',
  ],
} as const;

type Civ = Extract<SimEvent, { type: 'civilianHit' }>;

export function coverStory(rec: Recording, r: Omit<Review, 'ia'>): string {
  const ev = rec.events;
  const seed = rec.seed ?? 0;
  const suspect = calledInText(rec.suspect);
  const say = (key: keyof typeof LINES, who = suspect, n = 0) => {
    const text = pick(seed, key, LINES[key]);
    // "his choice", "his own comfort": the suspect. The clean lines' "himself" is the officer.
    return fill(who === suspect && text.includes('{who}') ? aboutPerson(text, rec.suspectSex) : text, who, n);
  };

  if (ev.some((e) => e.type === 'officerHit' && e.ff !== undefined && (e.by ?? 'gun') === 'gun'))
    return say('partnerShot');
  if (ev.some((e) => e.type === 'officerHit' && e.ff !== undefined)) return say('partnerRoughed');
  const hits = ev.filter((e): e is Civ => e.type === 'civilianHit' && e.by === 'officer');
  if (hits.some((e) => e.id.startsWith('medic:') && e.weapon !== 'car')) return say('medic');
  // The worst thing done to a bystander: a gun, then the taser, spray, fists, beanbag.
  const order = ['pistol', 'car', 'taser', 'spray', 'fist', 'beanbag'] as const;
  const worst = [...hits].sort((a, b) => order.indexOf(a.weapon) - order.indexOf(b.weapon))[0];
  if (worst) {
    const name = r.civilians.find((c) => c.id === worst.id)?.name ?? 'A bystander';
    const key = {
      pistol: 'bystanderGun',
      taser: 'bystanderTaser',
      spray: 'bystanderSpray',
      fist: 'bystanderFist',
      beanbag: 'bystanderBeanbag',
      car: 'bystanderCar',
    } as const;
    return say(key[worst.weapon], name);
  }
  if (r.unjustified > 0) {
    const phone = ev.some((e) => e.type === 'reveal' && e.item === 'phone');
    return say(phone ? 'phoneShot' : 'badShot');
  }
  const tases = ev.filter((e) => e.type === 'tased').length;
  if (tases >= 3) return say('manyTases', suspect, tases);
  if (r.items.some(([t]) => t.startsWith('Force used before any verbal command'))) return say('forceFirst');
  if (r.dead) return say('dead');
  if (r.fled) return say('fled');
  if (r.sprayed > 0) return say('sprayed');
  if (tases > 0) return say('tased');
  // Beanbags, fists and tackles: "no force was used" is a lie even this department can't print.
  if (ev.some((e) => e.type === 'beanbag' && e.hit && !e.critter)) return say('bystanderBeanbag');
  // Fists only when a fist or a tackle landed: a justified round or a missed dart is not "de-escalated by hand".
  if (ev.some((e) => (e.type === 'punch' && e.by === 'officer' && e.hit) || (e.type === 'takedown' && e.ok)))
    return say('bystanderFist');
  if (r.verdict.tone !== 'none') return say('force');
  return say('clean');
}
