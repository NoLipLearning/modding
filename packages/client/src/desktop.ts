/**
 * The desktop app's bridge (plan D2): present only when the game runs inside the app
 * (`packages/desktop`), which adds `window.ciDesktop`. In a browser every helper is a no-op.
 */
export type DesktopBridge = {
  platform: string;
  quit(): void;
  setFullScreen(on: boolean): void;
  /** Starts the co-op server inside the app (plan D5): where friends on this network find it. */
  hostLan?(): Promise<{ ok: true; ip: string; port: number } | { ok: false; why: string }>;
  stopLan?(): void;
  /** The save file on disk (plan D3): its text (null before the first save), and writing it. */
  readSave?(): string | null;
  writeSave?(text: string): void;
  /** The app's log: add a line, and the latest lines (attached to bug reports). */
  log?(line: string): void;
  logTail?(): string;
  /** Call files in the app's calls folder (plan D6), and opening that folder. */
  listCalls?(): Promise<{ file: string; text: string }[]>;
  openCallsFolder?(): void;
};

export function desktop(): DesktopBridge | null {
  return (globalThis as unknown as { ciDesktop?: DesktopBridge }).ciDesktop ?? null;
}

/** Shows the menu's Quit button inside the app (a browser tab is closed the browser's way). */
export function bindQuit(btn: HTMLElement | null): void {
  const d = desktop();
  if (!btn || !d) return;
  btn.hidden = false;
  btn.addEventListener('click', () => d.quit());
}

/** True on the desktop app's first launch: no save file yet (checked when the game loads). */
export const firstAppRun: boolean = (() => {
  const d = desktop();
  try {
    return !!d?.readSave && d.readSave() === null;
  } catch {
    return false;
  }
})();
