# The game rules in C#, and how they are checked

`packages/unity/Assets/Scripts/Rules` holds every rule of the game in C# (namespace `PaidLeave.Sim`):

| Folder | What | Made by |
| --- | --- | --- |
| `Shared`, `Sim`, `Director` | one C# file for each TypeScript file of that package | the converter |
| `Plumbing` | copying, shared interfaces and field lists of those classes | the converter |
| `Runtime` | lists, tables, JSON, dice, and sines and powers that give V8's exact numbers | by hand |

Until the switch, the TypeScript is the original. Change it there and convert again; the first three rows are written over each time.

```bash
node tools/unity/to-csharp/convert.mjs                                  # TypeScript to C#, about 15 seconds
node tools/unity/rules-check/compare.mjs bar-fight:7                    # one call in both, tick by tick
node tools/unity/rules-check/compare.mjs all --seeds 7                  # every call, about 2 minutes
node tools/unity/rules-check/compare.mjs shift/neighborhood:4 --ticks 19000
node tools/unity/rules-check/compare.mjs horde/bar-fight:3
node tools/unity/rules-check/compare.mjs bar-fight:5 --officers 2       # co-op
node tools/unity/rules-check/compare.mjs bar-fight:7 --speed            # how long a tick takes
node tools/unity/rules-check/compare.mjs all --seeds 7 --lines           # also which voice lines are read in ahead (Core/NextLines.cs)
node tools/unity/rules-check/compare.mjs catalog                        # content/ as both read it
```

It needs the .NET 8 SDK. Where the two part, it prints the tick and the first fields that differ. After the switch the converter is done with, and the C# is what people change.

## Good to know

- `Content.Read` must be set to something that gives the text of a file in `content/` before anything else is used.
- C# has one kind of nothing where TypeScript has two. Where the rules tell them apart: letting go of a prop or a face is `""`, looking straight ahead is `StageRules.STRAIGHT_AHEAD`, and "looked up, found none" is a field that ends in `Known`.
- `patches.mjs` says a few lines of the TypeScript another way before converting. A patch that no longer fits stops the converter.
- The classes are read and written by field name; `link.xml` keeps the player build from stripping them.
- `V8.Pow` has the same misplaced bracket as V8. It looks wrong and is right: every number of the old game was made with it.
