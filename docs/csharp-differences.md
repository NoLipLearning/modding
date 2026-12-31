# Where the C# game does something else on purpose

The old TypeScript is the reference: C# copies what it does, faults included. What is different anyway is listed here, one part
of the game at a time, with the reason.

## Sound (A3 and A4, `packages/unity/Assets/Scripts/Audio`)

| Different | Why | Can you hear it? |
| --- | --- | --- |
| No robot voice when a line has no recording. | That was the browser's own, for developers. Unity never had it, so today's Unity game murmurs there too. | No |
| The list of recordings is read once and not tried again. | In a browser the download can fail. In Unity the list is a file on the disk. | No |
| Recordings that finish loading in the same picture are used in the order they were asked for. | Today it depends on which one the computer happens to finish first, which would make two runs differ. | No |
| A mouth's shape is up to one picture (1/60 s) old, only while the rules are still TypeScript. | The answer comes back with the one call a picture makes to C#. Goes when the rules are C#. | No |
| The live caption of an ad on the car radio comes one picture later, for the same reason. | As above. | No |

Copied as they are, though they look like faults (for Eric to decide on later):

- Lips worked out from the text, when a line has no lip track: `*stage directions*` are split at commas and full stops before
  they are taken out, so part of one can move the lips.
- Lips from the text: digits make no movement ("10-4" is a closed mouth), and an accented letter splits a word in two.
- Which take somebody uses for a scream or a cry is fixed per person, but counted in the order the files happened to load, so
  it can be another take after a restart.
