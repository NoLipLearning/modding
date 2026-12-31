# Native simulation experiment

## Job 2 comparison

From the repo root, with npm dependencies installed, Node 22+, Python 3.10+, Git, tar and .NET 8 available, run

```sh
python packages/native-sim/compare.py traffic-stop 7 inputs.json artifact/check-7
```

Use the recorded inputs.json from a native-sim trace. The JSON object must have
the same call and integer seed plus a nonempty inputs array of single-player
frames with numeric yaw. Use the random driver mode supported by the recorder.
The output folder must be new. The command never generates substitute inputs.
It stages the rules, shared code, content and recorder from the frozen Job 1
commit of `reference/typescript`. If Git lacks the object, an export is accepted
only when the same files pass the pinned digest. Fetch the reference if needed.

Open report.html or consume report.json. Exit 0 means no hybrid differences,
1 means a difference and 2 means an invalid or failed run. Tick 0 is the initial
world. The checker compares the complete serialized state in traversal order,
including RNG state, then stateHash. The first difference includes the tick,
field and expected and observed values or a structural mismatch. Traces are
temporary and can be large. The report identifies the input bytes by SHA-256.

Process wall time includes launch and file I/O. Peak bytes measure each process
separately. The native probe does much less work than the full Node run.
Do not infer a game speedup or add memory peaks together. Node supplies all
unported fields and both hashes. Full native RNG call order is still unverified.

### Paired pictures

Install Pillow for PNG validation. Add `--captures path/to/pair.json` to include existing PNGs beside each other.
The manifest contains two objects named `reference` and `candidate`. Each needs
`file` (relative to the manifest), `call`, `seed`, `inputSha256` (from the tape),
`tick` and `camera` (the recorded camera identity and pose). Both sets of metadata
must agree and refer to this run. The tool checks the supplied metadata and
copies the images. It cannot validate how they were filmed. Inspect shape,
position, size and timing in Unity before switching defaults.

Run `python packages/native-sim/test_compare.py` for the report regression tests.
They record the real QA bot and check a clean run, input guards, overwrite
protection and the first of two deliberately changed candidate yaw values.
The older commands below are individual experiment checks against a checkout.
Use compare.py for frozen comparisons.

## Earlier experiment checks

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

## B4 verification

Run `sh test.sh bank-heist 11 30` from this directory for the combined suite,
`sh matrix.sh` for all 15 full traces and `sh benchmark.sh` for live pedestrian
timing. Requires .NET 8 and Node with the repo dependencies installed. Results
below use Node 24.24.0 and .NET 8.0.15 on Linux x64.

The B4 candidate also initializes the driver, extra suspects and civilian
brains from the seed and recorded identity, temperament, personality and behavior.
It substitutes traits and RNG state before the first step. Other NPC systems
are differential tests alongside this trace. The production game never loads
this library.

| Test | Result |
| --- | --- |
| traffic-stop, alley-prowler, bake-sale, free-refill and bank-heist, seeds 1, 7, 11 | 450 hybrid ticks plus 15 initial states, zero observed field or hash differences |
| Target and nearest suspect on separately recorded idle inputs | 450 ticks including 90 with multiple suspects |
| Personality, driver and civilian traits, temperament, multi-suspect targeting | 1,000 synthetic seeds |
| Civilian orders and helper selection | 105 orders and 100 helper cases |
| Neighborhood paths | 20 routes and 70 destination links |
| Native walker decisions compared to Node | 4 seeds including 23, 600 ticks each, 5 walkers, 12,000 walker updates |
| Spatial tests and crowd reactions | 64 queries, 1,080 crowd ticks |
| Numeric tests | 700,000 matching binary64 results, 300,000 mixed draws, 100,000 clock steps |

### Performance

Seven timed passes after warm-up, each with 20 seeds, 600 ticks and five walkers.
Both checksums were 469772.1056544266. This benchmark uses the same recorded
route destinations. It excludes file generation and trace comparisons.

| Runtime | Median for 60,000 walker updates | Peak process RSS |
| --- | ---: | ---: |
| Node | 63.25 ms | 223.3 MiB |
| .NET | 81.34 ms | 43.2 MiB |

The process peaks include runtime and module loading. Node loads the TS catalog,
whereas .NET reads the fixture. These are not incremental memory costs or Unity
measurements. Timing varied across runs. The C# walker loop was slower on both
post-recovery runs. No optimization pass was attempted.

### Remaining boundaries

- The full trace still steps Node on both sides. C# independently owns only the
  seed, clock, direct yaw and initial cast brains there. The world comparison
  cannot establish independently simulated C# game parity.
- B3/B4 compare selected outputs using recorded dependencies. Vehicle reactions,
  glass, terrain queries, skeletons, scene and speech behavior, special actions
  and post reactions still need external inputs. Complete live suspect and
  civilian update loops and game-wide RNG order have not been validated.
  Bodycam occlusion, hills, friend reactions under noise and unusual keyed
  collections lack exhaustive coverage. No native combat, dialogue or game hookup.
- Preserve two surprising details of the original. Life saves its RNG before
  drawing chat and goal cooldowns. Personality saves it before drawing a hook.
  Both allow later draws to reuse values. No original behavior was corrected.
- The first two-argument hypot port missed 143 vectors. Fixing its summation
  order brought the tested differences to zero. A missing door-state fixture
  failed during development and was replaced with recorded panels. The initial
  CI lint jobs rejected implicit Node globals. The corrected scripts pass
  targeted ESLint. Unity, browser and repository-wide QA were not run locally.
