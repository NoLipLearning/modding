// The cards of a clip and of the shift's best moments, and the tall version for phones: old drawing orders beside the C# ones.
import { pinned, put, tape, CALLS, SEEDS, CATALOG } from '../kit.mjs';
import { sheet, orders, wide } from '../filmPen.mjs';
import { headlineFor } from '@ci/sim';
import {
  drawAwardsCard,
  drawClipEnd,
  drawClipTitle,
  drawReelCard,
  END_S,
  TITLE_S,
} from '../../../../packages/client/src/video/clipCards.ts';
import {
  drawVertical,
  frameRect,
  verticalSize,
  wrapLines,
} from '../../../../packages/client/src/video/vertical.ts';
import { setTextScale } from '../../../../packages/client/src/hud/scale.ts';

pinned(
  'client/src/video/clipCards.ts',
  'client/src/video/vertical.ts',
  'client/src/video/overlay.ts',
  'client/src/hud/draw.ts',
  'sim/src/headline.ts',
);
const { canvas, ctx } = sheet(1280, 720);
/** One card at several moments of it. */
function card(name, kind, info, total, draw, size = 1) {
  const ps = [0, 0.1, 0.24, 0.5, total / 2, total - 0.2, total - 0.02, total, total + 0.1];
  setTextScale(size);
  put(name, { kind, info, ps, total, size }, ps.map((p) => (draw(ctx, info, p, total), orders(canvas)))); // prettier-ignore
}
const odd = ['', 'One', 'Straße  with   two  spaces', 'Señor Muñoz: noise', 'A title so long that it never fits on two lines of the card, however small the letters are, because it goes on and on about nothing at all']; // prettier-ignore

const ends = [];
for (const call of [...CALLS, 'cartel-shootout', 'bar-fight'])
  for (const n of SEEDS) {
    const { review } = tape(call, n);
    ends.push({
      headline: headlineFor(review),
      grade: review.grade,
      score: review.score,
      outcome: review.outcome,
      faceBlur: n === 7,
    });
  }
for (const [i, grade] of ['S', 'A', 'B', 'C', 'D', 'F'].entries()) ends.push({ ...ends[i], grade, score: 100 - i * 17.5, headline: { ...ends[i].headline, sub: odd[i % 5] } }); // prettier-ignore
ends.forEach((c, i) => card(`end ${i}`, 'end', c, END_S, drawClipEnd, [1, 1.25, 1.5][i % 3]));

const calls = CATALOG.incidents.map((x) => ({ title: x.title, caption: x.briefing.caption }));
[...calls, ...odd.map((title) => ({ title, caption: title }))].forEach(({ title, caption }, i) => {
  const at = [0, 12.4, 7300.9][i % 3];
  card(`title ${i}`, 'title', { title, caption, at, faceBlur: i % 2 === 0, ...(i % 4 ? { clock: ['16:47:20', '23:59', 'nonsense'][i % 3] } : {}) }, TITLE_S, drawClipTitle, [1, 1.5][i % 2]); // prettier-ignore
  const of = (i % 3) + 1;
  card(`reel ${i}`, 'reel', { n: 1, of, title, grade: 'ABCDFS'[i % 6], label: ['Biggest fall', 'Loudest line', 'Straße'][i % 3], ...(i % 2 ? { skip: true } : {}) }, 1.2, drawReelCard); // prettier-ignore
});
for (let n = 0; n < 7; n++) {
  const awards = Array.from({ length: n < 6 ? n : 0 }, (_, i) => ({ name: `Officer ${i}`, award: ['Paperwork hero', 'Most tased', 'Door kicker'][i % 3], why: `${i + 2} of them` })); // prettier-ignore
  const lines = Array.from({ length: n === 6 ? 7 : n % 3 }, (_, i) => `Calls answered: ${i}`);
  card(
    `awards ${n}`,
    'awards',
    { title: `Night shift: ${n} calls`, awards, lines, faceBlur: n % 2 === 1 },
    4,
    drawAwardsCard,
  );
}
setTextScale(1);

// The tall version, with every call's title over its own headline, from screens of several sizes.
const sizes = [[1280, 720], [1920, 1080], [2560, 1440], [1000, 1079], [640, 360]]; // prettier-ignore
[
  ...calls.map((c, i) => [c.title, ends[i % ends.length].headline.headline]),
  ...odd.map((t, i) => [t, odd[4 - i]]),
  ["Don't... stop - the ((cat))", 'a bb ccc'],
  [
    'WWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW it is long, i.e. too long for a phone; yes!?',
    '\tx\u00a0y\ufeffz \u0085q ',
  ],
].forEach(([title, footer], i) => {
  // prettier-ignore
  const [w, h] = sizes[i % sizes.length];
  const from = sheet(w, h);
  const size = verticalSize(h);
  const tall = sheet(size.w, size.h);
  drawVertical(tall.ctx, from.canvas, { title, footer });
  put(`tall ${i}`, { kind: 'tall', w, h, title, footer }, { size, rect: frameRect(size.w, size.h, w, h), page: orders(tall.canvas, new Map([[from.canvas.id, 'screen']])) }); // prettier-ignore
});
// Every way a text can be cut.
const texts = [
  ...odd,
  'a',
  'aaa bbb',
  'abc ab, cd',
  'one two three four five six seven',
  'x… y… z…',
  "it's «quoted» text, éé üü",
  'no-break\u00a0space here',
];
ctx.font = '20px x';
const cuts = [];
for (const text of texts) for (const width of [0, 40, 90, 200, 1000]) for (const max of [1, 2, 3]) cuts.push({ text, width, max, lines: wrapLines(ctx, text, width, max) }); // prettier-ignore
put(
  'cuts',
  { kind: 'cuts', cuts: cuts.map(({ lines, ...c }) => (void lines, c)) },
  cuts.map((c) => c.lines),
);
if (!cuts.some((c) => c.lines.at(-1)?.endsWith('…')) || wide('20px x', 'a') === wide('20px x', 'b'))
  throw Error('nothing was cut');
