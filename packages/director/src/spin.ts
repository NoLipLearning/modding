import type { Recording, Review } from '@ci/sim';
import type { Picker } from './plan';

/**
 * The department's closing press statement (plan V4). The worse the call went, the harder the
 * spin; a clean call is treated with suspicion. Any round fired by an officer puts them on paid
 * leave, because that is what the department is for.
 */
export type Severity = 'clean' | 'messy' | 'disaster';

export function severityOf(r: Review): Severity {
  if (r.officerDown || r.dead || r.unjustified > 0 || r.civiliansHitByOfficer > 0) return 'disaster';
  if (r.injured || r.fled || r.shots > 0) return 'messy';
  return 'clean';
}

const OPEN = [
  'Paid Leave PD officers responded to a call for service and acted in accordance with their training.',
  'Officers of the Paid Leave PD responded promptly, by department standards.',
  'Paid Leave PD units arrived on scene and assessed the situation, as they are paid to do.',
  'The Paid Leave PD responded to a report from a concerned member of the public.',
  'Officers arrived on scene and took control of the situation, broadly speaking.',
];
const SPIN: Record<Severity, readonly string[]> = {
  clean: [
    'No complaints have been filed at this time.',
    'Nothing happened, and the department is looking into why.',
    'The call was resolved without incident. Internal Affairs has asked to see the footage anyway.',
    'No force was required. Command staff have been notified, and are concerned.',
    'The officer followed procedure throughout. This is being treated as an isolated incident.',
  ],
  messy: [
    'The situation evolved rapidly, which is not the department’s fault.',
    'Mistakes may have been made, but not by anyone the department employs.',
    'The officer made split-second decisions, several of them, in a row.',
    'The department stands by its officer, at a respectful distance.',
    'Lessons will be learned. Which lessons has not been decided.',
  ],
  disaster: [
    'The department is confident that the officer’s actions were consistent with something.',
    'The footage does not show what it appears to show.',
    'The department urges the public not to watch the video it has just released.',
    'At no point was the officer not in control, according to the officer.',
    'This was a tragic, unavoidable incident that the department avoided preventing.',
  ],
};
const LEAVE = [
  'The officer has been placed on paid leave, per department policy.',
  'As is customary, the officer has been placed on paid leave.',
  'The officer has been placed on paid leave and is said to be relaxing.',
  'The officer has been placed on paid leave, pending a review of the paid leave.',
  'In keeping with tradition, the officer has been placed on paid leave.',
];
const CLOSE = [
  'The department will have no further comment.',
  'Questions may be submitted in writing, where they will be filed.',
  'The investigation is ongoing, in the sense that it exists.',
  'The department thanks the community for its patience, which it is not entitled to.',
  'An internal review will be conducted by the officer’s close personal friends.',
];

export function pressStatement(rec: Recording, r: Review, P: Picker): { lines: string[]; spoken: string } {
  const sev = severityOf(r);
  const fired = rec.events.some((e) => e.type === 'shot' && e.by === 'officer');
  const spin = P(`spin-${sev}`, SPIN[sev]);
  const leave = fired ? P('leave', LEAVE) : null;
  const lines = [P('press-open', OPEN), spin, ...(leave ? [leave] : []), P('press-close', CLOSE)];
  return { lines, spoken: [spin, ...(leave ? [leave] : [])].join(' ') };
}
