/* global URL, document, localStorage */
/** What hangs on the career: ui/career, daily, secrets, saveTools, credits, devTools and community, in one page. */
import { readFileSync } from 'node:fs';
import { play, someSave } from '../ui.mjs';

const mine = JSON.parse(
  readFileSync(new URL('../../../../content/incidents/shoplifter.json', import.meta.url), 'utf8'),
);
export async function ask() {
  let voice = false;
  globalThis.tts = {
    browserVoiceOn: () => voice,
    setBrowserVoice: (on) => (hear('voice', on), (voice = on)),
  };
  const p = await play({
    seed: 23,
    files: {
      career: 'client/src/ui/career.ts', daily: 'client/src/ui/daily.ts', secrets: 'client/src/ui/secrets.ts', tools: 'client/src/ui/saveTools.ts',
      credits: 'client/src/ui/credits.ts', dev: 'client/src/ui/devTools.ts', community: 'client/src/ui/community.ts', saves: 'client/src/saves.ts',
      content: 'client/src/content.ts', shared: 'shared/src/index.ts', town: 'shared/src/secrets.ts', who: 'sim/src/driver/personality.ts', mods: 'sim/src/modifiers.ts',
    }, // prettier-ignore
    swap: {
      // The painter of the cars belongs to the picture, not to the menus; and the computer's voice to the sound.
      'client/src/ui/career.ts': [["import { drawLiveryPreview } from '../render/carLivery';", "const drawLiveryPreview = (c: HTMLCanvasElement, l: { id: string; ground: string }) => {\n  const x = c.getContext('2d')!;\n  x.fillStyle = l.ground;\n  x.fillText(l.id, c.width, c.height);\n};"]],
      'client/src/ui/devTools.ts': [["import { browserVoiceOn, setBrowserVoice } from '../audio/speech';", 'const { browserVoiceOn, setBrowserVoice } = (globalThis as any).tts;']],
    }, // prettier-ignore
  });
  const { d, hear, own, act, saves } = p;
  const { TOWN_SECRETS } = p.town;
  const { MODIFIERS } = p.mods;
  const { CATALOG, PLAY_INCIDENTS } = p.content;
  const stop = PLAY_INCIDENTS.find((i) => i.id === 'traffic-stop');

  let save, mutators, before, memory, showAll, dev, watch, sync;
  const wrote = (s) => {
    save = s;
    saves.writeSave(s);
    showAll();
  };
  /** The old game loses what an import or a reset replaces; the new one puts it aside, and that is all that differs. */
  const aside = () => {
    const had = p.had();
    before = had['ci-save-v3'] ?? had['ci-save-v2'] ?? had['ci-save-v1'] ?? before;
  };
  const bind = (text, more, files) => {
    [save, mutators, before, memory, voice] = [
      saves.parseSave(JSON.parse(text)),
      more.mods,
      null,
      [120, 40, 9],
      more.voice,
    ];
    for (const [k, v] of Object.entries(more.disk)) localStorage.setItem(k, v);
    const $ = (id) => document.getElementById(id);
    const daily = { start: () => hear('daily') };
    const [panel, strip] = [
      p.daily.bindDailyPanel($('dailyPanel'), daily),
      p.daily.bindDailyStrip($('dailyStrip'), daily),
    ];
    sync = p.daily.bindMutators(
      $('mutatorList'),
      () => mutators,
      (m) => (hear('mods', m), (mutators = m)),
      MODIFIERS,
    );
    let career;
    showAll = () => {
      career?.refresh();
      panel(save);
      strip(save);
    };
    career = p.career.bindCareer(() => save, (kind, id) => (hear('wear', kind, id), wrote({ ...save, cosmetics: { ...save.cosmetics, [kind]: id } }))); // prettier-ignore
    showAll();
    sync();
    p.tools.bindSaveTools(() => save, (s) => (aside(), hear('set'), (save = s), showAll())); // prettier-ignore
    p.credits.fillCredits($('creditsBody'));
    dev = p.dev.bindDevTools({
      trafficStop: more.stop ? stop : undefined, startShift: (o) => hear('begin', o.mods, o.firstShift, o.time),
      xp: () => save.career.xp + more.part, setXp: (xp) => (hear('xp', xp), wrote({ ...save, career: { ...save.career, xp } })),
      resetRideAlong: () => (hear('rode'), wrote(saves.withTutorial(save, 'rideAlong', false))),
      allCases: () => saves.casesUnlockedByDev(save), setAllCases: (on) => (hear('all', on), wrote(saves.withDevCases(save, on))),
      memory: () => ({ geometries: memory[0], textures: memory[1], programs: memory[2] }), voices: () => `Voices this call: ${memory[1]} real`,
      modifiers: MODIFIERS, bindModList: (root, get, set) => p.daily.bindMutators(root, get, set, MODIFIERS),
    }); // prettier-ignore
    watch = p.secrets.createSecretWatch(() => saves.foundSecrets(save), (s) => (hear('found', s.id), wrote(saves.withSecret(save, s.id)))); // prettier-ignore
    globalThis.ciDesktop = files && { listCalls: async () => files, openCallsFolder: () => hear('folder') };
    void p.community.bindCommunity($('communityCalls'), (id) => hear('play', id));
  };
  p.state = () => [save.career.xp, mutators, before];
  Object.assign(own, {
    save: (text) => void ((save = saves.parseSave(JSON.parse(text))), showAll()),
    refresh: () => (showAll(), dev.refresh()),
    mods: (m) => ((mutators = m), sync()),
    memory: (m) => ((memory = m), dev.refresh()),
    stop: () => {
      const o = dev.stop();
      return [o.personality ?? null, o.reason ?? null, o.record ?? null];
    },
    look: (dt, x, z, dx, dz) => watch.update(dt, x, z, dx, dz),
    toast: (id) =>
      p.secrets.showSecretToast(
        TOWN_SECRETS.find((s) => s.id === id),
        saves.foundSecrets(save),
      ),
    card: (kind, title, sub, mods, always) => p.daily.showShiftCard(kind, title, sub, mods, always),
    noCard: () => p.daily.hideShiftCard(),
    share: (rec, practice, best) =>
      document.body.append(p.daily.shareBlock(rec, practice, best ?? undefined)),
  });

  const [ids, lookable] = [MODIFIERS.map((m) => m.id), TOWN_SECRETS.filter((s) => s.how === 'look' && s.at)];
  const text = () => someSave(d, { secrets: TOWN_SECRETS.map((s) => s.id), mods: ids });
  const some = (n) => Array.from({ length: n }, () => d.pick(ids));
  const files = [
    { file: 'good.json', text: JSON.stringify({ ...mine, id: 'my-own', title: 'The <b>Heist' }) },
    { file: 'bad.json', text: '{' },
    { file: 'level.json', text: JSON.stringify({ ...mine, level: 'nowhere' }) },
  ];
  const worlds = [
    ['', saves.exportSave(saves.emptySave()), { mods: [], disk: {}, voice: false, stop: true, part: 0 }, null],
    ['?test=1', text(), { mods: some(3), disk: { 'ci-save-v3': 'mine' }, voice: true, stop: false, part: 0.75 }, files],
    ['?x', text(), { mods: ids, disk: { 'ci-save-v1': 'one', 'ci-save-v2': 'two' }, voice: false, stop: true, part: 0 }, []],
  ]; // prettier-ignore
  const checked = [];
  const save1 = '#saveImport, #saveReset, #saveExport';
  for (const [search, start, more, given] of worlds) {
    checked.push(given && JSON.parse(JSON.stringify(p.shared.checkCallFiles(given, CATALOG))).map((c) => (c.ok ? { ok: true, incident: { id: c.incident.id, title: c.incident.title } } : c))); // prettier-ignore
    await p.fresh(search, bind, start, more, given);
    for (let i = 0; i < 140; i++) {
      const r = d.next();
      if (r < 0.2)
        await p.touch(d.pick(['#lockBody button', '#lockBody button', '#dailyPanel button, #dailyStrip button', '#mutatorList input, #mutatorList label', '#communityCalls button'])); // prettier-ignore
      else if (r < 0.35) {
        await p.touch(d.pick(['#devPersonality, #devReason, #devRecord', '#devRank, #devXp', '#devModList input, #devFirstShift, #devTime', '#devAllCases, #devBrowserVoice'])); // prettier-ignore
        await p.touch('#devShiftBtn, #devRideReset');
        await p.touch('#devXp');
        await p.touch('#devXpApply');
      } else if (r < 0.5) {
        const b = d.pick(['#saveImport', '#saveReset', '#saveReset', '#saveExport']);
        await p.touch(b);
        if (b === '#saveImport') await act('picked', d.pick([text(), text(), '{"version":4}', 'x', JSON.stringify({ version: 1, runs: 7 })])); // prettier-ignore
        if (d.next() < 0.3) await act('ring', d.pick([1000, 5999, 6000, 301000]));
        await p.touch(d.next() < 0.75 ? b : save1);
      } else if (r < 0.58) await act('save', text());
      else if (r < 0.62) await act('refresh');
      else if (r < 0.65) await act('mods', some(d.int(4)));
      else if (r < 0.67) await act('memory', [d.int(900), d.int(90), d.int(30)]);
      else if (r < 0.7) await act('stop');
      else if (r < 0.77) {
        // From near by, and sometimes just not looking at it.
        const s = d.pick(lookable);
        const [x, z] = [s.at.x + d.next() * 8 - 4, s.at.z + d.next() * 8 - 4];
        const off = d.pick([0, 0, 0.31, 0.33, 2]) + Math.atan2(s.at.z - z, s.at.x - x);
        for (let k = 0; k < 4; k++)
          await act('look', d.pick([0.4, 0.5]), x, z, Math.cos(off) * 2, Math.sin(off) * 2);
      } else if (r < 0.8) await act('toast', d.pick(TOWN_SECRETS).id);
      else if (r < 0.84)
        await act(
          'card',
          'Daily Shift',
          d.pick(['2026-12-31', 'Night & day']),
          d.pick(['', 'Good luck.']),
          some(d.int(3)),
          d.next() < 0.5,
        );
      else if (r < 0.85) await act('noCard');
      else if (r < 0.89) {
        const best = d.pick([null, { prev: null, newBest: true }, { prev: null, newBest: false }, { prev: { date: '2026-12-01', score: 71.5 }, newBest: d.next() < 0.5 }]); // prettier-ignore
        await act('share', { date: '2026-12-31', mods: some(2), grades: d.pick([[], ['A', 'B'], Array(11).fill('S')]), score: d.pick([0, 80, 92.25]) }, d.next() < 0.4, best); // prettier-ignore
        await p.touch('#shareCopyBtn');
      } else if (r < 0.92) await p.key([' ', 'Space'], [' ', 'Space'], [' ', 'Space'], [' ', 'Space']);
      else if (r < 0.93) await act('full', d.next() < 0.5);
      else if (r < 0.94) await act('day', d.pick([1, 1, 3]));
      else await act('ring', d.pick([16, 850, 1700, 3700, 90, 7400]));
    }
  }
  return p.answer({
    secrets: TOWN_SECRETS,
    stop,
    who: p.who.PERSONALITIES.map((x) => ({ id: x.id, name: x.name })),
    checked,
  });
}
