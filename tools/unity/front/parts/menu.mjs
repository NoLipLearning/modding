/* global document, localStorage */
/** The menu, the pause screen and the notes on the title screen: ui/menu, pause, keysUi, uiScale, micUi and welcome, in one page. */
import { play } from '../ui.mjs';

export async function ask() {
  const p = await play({
    seed: 11,
    files: {
      menu: 'client/src/ui/menu.ts', pause: 'client/src/ui/pause.ts', scale: 'client/src/ui/uiScale.ts', welcome: 'client/src/ui/welcome.ts',
      settings: 'client/src/settings.ts', quality: 'client/src/quality.ts', content: 'client/src/content.ts', sfx: 'client/src/audio/sfx.ts',
      store: 'client/src/mic/store.ts',
    }, // prettier-ignore
    swap: {
      'client/src/mic/capture.ts': [['export function createCapture() {', 'export function createCapture() {\n  if ((globalThis as any).mic) return (globalThis as any).mic;']], // prettier-ignore
      'client/src/mic/store.ts': [
        ['export const deleteAll = newCall;', 'export const deleteAll = () => (globalThis as any).forgot();'],
      ],
    },
  });
  const { d, hear, own, act } = p;
  const { QUALITY } = p.quality;
  const { PLAY_INCIDENTS, CASE_INCIDENTS, REAL_CALLS } = p.content;
  Object.assign(p.sfx.sfx, { hoverTick: () => hear('tick'), click: () => hear('click') });
  globalThis.forgot = () => hear('forget');

  // A microphone that says what it is told to, when it is told to.
  let asked = [];
  const mic = {
    state: 'idle',
    level: 0,
    open: () => (hear('open'), new Promise((yes) => asked.push(yes))),
    begin: () => hear('begin'),
    decay: (dt) => void (mic.level *= 1 - dt),
    close: () => hear('close'),
  };
  globalThis.mic = mic;
  const others = [
    { label: 'Real Calls', calls: REAL_CALLS.map((c) => ({ id: c.id, title: c.title.split(':')[0] })) },
    { label: 'Nothing', calls: [] },
    { label: 'Chase', calls: [{ id: 'spike-strip', title: 'Spike Strip' }] },
  ];

  let menu, pause, s, rescale, reports;
  let [auto, picked, open] = [QUALITY.medium, null, 0];
  const bind = (set, build, returning, caps, coop) => {
    localStorage.setItem('ci-settings-v1', set);
    if (returning === 2) localStorage.setItem('ci-whats-new', '2026-12-05');
    [asked, reports, auto, picked, open] = [[], [], QUALITY.medium, null, 0];
    Object.assign(mic, { state: 'idle', level: 0 });
    p.store.setReplayVoice('real');
    s = p.settings.loadSettings();
    const change = (who) => () => {
      hear('change', who);
      p.settings.saveSettings(s);
      rescale();
    };
    rescale = p.scale.bindUiScale(s);
    menu = p.menu.bindMenu(
      s, PLAY_INCIDENTS, change('menu'), () => hear('start'), (id) => hear('quick', id), () => hear('ride'), () => hear('shift'),
      { current: () => (s.quality === 'custom' ? s.custom : s.quality === 'auto' ? auto : QUALITY[s.quality]) },
      coop ? { cases: CASE_INCIDENTS, others, get: () => picked, set: (id) => (hear('case', id), (picked = id)), open: (id) => CASE_INCIDENTS.findIndex((c) => c.id === id) < open } : undefined,
    ); // prettier-ignore
    pause = p.pause.bindPause(s, change('pause'), {
      resume: () => hear('resume'), restart: (same) => hear('restart', same), quit: () => hear('quit'), skip: () => hear('skip'),
      report: (text) => (hear('report', text), new Promise((yes, no) => reports.push([yes, no]))), openBug: () => hear('clip'),
    }); // prettier-ignore
    p.welcome.bindWelcome({
      build,
      returning: !!returning,
      caps: caps && { webgl2: caps[0], recorder: caps[1], mic: caps[2] },
    });
  };
  p.state = () => [menu.screen, menu.visible, pause.visible, pause.alone, p.scale.uiScale()];
  Object.assign(own, {
    show: (to) => menu.show(to ?? undefined),
    hide: () => menu.hide(),
    go: (to) => menu.go(to),
    rode: (done) => menu.setRideAlongDone(done),
    first: (is) => menu.setFirstShift(is),
    auto: (name) => void (auto = name === 'mix' ? { ...QUALITY.low, bloom: true } : QUALITY[name]),
    open: (n) => void (open = n),
    pause: (k) => pause.show(k),
    unpause: () => pause.hide(),
    bug: (now) => pause.openBug(now ?? undefined),
    bugAlone: (now) => pause.openBugAlone(now ?? undefined),
    sent: (how) => {
      const r = reports.shift();
      if (!r) return;
      if (how === 'no') r[1](new Error('off'));
      else r[0]({ ok: how === 'ok', message: how === 'ok' ? 'Sent. Thank you!' : 'Too big.' });
    },
    mic: (state, level) => {
      Object.assign(mic, { state, level });
      for (const yes of asked.splice(0)) yes(state === 'ready');
    },
    scale: (textAuto, textScale, w, h) => p.scale.menuScale({ textAuto, textScale }, w, h),
    stamp: (b) => p.welcome.stampText(b),
  });

  const D = p.settings.DEFAULT_SETTINGS;
  const worlds = [
    ['', JSON.stringify(D), '1a2b3c4 2026-12-31', 0, null, true],
    ['?dev&x=1', JSON.stringify({ ...D, quality: 'custom', custom: { ...QUALITY.low, shadows: false }, driver: 'flee', mission: 'gone', textAuto: false, textScale: 1.5, longShift: true, keys: { talk: 'KeyP' }, fov: 90 }), 'dev', 1, [true, false, false], true],
    ['?room=AB%20C&test=1', JSON.stringify({ ...D, quality: 'ultra', devButton: true, mission: PLAY_INCIDENTS[4].id, captionSize: 'large', invertY: true, micMode: true, micListener: 'browser' }), 'local', 2, [false, false, true], false],
    ['?room=', '{', '', 1, [true, true, true], true],
  ]; // prettier-ignore
  const screens = p.menu.SCREENS;
  for (const [n, [search, ...how]] of worlds.entries()) {
    await p.fresh(search, bind, ...how);
    if (!n) {
      for (const to of screens) await act('go', to);
      for (const a of [true, false]) for (const t of [1, 1.25, 1.5]) for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440], [3840, 2160], [800, 600], [1100, 1800]]) await act('scale', a, t, w, h); // prettier-ignore
      for (const b of ['abc 1', 'dev', 'local x', '', ' ']) await act('stamp', b);
    }
    for (let i = 0; i < 30; i++) {
      // What takes more than one thing in a row.
      const kind = d.pick(['mic', 'keys', 'report', 'settings', 'settings', 'pause']);
      if (kind === 'mic') {
        await p.touch('#micTestSet');
        if (d.next() < 0.3) await p.touch('#micTestSet');
        await act('mic', d.pick(['ready', 'ready', 'none', 'denied']), d.next() * d.pick([1, 0.04]));
        for (let k = 0; k < 4; k++) await act('ring', d.pick([16, 1000, 1500]));
      }
      if (kind === 'keys') {
        if (d.next() < 0.8) await act('go', 'controls');
        await p.touch('.rebindRow');
        await p.key(
          ['p', 'KeyP'],
          ['a', 'KeyA'],
          ['F6', 'F6'],
          ['w', 'KeyW'],
          ['e', 'KeyE'],
          ['r', 'KeyR'],
          ['Shift', 'ShiftLeft'],
        );
        if (d.next() < 0.1) await p.touch('#keysReset');
      }
      if (kind === 'report') {
        await act(d.pick(['bug', 'bugAlone']), d.pick([null, 'The call ended.']));
        await p.touch('#bugText');
        await p.touch('#bugSend');
        await act('sent', d.pick(['ok', 'big', 'no']));
      }
      if (kind === 'settings') {
        await act('go', 'settings');
        for (let k = 0; k < 4; k++)
          await p.touch('[data-screen=settings] input, [data-screen=settings] select');
      }
      if (kind === 'pause') {
        await act('pause', { coop: d.next() < 0.4, host: d.next() < 0.5, shift: d.next() < 0.5, tutorial: d.next() < 0.3, daily: d.pick([undefined, undefined, 'official', 'practice']) }); // prettier-ignore
        await p.touch('#pauseRestart, #pauseSame, #pauseQuit, #pauseSkip');
        await p.touch('#pauseYes, #pause .back');
      }
    }
    for (let i = 0; i < 110; i++) {
      const r = d.next();
      if (r < 0.5) await p.touch();
      else if (r < 0.62) await p.key(['a', 'KeyA'], ['F6', 'F6'], ['Enter', 'Enter']);
      else if (r < 0.65) await p.hover();
      else if (r < 0.7) await act('go', d.pick(screens));
      else if (r < 0.72) await act('show', d.pick([null, 'home', ...screens]));
      else if (r < 0.73) await act('hide');
      else if (r < 0.77)
        await act('pause', { coop: d.next() < 0.4, host: d.next() < 0.5, shift: d.next() < 0.5, tutorial: d.next() < 0.3, daily: d.pick([undefined, undefined, 'official', 'practice']) }); // prettier-ignore
      else if (r < 0.79) await act('unpause');
      else if (r < 0.81) await act(d.pick(['bug', 'bugAlone']), d.pick([null, 'The call ended.']));
      else if (r < 0.84) await act('sent', d.pick(['ok', 'big', 'no']));
      else if (r < 0.87) await act('mic', d.pick(['ready', 'ready', 'none', 'denied']), d.next());
      else if (r < 0.92) for (let k = d.int(4); k >= 0; k--) await act('ring', d.pick([16, 33, 500, 1500]));
      else if (r < 0.94)
        await act('size', ...d.pick([[1280, 720], [2560, 1440], [3840, 2160], [900, 500]])); // prettier-ignore
      else if (r < 0.95) await act('open', d.int(CASE_INCIDENTS.length + 1));
      else if (r < 0.96) await act('auto', d.pick(['low', 'high', 'mix']));
      else if (r < 0.97) await act('rode', d.next() < 0.5);
      else if (r < 0.98) await act('first', d.next() < 0.5);
      else if (r < 0.99)
        await act('scroll', p.all().indexOf(document.getElementById(d.pick(['menu', 'pause']))), d.int(300));
      else await act('blur');
    }
  }
  const few = (c) => ({
    id: c.id,
    mission: c.mission,
    title: c.title,
    briefing: c.briefing,
    ...(c.case && { case: c.case }),
  });
  return p.answer({ calls: PLAY_INCIDENTS.map(few), cases: CASE_INCIDENTS.map(few), others });
}
