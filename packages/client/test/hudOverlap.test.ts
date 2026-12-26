import { createShift, createWorld, step, rookieBot, shiftWorld, type Shift, type World } from '@ci/sim';
import { afterEach, describe, expect, test } from 'vitest';
import { incidentById, levelById, EQUIPMENT } from '../src/content';
import { drawPlayHud, type HudState } from '../src/hud/hud';
import { setTextScale } from '../src/hud/scale';
import { mdtLines } from '../src/hud/shift';
import { shortPlace } from '../src/hud/waypoint';
import { createWheel } from '../src/hud/wheel';
import { DEFAULT_KEYS } from '../src/keys';

/** The HUD drawn on a pretend canvas that only remembers where each word went. */
type Word = { s: string; x0: number; x1: number; y0: number; y1: number };
function words(w: World, s: Partial<HudState>): Word[] {
  const out: Word[] = [];
  // Barlow Condensed averages under half its height per letter.
  const px = (font: string) => Number(/(\d+(?:\.\d+)?)px/.exec(font)?.[1] ?? 16);
  let k = 1;
  let ox = 0;
  let oy = 0;
  const stack: [number, number, number][] = [];
  const own: Record<string, unknown> = {
    font: '16px x',
    textAlign: 'left',
    measureText: (t: string) => ({ width: t.length * px(String(own.font)) * 0.4 }),
    save: () => stack.push([k, ox, oy]),
    restore: () => ([k, ox, oy] = stack.pop() ?? [1, 0, 0]),
    translate: (x: number, y: number) => {
      ox += x * k;
      oy += y * k;
    },
    scale: (x: number) => (k *= x),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    fillText: (t: string, x: number, y: number) => {
      const size = px(String(own.font));
      const width = t.length * size * 0.4;
      const left = own.textAlign === 'center' ? x - width / 2 : own.textAlign === 'right' ? x - width : x;
      if (t.trim())
        out.push({
          s: t,
          x0: ox + left * k,
          x1: ox + (left + width) * k,
          y0: oy + (y - size * 0.7) * k,
          y1: oy + y * k,
        });
    },
  };
  const ctx = new Proxy(own, {
    get: (o, p: string) => (p in o ? o[p] : () => {}),
  }) as unknown as CanvasRenderingContext2D;
  drawPlayHud(ctx, w, { captions: [], showHelp: false, paused: false, keys: DEFAULT_KEYS, ...s } as HudState);
  return out;
}
const hits = (a: Word[], b: Word[]) =>
  a.flatMap((p) =>
    b
      .filter((q) => p.x0 + 2 < q.x1 && q.x0 + 2 < p.x1 && p.y0 + 2 < q.y1 && q.y0 + 2 < p.y1)
      .map((q) => `${p.s} / ${q.s}`),
  );
const pick = (all: Word[], re: RegExp) => {
  const found = all.filter((x) => re.test(x.s));
  expect(found.length, `nothing drawn for ${re}`).toBeGreaterThan(0);
  return found;
};
function world(id: string, seconds: number): World {
  const inc = incidentById(id)!;
  const w = createWorld(levelById(inc.level)!, inc, {
    seed: 1,
    driverMode: 'random',
    twists: 'random',
    equipment: EQUIPMENT,
  });
  const bot = rookieBot(1);
  while (w.t < seconds) step(w, bot.input(null, w));
  return w;
}
const RADIO =
  'Unit twelve, forty-one Orchard Lane, the caller says he has locked himself in the house. Threatened his sister. He owns a handgun. She is out front and she is waiting for you by the road.';

afterEach(() => setTextScale(1));

