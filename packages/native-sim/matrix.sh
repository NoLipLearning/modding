#!/bin/sh
set -eu
cd "$(dirname "$0")"
dotnet build Tests -c Release --nologo
root=$(mktemp -d)
echo "Trace directory $root"
for call in traffic-stop alley-prowler bake-sale free-refill bank-heist; do
 for seed in 1 7 11; do
  echo "$call $seed"
  dir="$root/$call-$seed"
  mkdir "$dir"
  node --import tsx record.mjs "$dir" "$call" "$seed" 30
  dotnet Tests/bin/Release/net8.0/Tests.dll "$dir" emit
  node --import tsx record.mjs "$dir" "$call" "$seed" 30
  dotnet Tests/bin/Release/net8.0/Tests.dll "$dir"
 done
done
