# Faults found in the old menus, display and settings

Copied as they are into C#, unless it says otherwise. What says **Fixed in C#** was put right on Jan 1, 2027; the rest is as it was.

| Where | What happens | Would anyone notice |
|---|---|---|
| **Menus** | | |
| `ui/micUi.ts`, "Test microphone" in the settings | Two buttons have the same id, so the one in the settings does nothing in the browser | Yes, the button looks broken |
| `ui/micUi.ts` | Two quick clicks on the test open the microphone twice | Rarely |
| Bug report window | Keys typed in it also reach the menu behind it | Yes, a letter can press something behind the window |
| `ui/clipUi.ts`, copying a text | When copying fails, an invisible text box stays in the page | No |
| Bug report | After a report that could not be sent, the note about the clip is missing | Rarely |
| Bug report | **Fixed in C#.** It says "clip is in your Downloads" even when saving the clip failed | Yes, if the disk refuses |
| After a call, video closed | The review that opens again has no case note | Yes, if one looks for it |
| After a call, rating film | Skipping while the film is still being made does nothing | Rarely |
| Horde, best run | An old save without a wave number shows the word "undefined" | Only with an old save |
| **Display and keys** | | |
| `hud/wheel.ts` | Letting go of the talk key does not start the 15 seconds after which the wheel forgets its page | Barely |
| `hud/hints.ts` | The hints remember from the last call that you crouched or used the lights | A hint can be missing in the next call |
| `input.ts` | Opening the pause menu does not let go of the space bar | Rarely |
| **Only in today's Unity version** | | |
| `bridge/page.ts` | The dashcam picture is smoothed, although the game asks for hard dots | Barely |
| `bridge/ui/window.ts` | Greyed-out rows of a list light up under the mouse | Barely |
| `bridge/ui/paint.ts` | An underline after digits of equal width starts at the end of the text | Barely |
| `bridge/ui/css.ts` | Sizes given in `rem` are remembered from before the text size changed | Only after changing the size |
| `bridge/ui/layout.ts` | A box wider than its whole grid would freeze the game | No, no screen has one |
