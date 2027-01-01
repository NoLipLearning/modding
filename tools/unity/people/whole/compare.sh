#!/bin/bash
# Dresses, poses, shoots and restyles whole people in the old game and in C# (People/Person.cs), and says where they differ. About a minute.
set -e
cd "$(dirname "$0")/../../../.."
export OUT="$(mktemp -d)/old.jsonl"
npx vitest run --config tools/unity/people/whole/vitest.config.ts >&2
mkdir -p tools/unity/replay/lib/obj; node tools/unity/replay/names.mjs
dotnet run --project tools/unity/people/whole/whole.csproj -- "$OUT"
