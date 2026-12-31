/** The buttons under the incident video: timelines, marks, cameras, and everything on them pressed, dragged and hovered. */
import { dice, old } from '../old.mjs';
import { play } from '../pressPlay.mjs';

const KINDS = ['command', 'reveal', 'shot', 'force', 'aid', 'camOff'];
const VIEWS = [[], [{ id: '0', label: 'Sam' }, { id: '1', label: 'Unit 2' }], [{ id: 'auto', label: 'Best view' }, { id: 'body', label: 'Bodycam' }, { id: 'dash', label: 'Dashcam' }], [{ id: 'body', label: 'Bodycam' }]]; // prettier-ignore

export async function ask() {
  const all = await old({ page: true, files: { video: 'client/src/ui/videoControls.ts' } });
  const d = dice(21);
  const yes = (p) => d.next() < p;
  const heard = {};
  for (const n of ['togglePlay', 'back', 'next', 'seekFraction', 'seekTo', 'toggleRecord', 'exit', 'again', 'camera', 'markIn', 'markOut', 'share']) heard[n] = (...a) => p.log.push([n, ...a.filter((x) => typeof x !== 'object')].join(' ')); // prettier-ignore
  const p = play(all, {
    watch: ['#videoUi'],
    own: { timeline: (...a) => ui.setTimeline(...a), marks: (...a) => ui.setMarks(...a), show: () => ui.show(), away: () => ui.hide(), update: (s) => ui.update(s) }, // prettier-ignore
  });
  const ui = all.video.createVideoControls(heard);
  let s = { phase: 'intro', t: 0, duration: 60, paused: false, recording: false, canRecord: true, views: VIEWS[2], view: 'auto' }; // prettier-ignore
  await p.act('update', s);
  for (let i = 0; i < 1500; i++) {
    const how = d.next();
    if (how < 0.05) {
      const total = d.pick([0, 61.25, 400 * d.next(), 3700]);
      const time = () => d.pick([0, d.next() * total * 1.1, d.next() * total]);
      await p.act('timeline', total,
        Array.from({ length: d.int(8) }, () => ({ t: time(), kind: d.pick(KINDS), label: d.pick(['Hands!', 'Gun', '“Sir?” <b>', '']) })),
        Array.from({ length: d.int(5) }, (_, k) => ({ name: d.pick(['Arrival', 'Contact', 'Shots', 'After']), t: k * total * 0.2 })),
      ); // prettier-ignore
      s = { ...s, duration: total };
    } else if (how < 0.1)
      await p.act('marks', yes(0.4) ? null : d.next() * 90, yes(0.4) ? null : d.next() * 90);
    else if (how < 0.13) await p.act(yes(0.6) ? 'show' : 'away');
    else if (how < 0.5) {
      s = { ...s, t: yes(0.1) ? 0 : d.next() * s.duration, paused: yes(0.3), recording: yes(0.3) };
      if (yes(0.2)) s = { ...s, phase: d.pick(['intro', 'dispatch', 'play', 'play', 'play', 'outro']), canRecord: yes(0.7), views: d.pick(VIEWS) }; // prettier-ignore
      s = { ...s, view: d.pick(s.views)?.id ?? 'auto' };
      await p.act('update', s);
    } else if (how < 0.7) await p.any(d, 'press', '#videoUi button');
    else if (how < 0.85) await p.any(d, 'tell', '#videoUi .tick', d.pick(['mouseenter', 'mouseleave']));
    else if (how < 0.88) await p.any(d, 'focus', '#videoUi button, #videoUi input, #videoUi select');
    else if (how < 0.9) await p.act('blur');
    else if (how < 0.94)
      await p.any(d, 'tell', '#videoScrub', d.pick(['pointerdown', 'pointerup', 'pointerup']));
    else if (how < 0.97) await p.any(d, 'set', '#videoScrub', String(d.int(1001)));
    else await p.any(d, 'set', '#bodycamSel', d.pick(['0', '1', 'auto', 'body', 'dash']));
  }
  return p.done();
}