describe('HUD words never print over each other', () => {
  test.each([1, 1.5])('a long radio line and the objective list (text x%s)', (k) => {
    setTextScale(k);
    const w = world('barricaded-man', 1);
    const all = words(w, { captionPx: 30, captions: [{ who: 'DISPATCH', text: RADIO, until: 99 }] });
    const radio = pick(all, /DISPATCH|Orchard|handgun|sister\. He|waiting/);
    expect(hits(radio, pick(all, /sister, then send/))).toEqual([]);
  });

  test('a refused Code 4 waits until the order wheel is put away', () => {
    const w = world('traffic-stop', 1);
    w.mission.refused = { t: w.t, why: 'Not yet: the driver' } as never;
    expect(words(w, {}).some((x) => x.s.startsWith('Not yet'))).toBe(true);
    const wheel = createWheel();
    wheel.show();
    expect(words(w, { wheel }).some((x) => x.s.startsWith('Not yet'))).toBe(false);
  });

  test('the wheel help line keeps off three rows of captions', () => {
    const w = world('traffic-stop', 1);
    const wheel = createWheel();
    wheel.show();
    const all = words(w, {
      wheel,
      captions: [
        "Okay, I'm on my knees!",
        'Put your hands behind your back!',
        "Oh, no. That wasn't the rub.",
      ].map((text) => ({ who: 'MAN AT THE GRILL', text, until: 99 })),
    });
    const tip = all.filter((x) => /let go of|move to pick/i.test(x.s));
    pick(all, /knees|rub/);
    expect(
      hits(
        tip,
        all.filter((x) => !tip.includes(x)),
      ),
    ).toEqual([]);
  });

  test.each(['wheel', 'help'])('the ride-along step and the %s', (what) => {
    const w = world('ride-along', 1);
    const wheel = createWheel();
    if (what === 'wheel') wheel.show();
    const all = words(w, { wheel, showHelp: what === 'help' });
    const panel = pick(all, /RIDE-ALONG|Hold Backspace/);
    const rest = all.filter((x) => (what === 'help' ? x.x0 < 480 : x.x0 > 430) && !panel.includes(x));
    expect(hits(panel, rest)).toEqual([]);
  });

  // Real moments of real calls, in every state of the HUD, with a long radio line on top and people talking below.
  test.each([1.25, 1.5])('big text (x%s): nothing prints over anything, whatever is up', (k) => {
    setTextScale(k);
    const bad = new Set<string>();
    for (const id of ['traffic-stop', 'barricaded-man', 'bar-fight', 'grill-incident', 'ride-along'])
      for (const t of [2.8, 12.4, 17.2]) {
        const w = world(id, t);
        for (const mode of ['plain', 'help', 'notes', 'wheel', 'gear']) {
          const wheel = createWheel();
          wheel.quick.update(w, 0.4);
          if (mode === 'wheel') wheel.show();
          if (mode === 'gear') wheel.gear.show();
          for (const talk of [
            [],
            [{ who: 'DISPATCH', text: RADIO.slice(0, 110), until: 99 }],
            [
              { who: 'DISPATCH', text: RADIO.slice(0, 60), until: 99 },
              { who: 'YOU', text: 'Put your hands behind your back!', until: 99 },
              { who: 'MAN AT THE GRILL', text: "Oh, no. That wasn't the rub.", until: 99 },
            ],
          ]) {
            const all = words(w, {
              wheel,
              captions: talk,
              captionPx: Math.round(22 * k),
              cueHints: true,
              showHelp: mode === 'help',
              showNotes: mode === 'notes',
            });
            all.forEach((a, i) => {
              for (const h of hits([a], all.slice(i + 1))) bad.add(`${id} ${t} ${mode}: ${h}`);
            });
          }
        }
      }
    expect([...bad]).toEqual([]);
  });

  // Seen in the call photos (Dec 24): "Not yet: the suspect isn't cuffed" printed over the list of things to say.
  test.each(['code four', 'two hands'])('a refusal (%s) keeps off the talk list', (what) => {
    let lists = 0;
    for (const id of ['traffic-stop', 'slumped-driver', 'test-drive', 'stuck-at-crossing', 'noise-complaint'])
      for (const t of [2.8, 12.4, 17.2]) {
        const w = world(id, t);
        // Over already: nothing is refused any more.
        if (w.mission.ended) continue;
        const why = "Not yet: the suspect isn't cuffed, helped or gone";
        if (what === 'code four') w.mission.refused = { t: w.t, why };
        else w.officer.refused = { t: w.t, why };
        const wheel = createWheel();
        wheel.quick.update(w, 0.4);
        const all = words(w, { wheel });
        const no = pick(all, /Not yet/);
        if (all.some((x) => x.s === 'Scroll to pick')) lists++;
        expect(
          hits(
            no,
            all.filter((x) => !no.includes(x)),
          ),
          `${id} ${t}`,
        ).toEqual([]);
      }
    expect(lists).toBeGreaterThan(2);
  });

  // The browser test for the text size found it (Dec 24): the prompt sat on dispatch's words and shrank to fit.
  test.each([1, 1.25, 1.5])('the answer prompt is full size under the offer (text x%s)', (k) => {
    setTextScale(k);
    const inc = incidentById('traffic-stop')!;
    const shift: Shift = createShift(levelById('neighborhood')!, { seed: 3, incidents: [inc] });
    shift.calls.push({ state: 'offered', offeredAt: shift.t } as never);
    for (const chars of [60, 110]) {
      const all = words(shiftWorld(shift), {
        shift,
        captionPx: Math.round(22 * k),
        captions: [{ who: 'DISPATCH', text: RADIO.slice(0, chars), until: 99 }],
      });
      const [answer] = pick(all, /Answer the call/);
      // The words are measured from their baseline up: 0.7 of the letter size.
      expect(Math.round((answer!.y1 - answer!.y0) / 0.7)).toBe(24 * k);
      expect(
        hits(
          [answer!],
          all.filter((x) => x !== answer),
        ),
      ).toEqual([]);
    }
  });

  test('big text: what has room keeps its size', () => {
    setTextScale(1.5);
    const all = words(world('traffic-stop', 1), {});
    const [tool] = pick(all, /HOLSTERED/);
    expect(tool!.y1 - tool!.y0).toBeGreaterThan(16);
  });

  // Found in review (Dec 24): the growing tick ran into the next row, and every part shrank with it.
  test.each([1.25, 1.5])('big text (x%s): ticking off an objective does not shrink the rest', (k) => {
    setTextScale(k);
    const w = world('bar-fight', 14);
    const stamp = () => {
      const [x] = pick(words(w, {}), /UNIT 12/);
      return x!.y1 - x!.y0;
    };
    const before = stamp();
    const sizes = new Set<number>();
    for (const i of (w.incident.objectives ?? []).keys()) {
      if (w.mission.objectives[i] === 'done') continue;
      w.mission.objectives[i] = 'done';
      for (let n = 0; n < 90; n++) {
        w.t += 1 / 30;
        sizes.add(stamp());
      }
    }
    expect([...sizes]).toEqual([before]);
  });

  test("the gear wheel's small print fits its slice", () => {
    const wheel = createWheel();
    wheel.gear.show();
    const all = words(world('traffic-stop', 1), { wheel });
    for (const x of pick(all, /locked|trunk|spare|mags/)) {
      expect(x.x1 - x.x0, x.s).toBeLessThan(118);
      expect(x.y1 - x.y0, x.s).toBeGreaterThan(8);
    }
  });

  test('out for the call: the partner line stays under a radio line', () => {
    const w = world('traffic-stop', 1);
    const all = words(w, {
      watching: 'Sam',
      captionPx: 22,
      captions: [{ who: 'DISPATCH', text: RADIO, until: 99 }],
    });
    const mine = pick(all, /WATCHING|next partner/);
    expect(
      hits(
        mine,
        all.filter((x) => !mine.includes(x)),
      ),
    ).toEqual([]);
  });

  test('big text: the controls list stays out of the middle', () => {
    setTextScale(1.5);
    const all = words(world('traffic-stop', 1), { showHelp: true });
    expect(Math.max(...pick(all, /flashlight|draw and raise|show or hide/).map((x) => x.x1))).toBeLessThan(
      640,
    );
  });
});

describe('long place names are not cut in half', () => {
  test('on the car terminal', () => {
    const lines = mdtLines('First Church of the Deductible, Church St');
    expect(lines.join(' ')).toBe('First Church of the Deductible, Church St');
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(28);
  });
  test('on the marker', () => {
    expect(shortPlace('First Church of the Deductible, Church St')).toBe('First Church of the Deductible');
    expect(shortPlace('22 Mill Ln')).toBe('22 Mill Ln');
  });
});
