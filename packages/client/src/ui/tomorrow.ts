import { dailyMods, modNames, RANKS, rankIndex } from '@ci/sim';
import type { Incident } from '@ci/shared';
import { LIVERIES, UNIFORMS } from '../cosmetics';
import { todayUtc } from '../daily';
import { el } from './dom';

/**
 * The shift report's "Tomorrow" strip (plan W7): what the next rank opens and how far off it is,
 * and tomorrow's Daily modifiers by name. A reason to come back, in two lines.
 */
export function tomorrowLines(xp: number, cases: readonly Incident[], now = Date.now()): string[] {
  const out: string[] = [];
  const r = rankIndex(xp);
  const next = RANKS[r + 1];
  if (next) {
    const opens = [
      ...cases.filter((c) => c.case?.rank === r + 1).map((c) => `the case "${c.case!.title}"`),
      ...UNIFORMS.filter((u) => u.rank === r + 1).map((u) => u.name),
      ...LIVERIES.filter((l) => l.rank === r + 1).map((l) => l.name),
    ];
    const what = opens.length ? `, which opens ${opens.slice(0, 2).join(' and ')}` : '';
    out.push(`Next rank: ${next.title} in ${next.xp - xp} XP${what}.`);
  }
  const d = new Date(`${todayUtc(now)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  out.push(`Tomorrow's Daily: ${modNames(dailyMods(d.toISOString().slice(0, 10)))}.`);
  return out;
}

export function tomorrowBlock(lines: readonly string[]): HTMLElement {
  const b = el('div', 'tomorrow');
  b.id = 'tomorrow';
  b.append(el('h2', '', 'Tomorrow'));
  for (const l of lines) b.append(el('p', '', l));
  return b;
}
