import type { Incident, RagdollStyleName } from '@ci/shared';
import type { DriverMode } from '@ci/sim';
import type { Quality } from '../quality';
import type { Bodies, GoreLevel, Settings } from '../settings';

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
function bindMissions(incidents: Incident[], settings: Settings, onChange: () => void): void {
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
}

/** Wires the static menu markup in index.html to the settings object. */
export function bindMenu(
  settings: Settings,
  incidents: Incident[],
  onChange: () => void,
  onStart: () => void,
): { show(): void; hide(): void } {
  const menu = $('menu');
  bindMissions(incidents, settings, onChange);
  const gore = document.querySelectorAll<HTMLInputElement>('input[name=gore]');
  const driver = $<HTMLSelectElement>('driverSel');
  const quality = $<HTMLSelectElement>('qualitySel');
  const ragdoll = $<HTMLSelectElement>('ragdollSel');
  const bodies = $<HTMLSelectElement>('bodiesSel');
  const faceBlur = document.querySelectorAll<HTMLInputElement>('input[name=faceBlur]');
  const bodyHints = document.querySelectorAll<HTMLInputElement>('input[name=bodyHints]');
  const sens = $<HTMLInputElement>('sensRange');
  gore.forEach((r) => {
    r.checked = r.value === settings.gore;
    r.addEventListener('change', () => {
      settings.gore = r.value as GoreLevel;
      onChange();
    });
  });
  driver.value = settings.driver;
  driver.addEventListener('change', () => {
    settings.driver = driver.value as DriverMode;
    onChange();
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
  quality.value = settings.quality;
  quality.addEventListener('change', () => {
    settings.quality = quality.value as Quality | 'auto';
    onChange();
  });
  for (const [id, key] of [
    ['volumeRange', 'volume'],
    ['voiceRange', 'voiceVolume'],
  ] as const) {
    const el = $<HTMLInputElement>(id);
    el.value = String(settings[key]);
    el.addEventListener('input', () => {
      settings[key] = parseFloat(el.value);
      onChange();
    });
  }
  sens.value = String(settings.sens);
  sens.addEventListener('input', () => {
    settings.sens = parseFloat(sens.value);
    onChange();
  });
  $('startBtn').addEventListener('click', onStart);
  return {
    show() {
      menu.hidden = false;
    },
    hide() {
      menu.hidden = true;
    },
  };
}
