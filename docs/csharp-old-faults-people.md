# Faults found in the old code for people's poses and falls

Copied as they are into C#. What says **Fixed in C#** was put right on Jan 1, 2027; the rest is as it was.

| Where | What happens | Would anyone notice |
|---|---|---|
| `bridge/limp.ts`, `fall` | **Fixed in C#.** Somebody shot in the leg on a hill falls towards height 0, not onto the hillside. (Somebody hit by a car on a hill is left to the rules, which know the hill.) | Yes, on hilly streets, once falls run on Unity's physics |
| `render/bagClear.ts`, `shellOf` | A bag model with a triangle whose corners are all on one spot would give the bag no proper place to hang | Only if a bag has such a triangle; not checked |
| `render/aidScene.ts`, `start` | **Fixed in C#.** The med bag of first aid always stands at height 0, so on a hill it hangs in the air or sinks in | Yes, on hilly streets |
| `render/aidScene.ts`, `finish` | **Fixed in C#.** The dressing grows by about a tenth every time first aid is given, because its size is not put back after it was taped to a body | Only after many patients in one sitting |
