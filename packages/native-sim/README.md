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

B2 adds accumulated time and the 30 Hz tick to the probe. The same command
checks Node-generated binary64 vectors, mixed Next/Range/Pick streams, clock,
ordering and rounding. V8.cs adapts the fdlibm implementations in
https://github.com/nodejs/node/blob/v24.24.0/deps/v8/src/base/ieee754.cc
for Node 24.24.0 x64. Re-run on other versions before assuming bit parity.
Shared data is scoped to the math and input probe (Vec3 and recorded JSON).
JS collections support non-null scalar or identity keys. Sort assumes a
consistent comparator. Draw order is checked for the mixed streams, not yet for
unported game logic. Generated vectors and traces stay outside the repository.

B3 exercises native paths, collision candidates, walking, wall tests, line of
sight and crowd reactions against the traffic-stop level. The fixture records
the expanded geometry and door panels. It uses synthetic walker positions,
no vehicles and two recorded noise stimuli. Only perception rays are in scope.
Skeletal transforms, vehicle glass, post reactions, heights and vehicle RNG
draw counts are dependency inputs. Bodycam visibility, terrain and friend
pairing have no parity claim from this fixture.
