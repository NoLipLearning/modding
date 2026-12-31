#!/bin/bash
# Poses the same people in the old game and in C#, and says where the joints differ. About 15 seconds.
set -e
cd "$(dirname "$0")/../../.."
OUT="$(mktemp -d)/old.jsonl"
export OUT PLACES="${PLACES:-{\"house\":[[0,0],[2.5,3]],\"hillside\":[[0,0],[-60,20]]\}}"
npx vitest run --config tools/unity/people/vitest.config.ts >&2
dotnet run --project tools/unity/people/people.csproj -- "$OUT" "$PWD"
