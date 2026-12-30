# Native simulation experiment

Install the repo dependencies, Node with tsx and .NET 8. From here run
`sh test.sh traffic-stop 7 12` (call, seed, ticks). The printed temporary folder
retains the input tape, both full traces and native output. Reuse with
`TAPE=/absolute/path/inputs.json sh test.sh traffic-stop 7`. The tape controls length.

B1 compares two separate Node runs. C# reads the recorded tape and owns the seed,
tick sequence and direct player yaw. Node supplies every unported field, applies
the C# results and computes the actual stateHash on both sides. This checks the
comparison mechanism, not independent whole-game parity. Avoid calls that override
player look for this probe. State includes enumerable world data and explicit RNG
states, not external caches. The first difference uses recorded traversal order.
The test also requires detection of a field-only change, a hash change and truncation.
