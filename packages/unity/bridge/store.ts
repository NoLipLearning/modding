/**
 * Saves and settings. The browser game keeps them in `localStorage`, and your co-op seat in `sessionStorage`; here both are
 * files on this computer (Assets/Scripts/Store/Store.cs, as `globalThis.hosts.store`), so saves.ts, settings.ts and the
 * others run unchanged. The seat lives through a restart too: whoever's game fell over gets back into their call.
 * Import this before anything of the game.
 */
import { exportSave, importSave, loadSave, writeSave } from '../../client/src/saves';
import { loadSettings } from '../../client/src/settings';

type Host = {
  Get(name: string): string | null;
  Set(name: string, text: string): void;
  Remove(name: string): void;
  readonly Count: number;
  Name(i: number): string | null;
  Flush(): boolean;
  readonly Trouble: string | null;
  readonly Shared: boolean;
  readonly Folder: string;
};
const g = globalThis as unknown as Record<string, unknown>;
/** Without Unity's side (some checks): only for as long as the game runs. */
function memory(): Host {
  const all = new Map<string, string>();
  return {
    Get: (n) => all.get(n) ?? null,
    Set: (n, t) => void all.set(n, t),
    Remove: (n) => void all.delete(n),
    get Count() {
      return all.size;
    },
    Name: (i) => [...all.keys()][i] ?? null,
    Flush: () => true,
    Trouble: null,
    Shared: false,
    Folder: '',
  };
}
const host = (g.hosts as { store?: Host } | undefined)?.store ?? memory();

/** With the menus in C# (`--native-menus`) the save and the settings are theirs alone (Front/Keep): nothing here may write over them. */
const theirs = (name: string): boolean => {
  if (!(g.hosts as { menus?: object } | undefined)?.menus) return false;
  if (name !== 'ci-settings-v1' && !name.startsWith('ci-save-')) return false;
  console.error(new Error(`the script wanted to write ${name}, which the menus in C# keep`));
  return true;
};
/** What the names in `sessionStorage` start with, so that the two stay apart. */
const SEAT = 'session.';
/** One of the browser's two stores. */
function storage(first: string): Storage {
  const names = () =>
    Array.from({ length: host.Count }, (_, i) => host.Name(i)!)
      .filter((n) => (first ? n.startsWith(first) : !n.startsWith(SEAT)))
      .map((n) => n.slice(first.length));
  return {
    getItem: (name) => host.Get(first + name) ?? null,
    setItem: (name, text) => void (theirs(first + name) || host.Set(first + name, String(text))),
    removeItem: (name) => void (theirs(first + name) || host.Remove(first + name)),
    clear: () => names().forEach((n) => theirs(first + n) || host.Remove(first + n)),
    key: (i) => names()[i] ?? null,
    get length() {
      return names().length;
    },
  };
}
g.localStorage ??= storage('');
g.sessionStorage ??= storage(SEAT);

const door = {
  /** The save as the text of a file: the browser game's "Export save" makes the same, and either opens in the other. */
  text: (): string => exportSave(loadSave()),
  /** Takes over a save from such a text, and says how many calls it has. -1: that is no save, and nothing was changed. */
  take(text: string): number {
    const s = importSave(text);
    if (!s) return -1;
    writeSave(s);
    return s.career.calls;
  },
  /** The settings on disk, all of them: `play.settings(saves.settings())` before the first call. */
  settings: (): string => JSON.stringify(loadSettings()),
  /** Waits until all of it is on the disk. False: it is not (yet), and `trouble` may say why. */
  flush: (): boolean => host.Flush(),
  trouble: (): string => host.Trouble ?? '',
  /** Another copy of the game runs on this computer, and that one keeps the saves. */
  shared: (): boolean => host.Shared,
  folder: (): string => host.Folder,
};
g.saves = door;
export type SavesDoor = typeof door;
