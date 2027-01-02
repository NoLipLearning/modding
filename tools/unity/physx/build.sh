#!/bin/sh
# Builds PhysX (BSD, from the physx-sys crate) and the small door to it, once: about two and a half minutes the first time. Needs cargo and clang.
#   sh tools/unity/physx/build.sh    ->  ~/.cache/physx/liblimpx.so
set -e
here=$(cd "$(dirname "$0")" && pwd)
to=${PHYSX:-$HOME/.cache/physx}
v=physx-sys-0.11.1
mkdir -p "$to/b/src"
cd "$to"
[ -d $v ] || curl -sSfL https://static.crates.io/crates/physx-sys/$v.crate | tar xz
lib() { find b/target/release/build -name libphysx.a 2>/dev/null | head -1; }
if [ -z "$(lib)" ]; then
  printf '[package]\nname="b"\nversion="0.1.0"\nedition="2021"\n[lib]\ncrate-type=["staticlib"]\n[dependencies]\nphysx-sys={path="../%s"}\n' $v > b/Cargo.toml
  echo 'pub use physx_sys::*;' > b/src/lib.rs
  (cd b && CXX=clang++ cargo build --release -q)
fi
[ liblimpx.so -nt "$here/shim.cpp" ] || clang++ -std=c++14 -O2 -fPIC -shared -w -DNDEBUG -DPX_PHYSX_STATIC_LIB -DDISABLE_CUDA_PHYSX \
  -I$v/physx/physx/include "$here/shim.cpp" "$(lib)" -Wl,-z,defs -lpthread -ldl -lm -o liblimpx.so
echo "$to/liblimpx.so"
