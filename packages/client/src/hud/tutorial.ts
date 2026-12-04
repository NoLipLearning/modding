import type { World } from '@ci/sim';
import { W } from '../render/renderer';
import { DISPLAY, txt, wrapLines } from './draw';
import { fs } from './scale';
import { keyLabel, type KeyMap } from '../keys';

/** The Sergeant's name on captions. */
export const SERGEANT = 'SGT. DOZER';

/** Turns `{talk}`-style words in tutorial text into the player's own keys; `{move}` is the four walking keys. */
export function fillKeys(text: string, k: KeyMap): string {
  const L = (a: keyof KeyMap) => keyLabel(k[a]);
  const walk = [L('forward'), L('left'), L('back'), L('right')];
  const move = walk.every((s) => s.length === 1) ? walk.join('') : walk.join('/');
  return text.replace(/\{(\w+)\}/g, (m, name: string) => {
    if (name === 'move') return move;
    return name in k ? L(name as keyof KeyMap) : m;
  });
}

export type TutorialState = { n: number; total: number; id: string; caption: string };

/** The ride-along step that is up now, or null when this isn't a tutorial or it has finished. */
export function tutorialState(w: World, k: KeyMap): TutorialState | null {
  const steps = w.incident.tutorial;
  const tut = w.mission.tut;
  if (!steps || !tut) return null;
  const s = steps[tut.step];
  if (!s) return null;
  return { n: tut.step, total: steps.length, id: s.id, caption: fillKeys(s.caption, k) };
}

/** The step panel, upper middle: who is talking, what to do, and how far through you are. */
export function drawTutorial(ctx: CanvasRenderingContext2D, w: World, k: KeyMap): void {
  const s = tutorialState(w, k);
  if (!s) return;
  const maxW = Math.min(W - 80, fs(560));
  ctx.font = `700 ${fs(24)}px ${DISPLAY}`;
  const lines = wrapLines(ctx, s.caption, maxW - 40, fs(24));
  const h = fs(54) + lines.length * fs(28) + fs(26);
  const x = W / 2 - maxW / 2;
  const y = 150;
  ctx.fillStyle = 'rgba(0,0,0,.62)';
  ctx.beginPath();
  ctx.roundRect(x, y, maxW, h, 8);
  ctx.fill();
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(x, y + 6, 4, h - 12);
  txt(
    ctx,
    `${SERGEANT} · RIDE-ALONG ${s.n + 1}/${s.total}`,
    x + 20,
    y + fs(24),
    16,
    '#ffd34d',
    'left',
    DISPLAY,
    '700',
  );
  lines.forEach((l, i) =>
    txt(ctx, l, x + 20, y + fs(54) + i * fs(28), 24, '#ffffff', 'left', DISPLAY, '700'),
  );
  // The ride-along runs as a shift in town: holding Backspace does the step for you (plan W3).
  if (w.incident.id === 'ride-along')
    txt(
      ctx,
      'Hold Backspace to skip this step',
      x + 20,
      y + h - fs(14),
      16,
      '#c9d1d9',
      'left',
      DISPLAY,
      '600',
    );
}
