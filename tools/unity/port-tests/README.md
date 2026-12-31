# Visual port checks

Run from this directory after npm install at the root, with Node 22+ and .NET 8.
Use a shell with binary pipes such as Bash. These checks use the reference/typescript
file hashes and stop on changed inputs. Keep generated streams out of Git.

```sh
set -o pipefail
dotnet build Port.csproj -c Release && node --import tsx water.mjs | dotnet bin/Release/net8.0/Port.dll
```

A1 compares water, surface and lens buffers over three seeds. The wall, sloped
floor, push, pooled lens slots and large delta exercise the reference behavior.
Timing excludes trace transfer. Peak memory includes runtime and test overhead.
The Unity renderer still uses its existing paths. Do not enable a new default
until live, replay and paired camera checks pass in the Editor.
