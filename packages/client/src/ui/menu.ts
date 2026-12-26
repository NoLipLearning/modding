import { bindMicTest } from './micUi';
import { sfx } from '../audio/sfx';
import type { Incident, RagdollStyleName } from '@ci/shared';
import type { DriverMode } from '@ci/sim';
import { QUALITY, type GraphicsChoice, type QualityPreset } from '../quality';
import type { Bodies, CaptionSize, GoreLevel, Settings, TextScale } from '../settings';
import { bindRebind } from './keysUi';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const pad2 = (n: number) => String(n).padStart(2, '0');

/** Fills the briefing card (subtitle and call-detail rows) for one call. */
function showBriefing(inc: Incident): void {
  $('missionSub').textContent = `Mission ${pad2(inc.mission)} — ${inc.title}`;
  const rows = $('briefRows');
  rows.replaceChildren(
    ...inc.briefing.rows.map(({ k, v }) => {
      const row = document.createElement('div');
      row.className = 'row';
      const kk = document.createElement('div');
      kk.className = 'k';
      kk.textContent = k;
      const vv = document.createElement('div');
      vv.className = 'v';
      vv.textContent = v;
      row.append(kk, vv);
      return row;
    }),
  );
}

/** Builds one radio button per mission; picking one updates the briefing and `settings.mission`. */
function bindMissions(incidents: Incident[], settings: Settings, onChange: () => void): (id: string) => void {
  const list = $('missionList');
  const buttons = incidents.map((inc) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mission';
    b.setAttribute('role', 'radio');
    b.dataset.mission = inc.id;
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = pad2(inc.mission);
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = inc.title;
    b.append(num, t);
    b.addEventListener('click', () => select(inc.id, true));
    return b;
  });
  list.replaceChildren(...buttons);
  function select(id: string, changed: boolean): void {
    const inc = incidents.find((i) => i.id === id) ?? incidents[0]!;
    buttons.forEach((b) => {
      const on = b.dataset.mission === inc.id;
      b.setAttribute('aria-checked', String(on));
      b.tabIndex = on ? 0 : -1;
    });
    showBriefing(inc);
    if (changed && settings.mission !== inc.id) {
      settings.mission = inc.id;
      onChange();
    }
  }
  list.addEventListener('keydown', (e) => {
    const i = incidents.findIndex((x) => x.id === settings.mission);
    const d =
      e.key === 'ArrowDown' || e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowUp' || e.key === 'ArrowLeft'
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const next = incidents[(Math.max(0, i) + d + incidents.length) % incidents.length]!;
    select(next.id, true);
    buttons[incidents.indexOf(next)]?.focus();
  });
  select(settings.mission, false);
  return (id) => select(id, true);
}

/**
 * Binds the four settings that make sense mid-call (graphics, volume, voice volume, mouse
 * sensitivity) to a set of controls. The main menu and the pause screen each have their own
 * controls and share this. Returns a function that refreshes the controls from `settings`.
 */
export function bindLiveSettings(
  ids: { quality: string; volume: string; voice: string; sens: string },
  settings: Settings,
  onChange: () => void,
): () => void {
  const quality = $<HTMLSelectElement>(ids.quality);
  quality.addEventListener('change', () => {
    settings.quality = quality.value as GraphicsChoice;
    onChange();
  });
  const ranges = (
    [
      [ids.volume, 'volume'],
      [ids.voice, 'voiceVolume'],
      [ids.sens, 'sens'],
    ] as const
  ).map(([id, key]) => {
    const el = $<HTMLInputElement>(id);
    el.addEventListener('input', () => {
      settings[key] = parseFloat(el.value);
      onChange();
    });
    return [el, key] as const;
  });
  const sync = () => {
    quality.value = settings.quality;
    for (const [el, key] of ranges) el.value = String(settings[key]);
  };
  sync();
  return sync;
}

/** What the Graphics setting is doing right now, for the Settings screen. */
export type GraphicsInfo = {
  /** The graphics in force (a preset's values, Auto's pick, or the custom mix). */
  current(): QualityPreset;
};

