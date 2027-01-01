/** What the officer wrote down, for Front/Hud/Notebook.cs: `NotebookFacts`. */
import { EVIDENCE_LABEL } from '@ci/shared';
import { contradicted, notedFacts, seemsNote, vibeNote, type World } from '@ci/sim';

export const notebookFacts = (w: World) => ({
  seems: seemsNote(w),
  vibe: vibeNote(w),
  list: notedFacts(w.driver.story).map((f) => ({
    label: f.label,
    claim: f.claim,
    said: f.said,
    caught: f.caught,
    bad: contradicted(f),
    found: f.ev.map((e) => ({ from: EVIDENCE_LABEL[e.src], text: e.text })),
  })),
});
