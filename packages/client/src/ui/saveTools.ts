import { exportSave, importSave, resetSave, writeSave, type SaveData } from '../saves';

/** How long a "click again to confirm" stays armed. */
export const CONFIRM_MS = 6000;

/**
 * The confirm window. A test page (?test=1) holds it open for minutes: frames drawn in software take
 * seconds each, and a check must not race the real six-second window. Players always get CONFIRM_MS.
 */
export const confirmWindowMs = (search: string = location.search): number =>
  new URLSearchParams(search).get('test') === '1' ? 300_000 : CONFIRM_MS;

/** Settings screen buttons: back up the save as a file, restore one, or start over. */
export function bindSaveTools(get: () => SaveData, set: (s: SaveData) => void): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const file = $<HTMLInputElement>('saveFile');
  const msg = $('saveMsg');
  if (!file || !msg) return;
  const say = (t: string) => (msg.textContent = t);
  /**
   * Asks for a second click instead of confirm(): embedded pages (like the claude.ai game page)
   * often block browser dialogs, and a blocked confirm() would silently say no.
   */
  let armed: { id: string; until: number; run: () => void } | null = null;
  const confirmThen = (id: string, question: string, run: () => void) => {
    if (armed && armed.id === id && Date.now() < armed.until) {
      armed = null;
      run();
      return;
    }
    armed = { id, until: Date.now() + confirmWindowMs(), run };
    say(`${question} Click it again within 6 seconds to confirm.`);
  };

  $('saveExport')?.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([exportSave(get())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `critical-incident-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say('Save exported.');
  });
  /** A checked save waiting for the second click on Import. */
  let pending: SaveData | null = null;
  $('saveImport')?.addEventListener('click', () => {
    if (pending && armed?.id === 'import' && Date.now() < armed.until) {
      const s = pending;
      pending = armed = null;
      writeSave(s);
      set(s);
      say(`Save imported: ${s.career.calls} calls run.`);
      return;
    }
    pending = null;
    file.click();
  });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    void f.text().then((text) => {
      const s = importSave(text);
      if (!s) return say('That file is not a save from this game. Nothing was changed.');
      pending = s;
      say(
        `This save has ${s.career.calls} calls run. Click Import save again within 6 seconds to replace your progress with it.`,
      );
      armed = { id: 'import', until: Date.now() + confirmWindowMs(), run: () => undefined };
    });
  });
  $('saveReset')?.addEventListener('click', () => {
    confirmThen(
      'reset',
      'Erase all progress (calls run, best grades, shifts)? This cannot be undone.',
      () => {
        set(resetSave());
        say('Progress reset.');
      },
    );
  });
}
