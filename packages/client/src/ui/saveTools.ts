import { exportSave, importSave, resetSave, writeSave, type SaveData } from '../saves';

/** Settings screen buttons: back up the save as a file, restore one, or start over. */
export function bindSaveTools(get: () => SaveData, set: (s: SaveData) => void): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const file = $<HTMLInputElement>('saveFile');
  const msg = $('saveMsg');
  if (!file || !msg) return;
  const say = (t: string) => (msg.textContent = t);

  $('saveExport')?.addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([exportSave(get())], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `critical-incident-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    say('Save exported.');
  });
  $('saveImport')?.addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    void f.text().then((text) => {
      const s = importSave(text);
      if (!s) return say('That file is not a save from this game. Nothing was changed.');
      if (!confirm('Replace your current progress with this save?')) return say('Import cancelled.');
      writeSave(s);
      set(s);
      say(`Save imported: ${s.career.calls} calls run.`);
    });
  });
  $('saveReset')?.addEventListener('click', () => {
    if (!confirm('Erase all progress (calls run, best grades, shifts)? This cannot be undone.')) return;
    set(resetSave());
    say('Progress reset.');
  });
}
