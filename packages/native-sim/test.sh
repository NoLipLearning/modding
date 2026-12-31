#!/bin/sh
set -eu
cd "$(dirname "$0")"
dir=$(mktemp -d)
echo "Trace directory $dir"
if [ -n "${TAPE:-}" ]; then cp "$TAPE" "$dir/inputs.json"; fi
dotnet build Tests -c Release --nologo
node --import tsx brains.mjs "$dir/brains.json"
dotnet Tests/bin/Release/net8.0/Tests.dll brains "$dir/brains.json"
node --import tsx spatial.mjs "$dir/space.json"
dotnet Tests/bin/Release/net8.0/Tests.dll spatial "$dir/space.json"
node --import tsx vectors.mjs "$dir/vectors"
dotnet Tests/bin/Release/net8.0/Tests.dll vectors "$dir/vectors"
node --import tsx record.mjs "$dir" "$@"
dotnet Tests/bin/Release/net8.0/Tests.dll "$dir" emit
node --import tsx record.mjs "$dir" "$@"
dotnet Tests/bin/Release/net8.0/Tests.dll "$dir"