/**
 * The individual graphics options. Changing one while a preset is chosen starts a custom mix from
 * that preset's values, so nothing else moves. Returns a re-sync.
 */
function bindGraphics(settings: Settings, onChange: () => void, info: GraphicsInfo): () => void {
  const scale = $<HTMLSelectElement>('gfxScale');
  const shadows = $<HTMLSelectElement>('gfxShadows');
  const bloom = $<HTMLSelectElement>('gfxBloom');
  const bodies = $<HTMLSelectElement>('gfxBodies');
  const note = $('gfxNote');
  const edit = (change: (p: QualityPreset) => void) => {
    const mix = { ...info.current() };
    change(mix);
    settings.custom = mix;
    settings.quality = 'custom';
    onChange();
    sync();
  };
  scale.addEventListener('change', () => edit((p) => (p.renderScale = parseFloat(scale.value))));
  shadows.addEventListener('change', () => {
    const v = parseInt(shadows.value, 10);
    edit((p) => {
      p.shadows = v > 0;
      p.shadowMap = v || p.shadowMap;
    });
  });
  bloom.addEventListener('change', () => edit((p) => (p.bloom = bloom.value === 'on')));
  bodies.addEventListener('change', () => edit((p) => (p.sculpt = bodies.value === 'low' ? 'low' : 'high')));
  const NAMES: Record<string, string> = { low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  function sync(): void {
    const p = info.current();
    scale.value = String(p.renderScale);
    shadows.value = String(p.shadows ? p.shadowMap : 0);
    bloom.value = p.bloom ? 'on' : 'off';
    bodies.value = p.sculpt;
    const q = settings.quality;
    const same = (Object.keys(QUALITY) as (keyof typeof QUALITY)[]).find(
      (k) => JSON.stringify(QUALITY[k]) === JSON.stringify(p),
    );
    note.textContent =
      q === 'auto'
        ? `Auto: ${same ? NAMES[same] : 'a mix'} for now. It checks your computer when you open the menu and steps down if a call stutters.`
        : q === 'custom'
          ? 'Custom: your own mix below.'
          : '';
    note.hidden = !note.textContent;
  }
  sync();
  return sync;
}

/** Settings screen: the extra sound sliders and the comfort options. Returns a re-sync. */
function bindComfort(settings: Settings, onChange: () => void): () => void {
  const range = (id: string, key: 'sfxVolume' | 'radioVolume' | 'musicVolume' | 'camFx' | 'fov') => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    el?.addEventListener('input', () => {
      settings[key] = parseFloat(el.value);
      showFov();
      onChange();
    });
    return () => el && (el.value = String(settings[key]));
  };
  const fovVal = document.getElementById('fovVal');
  const showFov = () => fovVal && (fovVal.textContent = `${settings.fov}°`);
  const caption = document.getElementById('captionSel') as HTMLSelectElement | null;
  caption?.addEventListener('change', () => {
    settings.captionSize = caption.value as CaptionSize;
    onChange();
  });
  const textScale = document.getElementById('textScaleSel') as HTMLSelectElement | null;
  textScale?.addEventListener('change', () => {
    settings.textAuto = textScale.value === 'auto';
    settings.textScale = settings.textAuto ? 1 : (Number(textScale.value) as TextScale);
    onChange();
  });
  const check = (id: string, key: 'invertY' | 'aimToggle') => {
    const el = document.getElementById(id) as HTMLInputElement | null;
    el?.addEventListener('change', () => {
      settings[key] = el.checked;
      onChange();
    });
    return () => el && (el.checked = settings[key]);
  };
  const syncs = [
    range('sfxRange', 'sfxVolume'),
    range('radioRange', 'radioVolume'),
    range('musicRange', 'musicVolume'),
    range('camFxRange', 'camFx'),
    range('fovRange', 'fov'),
    check('invertChk', 'invertY'),
    check('aimToggleChk', 'aimToggle'),
    () => caption && (caption.value = settings.captionSize),
    () => textScale && (textScale.value = settings.textAuto ? 'auto' : String(settings.textScale)),
    showFov,
  ];
  const sync = () => syncs.forEach((f) => f());
  sync();
  return sync;
}

