#!/bin/sh
# sh check.sh            every part
# sh check.sh frames     one part
set -eu
cd "$(dirname "$0")"
mkdir -p ../../../artifact/replay
node names.mjs
dotnet build Check.csproj -c Release --nologo -v q -clp:ErrorsOnly
bad=0
if [ $# -gt 0 ]; then parts="$*"; else parts=$(cd parts && ls *.mjs | sed 's/\.mjs$//'); fi
for p in $parts; do
  f=../../../artifact/replay/$p.ndjson
  node --import tsx "parts/$p.mjs" "$f" && dotnet bin/Release/net8.0/Check.dll "$p" "$f" || bad=1
done
exit $bad
