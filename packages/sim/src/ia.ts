import type { Recording } from './recorder';
import type { Review } from './review';

/**
 * The Internal Affairs card at the end of a call (playtest, Dec 10): which policies the officer broke,
 * what the department does about it, and what happened to everyone afterwards. Satire: at Paid Leave PD
 * the worse you behave the more paid leave you get, until it stops being funny and you're fired.
 * Per call only; nothing carries into the next shift (Eric's standing rule). Pure: it reads the
 * review and the recording, so every player on a co-op call sees the same card.
 */

export type Consequence = 'Promoted' | 'Commended' | 'Cleared' | 'Paid leave' | 'Demoted' | 'Fired';

export type IaCard = {
  /** Each policy broken: a made-up section number and what was done. */
  violations: { code: string; text: string }[];
  consequence: Consequence;
  /** One satirical line from the department about it. */
  memo: string;
  /** What happened to each person afterwards: the suspect, extra suspects, hurt bystanders. */
  fates: { who: string; fate: string }[];
};

/** A section number that is always the same for the same wording. */
function code(text: string): string {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `§${(h % 9) + 1}.${(h >>> 4) % 40}`;
}

/** A pick that is the same for the same call (seed) and topic, so co-op players agree. */
function pick<T>(seed: number, salt: string, list: readonly T[]): T {
  let h = seed >>> 0;
  for (const ch of salt) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return list[h % list.length]!;
}

const MEMOS: Record<Consequence, readonly string[]> = {
  Promoted: [
    'Textbook. The union is suspicious. Congratulations, Sergeant.',
    'Nobody got hurt and the paperwork is legible. Promoted on the spot.',
  ],
  Commended: [
    'A letter of commendation goes in your file. Nobody will read it.',
    'Solid work. You get a coffee mug that says "Not Indicted".',
  ],
  Cleared: [
    'No findings. Go back out there and try to keep it that way.',
    'Cleared. IA was at lunch anyway.',
  ],
  'Paid leave': [
    'Placed on paid administrative leave pending a review that will never end.',
    'Two weeks paid leave. Enjoy Cabo. The investigation will find you did nothing wrong.',
    'Paid leave, full benefits, and a GoFundMe someone started for you.',
  ],
  Demoted: [
    'Demoted to parking enforcement. The meters fear nothing.',
    'Back to the academy. Bring a pencil.',
  ],
  Fired: [
    'Terminated. Even the union hung up. Hired by the next county over by Friday.',
    'Fired. Your badge has been fed to a shredder. You get to keep the mustache.',
  ],
};

/** Co-op: one partner roughed up the other. The department calls it team building. */
const PARTNER_MEMOS = [
  'Ruled a "team-building exercise." Both officers placed on paid leave. Together. In Cabo.',
  'IA reviewed the bodycam, laughed for six minutes, and filed it under "morale".',
  'Your partner has filed a complaint. It was lost. Paid leave while we look for it.',
];
/** Co-op: one partner shot the other. Even here, that's too far. */
const PARTNER_SHOT_MEMOS = [
  'You shot your partner. The union said "we can\'t spin that" for the first time in its history. Fired.',
  'Fired. Your partner will be fine. Your partner is also the one writing your evaluation.',
];

