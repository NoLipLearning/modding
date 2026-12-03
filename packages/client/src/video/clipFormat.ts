import type { ClipFormat } from './vertical';

const KEY = 'ci.clipFormat';
let mem: ClipFormat = 'landscape';

/** The share clip's shape the player last picked (kept in this browser only). */
export function clipFormat(): ClipFormat {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'vertical' || v === 'landscape') mem = v;
  } catch {
    /* storage blocked: keep the in-memory pick */
  }
  return mem;
}

export function setClipFormat(f: ClipFormat): void {
  mem = f;
  try {
    localStorage.setItem(KEY, f);
  } catch {
    /* storage blocked: the pick lasts until reload */
  }
}

/** The button text for a format. */
export const formatLabel = (f: ClipFormat): string => (f === 'vertical' ? 'Vertical 9:16' : 'Landscape 16:9');
