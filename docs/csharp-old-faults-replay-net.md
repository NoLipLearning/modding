# Faults found in the old replay, online, mic and editor code

Copied as they are into C#. Eric decides whether to fix each one.

| Where | What happens | Would anyone notice |
|---|---|---|
| **Video** | | |
| `video/player.ts`, dashcam after the dog's camera | Once a video has shown the dog's camera, the dashcam is tipped slightly the wrong way until the game is restarted | Barely, about 3 degrees |
| `video/frames.ts`, walkers between two recorded frames | The walker's `ride` (the car they sit in) is left out of the in-between picture | Somebody riding could be drawn on foot between frames |
| `video/overlay.ts`, "LATER" card | Says "1:60 LATER" when the seconds round up to 60 | Rarely, a silly time |
| `video/export.ts`, filming twice | A film started again before the last one is finished gets the last one's late pieces | A broken file, only when stopping and starting very fast |
| `video/heardLines.ts` | Crashes when the saved list of heard lines is the word `null` | Only with a damaged save |
| `video/cutaway.ts` | A row of copies (fence posts, trees) counts as one thing at its starting point | A tree could now and then block a cinematic shot |
| `photo.ts` | Hands that were hidden for a photo come back on one layer only | Test pictures only |
| `bridge/replayCamera.ts` | The free cameras treat a person on the ground as if they were standing | A camera could stay a bit too far off |
| **Mic** | | |
| `voiceCommands.ts`, `mic/intent.ts` | A curly apostrophe breaks an order: "Don’t move" and "It’s okay" match nothing | Yes, if the listener ever writes them that way |
| `mic/offline.ts` | One failure of the listener turns it off until the game restarts | Yes, in Unity there is no other listener to fall back on |
| `mic/mic.ts` | Reporting a wrongly heard order says "sent" even when saving it failed | No |
| `mic/capture.ts` | Closing while the "may I use the microphone" question is open leaves the microphone on once allowed | The microphone light stays on |
| `voiceCommands.ts` | If listening fails to start, voice control stays off until it is switched off and on | Yes, now and then |
| **Online** | | |
| `net/voice.ts` | If voice stops while the radio key is held, the next call's first press does nothing | Yes, one lost sentence |
| `net/coop.ts` | After two server restarts in one evening a friend can be told the room is gone when it is not | Very rarely |
| **Editor** | | |
| `editor/mount.ts` | A failed save only says "Can't save: [" and nothing more | Only for whoever makes levels |
| `editor/editor.ts` | Blocks without a color get a color that does not exist; dragging something back to its start leaves an empty undo step; an arrow key during a drag is lost; Ctrl+Z then Add during a drag crashes the next move | Only for whoever makes levels |
| `bridge/ui/dom.ts` | In today's Unity version the plan cannot be clicked, dragged or zoomed: a canvas made by code gets no mouse there. The C# does what the browser game does | Only for whoever makes levels |
