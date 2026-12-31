# Faults found in the old replay, online, mic and editor code

Copied as they are into C#. Eric decides whether to fix each one.

| Where | What happens | Would anyone notice |
|---|---|---|
| `video/frames.ts`, walkers between two recorded frames | The walker's `ride` (the car they sit in) is left out of the in-between picture | Somebody riding could be drawn on foot between frames |
