#!/bin/sh
set -eu
cd "$(dirname "$0")"
file=$(mktemp)
trap 'rm -f "$file"' EXIT
dotnet build Tests -c Release --nologo
node --import tsx brains.mjs "$file" bench
dotnet Tests/bin/Release/net8.0/Tests.dll bench "$file"
