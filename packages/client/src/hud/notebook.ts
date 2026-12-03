import { EVIDENCE_LABEL } from '@ci/shared';
import { contradicted, notedFacts, seemsNote, vibeNote, type World } from '@ci/sim';
import { H } from '../render/renderer';
import { DISPLAY, txt, wrapLines } from './draw';

/** Wide enough for "Says: my cousin Marcus's" and a plate return on one line each. */
const PANEL_W = 340;
const ROW_PX = 17;
const LEFT = 24;

/**
 * The officer's notebook (docs/dialogue.md): every fact heard about, what the suspect said and what
 * the evidence says. A mismatch is marked so it can be called out; a lie already dealt with is
 * ticked off. Closed, it is a one-line hint that says when something doesn't add up.
 */
export function drawNotebook(ctx: CanvasRenderingContext2D, w: World, open: boolean, key: string): void {
  const facts = notedFacts(w.driver.story);
  const seems = seemsNote(w);
  if (!facts.length && !seems) return;
  const bad = facts.filter(contradicted).length;
  const y0 = Math.round(H * 0.36);
  if (!open) {
    const hint = bad ? `${key}  notebook  ·  ${bad} doesn't add up` : `${key}  notebook`;
    txt(ctx, hint, LEFT + 10, y0, 13, bad ? '#ff9a8a' : 'rgba(255,255,255,.55)', 'left', DISPLAY, '600');
    return;
  }
  const rows: { text: string; color: string; size: number }[] = [];
  if (seems) rows.push({ text: seems, color: '#ffd98a', size: 14 });
  // What the officer jotted down about the driver once they met.
  const vibe = vibeNote(w);
  if (vibe) for (const l of wrapLines(ctx, `Vibe: ${vibe}`, PANEL_W - 28, 13)) rows.push(row(l, '#ffd98a'));
  for (const f of facts) {
    const mark = f.caught ? '  ✓ caught' : contradicted(f) ? "  ✗ doesn't match" : '';
    rows.push({
      text: `${f.label.toUpperCase()}${mark}`,
      color: markColor(f.caught, contradicted(f)),
      size: 14,
    });
    const says = `Says: ${f.claim.charAt(0).toUpperCase()}${f.claim.slice(1)}`;
    if (f.said) for (const l of wrapLines(ctx, says, PANEL_W - 28, 13)) rows.push(row(l));
    for (const e of f.ev)
      for (const l of wrapLines(ctx, `${EVIDENCE_LABEL[e.src]}: ${e.text}`, PANEL_W - 28, 13))
        rows.push(row(l, '#9fd0ff'));
  }
  const h = rows.length * ROW_PX + 40;
  ctx.fillStyle = 'rgba(10,12,16,.72)';
  ctx.fillRect(LEFT, y0 - 22, PANEL_W, h);
  txt(
    ctx,
    `NOTEBOOK  ·  ${key} close`,
    LEFT + 12,
    y0 - 2,
    12,
    'rgba(255,255,255,.55)',
    'left',
    DISPLAY,
    '700',
  );
  rows.forEach((r, i) =>
    txt(ctx, r.text, LEFT + 12, y0 + 20 + i * ROW_PX, r.size, r.color, 'left', DISPLAY, '600'),
  );
}

const row = (text: string, color = '#e8e8e8') => ({ text: `   ${text}`, color, size: 13 });
const markColor = (caught: boolean, bad: boolean) => (caught ? '#9be29b' : bad ? '#ff8a7a' : '#ffffff');
