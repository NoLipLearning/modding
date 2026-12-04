import type { LagSummary } from '../net/lag';
import { el } from './dom';

/** Fills the co-op connection box on the pause screen. All text goes through textContent. */
export function renderLagPanel(root: HTMLElement, s: LagSummary): void {
  root.dataset.grade = s.grade;
  const row = (k: string, v: string) => {
    const d = el('div', 'lagRow');
    d.append(el('span', '', k), el('b', '', v));
    return d;
  };
  const server = s.server
    ? `${s.server.tickMs} ms a tick · ${Math.round(s.server.busy * 100)}% busy${s.server.skipped ? ` · ${s.server.skipped} skipped` : ''}`
    : 'no numbers yet';
  root.replaceChildren(
    el('div', 'eyebrow', 'Co-op connection'),
    el('p', 'lagVerdict', s.verdict),
    row(
      'Ping',
      s.ping.samples
        ? `${s.ping.avg} ms (${s.ping.min}–${s.ping.max}), jitter ${s.ping.jitter} ms`
        : 'measuring…',
    ),
    row('Server', server),
    row('Resyncs', String(s.resyncs)),
  );
}