export function iaCard(rec: Recording, r: Omit<Review, 'ia'>): IaCard {
  const ev = rec.events;
  const seed = rec.seed ?? 0;
  const violations = r.items.filter(([, pts]) => pts < 0).map(([text]) => ({ code: code(text), text }));
  const shotMedic = ev.some(
    (e) => e.type === 'civilianHit' && e.by === 'officer' && e.id.startsWith('medic:'),
  );
  // Friendly fire: a round in a partner is a firing offence; a taser or a fist is "a training exercise".
  const shotCop = ev.some((e) => e.type === 'officerHit' && e.ff !== undefined && (e.by ?? 'gun') === 'gun');
  const roughedCop = ev.find(
    (e) => e.type === 'officerHit' && e.ff !== undefined && (e.by === 'taser' || e.by === 'fist'),
  );
  const serious = r.unjustified > 0 || r.civiliansHitByOfficer > 0 || shotCop || !!roughedCop;
  const killedBystander = r.civilians.some((c) => c.outcome === 'killed');

  let consequence: Consequence;
  // "Shot a cop" and "shot a medic" are the two things even this department can't spin.
  if (shotCop || shotMedic || (killedBystander && r.unjustified > 0) || violations.length >= 6)
    consequence = 'Fired';
  else if (serious) consequence = 'Paid leave';
  else if (r.grade === 'F' || r.grade === 'D') consequence = 'Demoted';
  else if (r.grade === 'S' && !violations.length) consequence = 'Promoted';
  else if ((r.grade === 'A' || r.grade === 'S') && violations.length <= 1) consequence = 'Commended';
  else consequence = 'Cleared';

  const found = ev.flatMap((e) => (e.type === 'search' ? (e.finds ?? []) : []));
  const evidence =
    found.some((f) => f.kind !== 'junk') ||
    ev.some((e) => e.type === 'search' && e.found === 'gun') ||
    ev.some((e) => e.type === 'k9' && e.result === 'alert') ||
    /warrant|stolen|DUI|arrest/i.test(r.outcome);
  const tainted = r.unjustified > 0;
  const toHospital = ev.some((e) => e.type === 'emsTransport');

  const fates: IaCard['fates'] = [];
  const suspect = (rec.suspect ?? 'Driver').toLowerCase();
  let fate: string;
  if (r.dead)
    fate = pick(seed, 'dead', [
      'Pronounced dead at the scene.',
      'Deceased. The family has retained a lawyer with a billboard.',
    ]);
  else if (r.fled)
    fate = pick(seed, 'fled', [
      'Still at large. Posted your bodycam footage with a laughing emoji.',
      'Never found. Rumored to be running a food truck two towns over.',
    ]);
  else if ((r.injured || toHospital) && pick(seed, 'hosp', [true, false, false]))
    fate = 'Died later in hospital. The department called it "a medical event".';
  else if (r.cuffed && tainted)
    fate = pick(seed, 'taint', [
      "Case thrown out over the officer's conduct. Sued the city and won $2.1 million.",
      'Acquitted. The jury watched the bodycam twice and laughed once.',
    ]);
  else if (r.cuffed && evidence)
    fate = pick(seed, 'conv', [
      'Convicted. Took a plea deal before lunch.',
      'Convicted. Sentenced to 18 months and a court-ordered podcast hiatus.',
      'Convicted. Blamed the officer\'s "energy" at sentencing.',
    ]);
  else if (r.cuffed)
    fate = pick(seed, 'drop', [
      'Released without charges. Innocent, and now deeply online about it.',
      'Charges dropped. Wrote a one-star review of the department.',
    ]);
  else if (r.injured) fate = 'Recovered. Suing the city for an amount with a lot of zeros.';
  else
    fate = pick(seed, 'home', [
      'Went home. Told everyone at dinner.',
      'Free to go. Innocent, and late for work.',
    ]);
  fates.push({ who: `The ${suspect}`, fate });
  for (const x of r.extras ?? []) {
    const f =
      x.outcome === 'custody'
        ? evidence && !tainted
          ? 'Convicted as an accessory.'
          : 'Released. Charges dropped.'
        : x.outcome === 'dead'
          ? 'Deceased.'
          : x.outcome === 'fled'
            ? 'Got away.'
            : x.outcome === 'down'
              ? 'Recovered in hospital, then sued.'
              : 'Went home.';
    fates.push({ who: x.label, fate: f });
  }
  for (const c of r.civilians)
    if (c.outcome === 'hurt' || c.outcome === 'killed')
      fates.push({
        who: c.name,
        fate:
          c.outcome === 'killed'
            ? 'Killed in the crossfire. The city settled quietly.'
            : 'Recovered. Settled with the city out of court.',
      });
  if (shotMedic)
    fates.push({ who: 'Medic 7', fate: 'Survived. Now wears a vest that says "NOT A SUSPECT".' });

  if (shotCop) violations.push({ code: code('partner shot'), text: 'Shot your own partner' });
  else if (roughedCop?.type === 'officerHit')
    violations.push({
      code: code('partner roughed'),
      text: roughedCop.by === 'taser' ? 'Tased your own partner' : 'Punched your own partner',
    });
  const memo =
    consequence === 'Paid leave' && roughedCop?.type === 'officerHit'
      ? pick(seed, 'partner', PARTNER_MEMOS)
      : consequence === 'Fired' && shotCop
        ? pick(seed, 'partnerShot', PARTNER_SHOT_MEMOS)
        : pick(seed, consequence, MEMOS[consequence]);
  return { violations, consequence, memo, fates };
}