/** The settings on the Quick tab (plan W14): text size, volume, mouse speed, graphics, gore and face blur. */
const QUICK_SETTINGS = ['textScaleSel', 'volumeRange', 'sensRange', 'qualitySel', 'goreLbl', 'blurLbl'];

/** Settings opens on Quick; All settings shows the rest. Arrow keys move between the two tabs. */
function bindSettingsTabs(section: HTMLElement): void {
  for (const id of QUICK_SETTINGS) {
    const field = document.getElementById(id)?.closest<HTMLElement>('.field');
    if (field) field.dataset.quick = '';
  }
  const tabs = [...section.querySelectorAll<HTMLButtonElement>('.setTab')];
  const pick = (tab: string) => {
    section.dataset.tab = tab;
    for (const t of tabs) {
      const on = t.dataset.tab === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    }
  };
  for (const [i, t] of tabs.entries()) {
    t.addEventListener('click', () => pick(t.dataset.tab!));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]!;
      pick(next.dataset.tab!);
      next.focus();
    });
  }
  pick('quick');
}

/** The screens of the menu overlay (one `<section data-screen>` each in index.html). */
export type Screen =
  | 'home'
  | 'calls'
  | 'coop'
  | 'settings'
  | 'controls'
  | 'dev'
  | 'personnel'
  | 'locker'
  | 'shift'
  | 'cases'
  | 'real'
  | 'training'
  | 'credits'
  | 'rate';
export const SCREENS: readonly Screen[] = [
  'home',
  'calls',
  'coop',
  'settings',
  'controls',
  'dev',
  'personnel',
  'locker',
  'shift',
  'cases',
  'real',
  'training',
  'credits',
  'rate',
];

/** The tabs across the top of Pick a call, each one its own screen. */
const PICK_TABS: readonly (readonly [Screen, string])[] = [
  ['real', 'Real Calls'],
  ['cases', 'Case Board'],
  ['calls', 'Everyday'],
  ['training', 'Training & chase'],
];

const PLAYER_DRIVERS: readonly DriverMode[] = ['asHappened', 'random'];
const DEV_DRIVER_LABEL: Partial<Record<DriverMode, string>> = {
  fight: 'Always armed (set in Developer menu)',
  comply: 'Always compliant (set in Developer menu)',
  flee: 'Always runs (set in Developer menu)',
};

/**
 * Keeps the player's two-choice "How the suspect acts" list and the developer list in step. A
 * developer-only choice shows in the player list as one extra entry so it is never blank.
 */
function bindDriver(settings: Settings, onChange: () => void): () => void {
  const player = $<HTMLSelectElement>('driverSel');
  const dev = $<HTMLSelectElement>('devDriverSel');
  const extra = document.createElement('option');
  const sync = () => {
    const d = settings.driver;
    if (PLAYER_DRIVERS.includes(d)) extra.remove();
    else {
      extra.value = d;
      extra.textContent = DEV_DRIVER_LABEL[d] ?? d;
      player.append(extra);
    }
    player.value = d;
    dev.value = d;
  };
  for (const el of [player, dev])
    el.addEventListener('change', () => {
      settings.driver = el.value as DriverMode;
      sync();
      onChange();
    });
  sync();
  return sync;
}

/** True when focus is in a text box, so typed keys belong to it. */
const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement | null;
  return (
    !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA') && (t as HTMLInputElement).type === 'text'
  );
};

/** The case board's part of the co-op call list: the story calls, which one the host has picked, and which are open. */
export type CoopCases = {
  cases: readonly Incident[];
  /** Everything else a room can play that is not on the call list, by kind. */
  others?: { label: string; calls: { id: string; title: string }[] }[];
  get(): string | null;
  set(id: string | null): void;
  open(id: string): boolean;
};

export type Menu = {
  /** Opens the menu on a screen (by default the last one, or the title screen after a call). */
  show(screen?: Screen): void;
  hide(): void;
  go(screen: Screen): void;
  readonly screen: Screen;
  readonly visible: boolean;
  /** Tells the title screen whether the ride-along has been done: new players see it first, with a NEW tag. */
  setRideAlongDone(done: boolean): void;
  /** Tells the title screen and the shift's options whether the next Patrol Shift is the player's first (a shorter one). */
  setFirstShift(first: boolean): void;
};

