import type { RagdollStyleName } from '@ci/shared';
import type { DriverMode } from '@ci/sim';
import type { Quality } from '../quality';
import type { Bodies, GoreLevel, Settings } from '../settings';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Wires the static menu markup in index.html to the settings object. */
export function bindMenu(
  settings: Settings,
  onChange: () => void,
  onStart: () => void,
): { show(): void; hide(): void } {
  const menu = $('menu');
  const gore = document.querySelectorAll<HTMLInputElement>('input[name=gore]');
  const driver = $<HTMLSelectElement>('driverSel');
  const quality = $<HTMLSelectElement>('qualitySel');
  const ragdoll = $<HTMLSelectElement>('ragdollSel');
  const bodies = $<HTMLSelectElement>('bodiesSel');
  const faceBlur = document.querySelectorAll<HTMLInputElement>('input[name=faceBlur]');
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
