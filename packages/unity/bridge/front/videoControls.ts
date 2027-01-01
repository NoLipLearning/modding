/**
 * The buttons under the incident video when the menus are C#: they are part of the page (Front/Ui/VideoControlsUi.cs), and this tells
 * them what the player says. Without `hosts.menus` they are the browser game's own. player.ts gets this file in place of
 * ui/videoControls.ts (build/swap.mjs `controls`).
 */
import {
  createVideoControls as old,
  type VideoActions,
  type VideoUiState,
} from '../../../client/src/ui/videoControls';

type Controls = ReturnType<typeof old>;
/** `tell`: what goes to C# (front/half.ts sets it). `now`: how the video stands; only the last of a picture counts. */
export const bar = {
  tell: (..._news: unknown[]): void => {},
  now: null as VideoUiState | null,
  act: null as VideoActions | null,
};

export function createVideoControls(a: VideoActions): Controls {
  if (!(globalThis as unknown as { hosts?: { menus?: object } }).hosts?.menus) return old(a);
  bar.act = a;
  return {
    setTimeline: (total, markers, chapters) => bar.tell('barTimeline', total, markers, chapters),
    setMarks: (from, to) => bar.tell('barMarks', from, to),
    show: () => bar.tell('barShow'),
    hide() {
      bar.now = null;
      bar.tell('barHide');
    },
    update: (s) => void (bar.now = s),
  };
}
