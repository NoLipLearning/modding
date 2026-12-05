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
};

export function desktop(): DesktopBridge | null {
  return (window as unknown as { ciDesktop?: DesktopBridge }).ciDesktop ?? null;
}

/** Shows the menu's Quit button inside the app (a browser tab is closed the browser's way). */
export function bindQuit(btn: HTMLElement | null): void {
  const d = desktop();
  if (!btn || !d) return;
  btn.hidden = false;
  btn.addEventListener('click', () => d.quit());
}
