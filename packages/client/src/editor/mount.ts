import { placeBuildings, type Level } from '@ci/shared';
import { CATALOG, RAW_LEVELS, setTryOut } from '../content';
import type { StartOpts } from '../debugApi';
import { createEditor, type Editor } from './editor';

/**
 * Puts the level editor in #editor behind the menu's "Level editor" button. "Try it" plays the
 * edited level's own mission; going back to the menu from that call returns to the editor.
 */
export function mountEditor(
  start: (o: StartOpts) => void,
  menu: { show(): void; hide(): void },
): { editor: Editor; backFromCall(): boolean } {
  let trying = false;
  const editor = createEditor(document.getElementById('editor')!, {
    levels: RAW_LEVELS,
    placed: (l: Level) => placeBuildings(l, { ...RAW_LEVELS, [l.id]: l }),
    tryOut(level) {
      setTryOut(level);
      trying = true;
      const inc = CATALOG.incidents.find((i) => i.level === level.id);
      start(inc ? { mission: inc.id } : { levelId: level.id });
    },
    close() {
      setTryOut(null);
      trying = false;
      menu.show();
    },
  });
  document.getElementById('editorBtn')?.addEventListener('click', () => {
    menu.hide();
    editor.open();
  });
  return {
    editor,
    /** After a tried-out call, the menu step goes back to the editor instead. */
    backFromCall() {
      if (!trying) return false;
      editor.open();
      return true;
    },
  };
}