/**
 * Wires the static menu markup in index.html to the settings object. The title screen leads to
 * Start shift (one click, with its Options beside it), Pick a call (four tabs), Co-op, Career and Settings. The developer menu (editor, quick
 * starts, test settings) is hidden from players: the ` key or Ctrl+Shift+D opens it, `?dev` in
 * the address or its own toggle puts a Developer button on the title screen.
 */
export function bindMenu(
  settings: Settings,
  incidents: Incident[],
  onChange: () => void,
  onStart: () => void,
  onQuickStart: (missionId: string) => void,
  onRideAlong: () => void,
  onShift: () => void,
  graphics: GraphicsInfo,
  coopCases?: CoopCases,
): Menu {
  const menu = $('menu');
  const pickMission = bindMissions(incidents, settings, onChange);
  const sections = SCREENS.map((name) => menu.querySelector<HTMLElement>(`section[data-screen=${name}]`)!);
  bindSettingsTabs(menu.querySelector<HTMLElement>('section[data-screen=settings]')!);
  menu.querySelectorAll('.pickTabs').forEach((nav) => {
    const here = nav.closest<HTMLElement>('section')!.dataset.screen;
    for (const [to, name] of PICK_TABS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.go = to;
      b.textContent = name;
      if (to === here) b.setAttribute('aria-current', 'page');
      nav.append(b);
    }
  });
  const devFromUrl = new URLSearchParams(location.search).has('dev');
  const devNav = $('devNavBtn');
  const showDevNav = () => (devNav.hidden = !(settings.devButton || devFromUrl));
  showDevNav();
  let screen: Screen = 'home';
  const tabbed = (s: Screen) => PICK_TABS.some(([t]) => t === s);
  function go(next: Screen): void {
    const from = screen;
    screen = next;
    menu.dataset.screen = next;
    sections.forEach((sec, i) => (sec.hidden = SCREENS[i] !== next));
    // Polish: the newly shown screen fades in (re-trigger the CSS animation).
    const shown = sections[SCREENS.indexOf(next)]!;
    shown.classList.remove('enter');
    void shown.offsetWidth;
    shown.classList.add('enter');
    menu.scrollTop = 0;
    // Keyboard and controller users land on something they can press.
    const sec = sections[SCREENS.indexOf(next)]!;
    const target =
      next === 'home'
        ? (sec.querySelector<HTMLElement>(`[data-go=${tabbed(from) ? 'real' : from}]`) ??
          sec.querySelector<HTMLElement>('.navBtn'))
        : tabbed(next) && tabbed(from)
          ? sec.querySelector<HTMLElement>('.pickTabs [aria-current]')
          : sec.querySelector<HTMLElement>('.back');
    // A bug report being written over the menu keeps the keyboard (a call can end under it).
    const writing = document.activeElement?.closest('#pause:not([hidden])');
    if (!menu.hidden && !writing) target?.focus({ preventScroll: true });
  }
  // Polish: a quiet tick on hover and a click on press, for every menu button.
  const BTN = 'button, .btn, .btn2, .navBtn';
  menu.addEventListener('mouseover', (e) => {
    const b = (e.target as HTMLElement).closest(BTN);
    if (b && !b.contains(e.relatedTarget as Node | null)) sfx.hoverTick();
  });
  menu.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest(BTN)) sfx.click();
  });
  menu.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-go]');
    if (b) go(b.dataset.go as Screen);
  });
  window.addEventListener('keydown', (e) => {
    if (menu.hidden || typing(e)) return;
    if (e.code === 'Backquote' || (e.code === 'KeyD' && e.ctrlKey && e.shiftKey)) {
      e.preventDefault();
      go(screen === 'dev' ? 'home' : 'dev');
    } else if (e.key === 'Escape' && screen !== 'home') {
      e.preventDefault();
      // Back one level (Controls to Settings, Locker to Career).
      const back = sections[SCREENS.indexOf(screen)]!.querySelector<HTMLElement>('.back');
      go((back?.dataset.go as Screen | undefined) ?? 'home');
    }
  });
  const syncDriver = bindDriver(settings, onChange);

  // Quick starts: one button per call, straight into it with the developer's suspect behavior.
  $('devCalls').replaceChildren(
    ...incidents.map((inc) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'devCall';
      b.dataset.mission = inc.id;
      b.textContent = `${pad2(inc.mission)}  ${inc.title}`;
      b.addEventListener('click', () => onQuickStart(inc.id));
      return b;
    }),
  );
  const devBtn = document.querySelectorAll<HTMLInputElement>('input[name=devBtn]');
  devBtn.forEach((r) => {
    r.checked = (r.value === 'on') === settings.devButton;
    r.addEventListener('change', () => {
      settings.devButton = r.value === 'on';
      showDevNav();
      onChange();
    });
  });

  // The co-op lobby's call list follows the Play screen's pick.
  const coopCall = $<HTMLSelectElement>('coopCallSel');
  coopCall.replaceChildren(
    ...incidents.map((inc) => {
      const o = document.createElement('option');
      o.value = inc.id;
      o.textContent = `${pad2(inc.mission)} — ${inc.title}`;
      return o;
    }),
  );
  const caseGroup = document.createElement('optgroup');
  caseGroup.label = 'Case board (story calls)';
  for (const inc of coopCases?.cases ?? []) {
    const o = document.createElement('option');
    o.value = inc.id;
    o.dataset.title = inc.case?.title ?? inc.title;
    o.textContent = o.dataset.title;
    caseGroup.append(o);
  }
  if (caseGroup.children.length) coopCall.append(caseGroup);
  for (const { label, calls } of coopCases?.others ?? []) {
    if (!calls.length) continue;
    const group = document.createElement('optgroup');
    group.label = label;
    group.append(...calls.map((c) => new Option(c.title, c.id)));
    coopCall.append(group);
  }
  const syncCoopCall = () => {
    for (const o of caseGroup.querySelectorAll('option')) {
      const open = coopCases?.open(o.value) ?? false;
      o.disabled = !open;
      o.textContent = `${open ? '' : '(locked) '}${o.dataset.title}`;
    }
    const picked = coopCases?.get();
    coopCall.value =
      picked && coopCall.querySelector(`option[value="${picked}"]`)
        ? picked
        : incidents.some((i) => i.id === settings.mission)
          ? settings.mission
          : incidents[0]!.id;
  };
  syncCoopCall();
  coopCall.addEventListener('change', () => {
    const onList = incidents.some((i) => i.id === coopCall.value);
    coopCases?.set(onList ? null : coopCall.value);
    if (onList) pickMission(coopCall.value);
  });
  const clearCase = () => {
    coopCases?.set(null);
    syncCoopCall();
  };
  $('missionList').addEventListener('click', clearCase);
  $('missionList').addEventListener('keydown', clearCase);

  const gore = document.querySelectorAll<HTMLInputElement>('input[name=gore]');
  const ragdoll = $<HTMLSelectElement>('ragdollSel');
  const bodies = $<HTMLSelectElement>('bodiesSel');
  const faceBlur = document.querySelectorAll<HTMLInputElement>('input[name=faceBlur]');
  const bodyHints = document.querySelectorAll<HTMLInputElement>('input[name=bodyHints]');
  const bindOnOff = (
    name: string,
    key: 'hints' | 'useOutlines' | 'waypoints' | 'voiceCommands' | 'micMode' | 'shareNumbers' | 'bugClips',
  ) =>
    document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`).forEach((r) => {
      r.checked = (r.value === 'on') === settings[key];
      r.addEventListener('change', () => {
        settings[key] = r.value === 'on';
        onChange();
      });
    });
  bindOnOff('keyHints', 'hints');
  bindOnOff('useOutlines', 'useOutlines');
  bindOnOff('waypoints', 'waypoints');
  bindOnOff('voiceCommands', 'voiceCommands');
  bindOnOff('micMode', 'micMode');
  const micSel = document.getElementById('micListenerSel') as HTMLSelectElement | null;
  if (micSel) {
    micSel.value = settings.micListener;
    micSel.addEventListener('change', () => {
      settings.micListener = micSel.value === 'browser' ? 'browser' : 'offline';
      onChange();
    });
  }
  bindMicTest();
  bindOnOff('shareNumbers', 'shareNumbers');
  bindOnOff('bugClips', 'bugClips');
  gore.forEach((r) => {
    r.checked = r.value === settings.gore;
    r.addEventListener('change', () => {
      settings.gore = r.value as GoreLevel;
      onChange();
    });
  });
  faceBlur.forEach((r) => {
    r.checked = (r.value === 'on') === settings.faceBlur;
    r.addEventListener('change', () => {
      settings.faceBlur = r.value === 'on';
      onChange();
    });
  });
  bodyHints.forEach((r) => {
    r.checked = (r.value === 'on') === settings.bodyLanguageHints;
    r.addEventListener('change', () => {
      settings.bodyLanguageHints = r.value === 'on';
      onChange();
    });
  });
  ragdoll.value = settings.ragdoll;
  ragdoll.addEventListener('change', () => {
    settings.ragdoll = ragdoll.value as RagdollStyleName;
    onChange();
  });
  bodies.value = settings.bodies;
  bodies.addEventListener('change', () => {
    settings.bodies = bodies.value as Bodies;
    onChange();
  });
  const syncLive = bindLiveSettings(
    { quality: 'qualitySel', volume: 'volumeRange', voice: 'voiceRange', sens: 'sensRange' },
    settings,
    onChange,
  );
  const syncComfort = bindComfort(settings, onChange);
  const syncGraphics = bindGraphics(
    settings,
    () => {
      onChange();
      syncLive();
    },
    graphics,
  );
  $('qualitySel').addEventListener('change', syncGraphics);
  bindRebind(settings, onChange);
  $('startBtn').addEventListener('click', onStart);
  const ride = $('rideBtn');
  ride.addEventListener('click', onRideAlong);
  // New players: Start shift goes on the ride-along first; after that it starts a Patrol Shift.
  const playBtn = $('playBtn');
  let rideDone = false;
  playBtn.addEventListener('click', () => (rideDone ? onShift() : onRideAlong()));
  let firstOne = false;
  const setRideAlongDone = (done: boolean) => {
    rideDone = done;
    playBtn.querySelector<HTMLElement>('.newTag')!.hidden = done;
    playBtn.querySelector('#playNote')!.lastChild!.textContent = done
      ? firstOne
        ? 'Fifteen minutes, to start'
        : `${settings.longShift ? 'Thirty' : 'Fifteen'} minutes on patrol`
      : ' Starts with a ride-along';
  };
  setRideAlongDone(false);
  const longBox = $<HTMLInputElement>('longShift');
  longBox.checked = settings.longShift;
  longBox.addEventListener('change', () => {
    settings.longShift = longBox.checked;
    onChange();
    setFirstShift(firstOne);
  });
  const setFirstShift = (first: boolean) => {
    firstOne = first;
    longBox.closest('label')!.hidden = first;
    setRideAlongDone(rideDone);
    $('shiftNote').textContent = first
      ? 'Your first shift is a short one: fifteen minutes on the open map, and dispatch has an easy call for you almost at once. After that, calls come when they come and you decide how bad the night gets.'
      : `${settings.longShift ? 'Thirty' : 'Fifteen'} minutes on the open map. It starts easy and ends with a big one.`;
  };
  setFirstShift(false);
  // An invite link (?room=CODE) opens straight on the co-op screen.
  if (new URLSearchParams(location.search).get('room')) go('coop');
  return {
    show(next?: Screen) {
      menu.hidden = false;
      syncDriver();
      syncCoopCall();
      syncLive();
      syncComfort();
      syncGraphics();
      go(next ?? screen);
    },
    hide() {
      menu.hidden = true;
    },
    go,
    setRideAlongDone,
    setFirstShift,
    get screen() {
      return screen;
    },
    get visible() {
      return !menu.hidden;
    },
  };
}
