#!/usr/bin/env bash
# Source on Ubuntu 24.04, on the native runner for each architecture.
set -euo pipefail
version=0.0.28
case $(uname -m) in
  x86_64) arch=x86_64; digest=6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b ;;
  aarch64) arch=arm64; digest=657610f36a2c0b04148a651f2f1308f58ef304e11f2991a4b7e0ad2207db1bce ;;
  *) exit 1 ;;
esac
sdk=$(mktemp -d)
url=https://github.com/anomalyco/blood/releases/download/v$version
curl --retry 3 -fsSL "$url/blood-$version-linux-$arch.tar.gz" -o "$sdk/sdk.tgz"
printf '%s  %s\n' "$digest" "$sdk/sdk.tgz" | sha256sum -c -
tar xzf "$sdk/sdk.tgz" -C "$sdk"
export PATH="$sdk:/usr/lib/llvm-18/bin:$PATH" BLOOD_CPU=generic BLOOD_TOOLCHAIN=local
export BLOOD_CC=/usr/bin/clang-18 BLOOD_CACHE_DIR="$HOME/.cache/blood"
mkdir -p -m 700 "$BLOOD_CACHE_DIR"
chmod 700 "$BLOOD_CACHE_DIR"
blood --version | awk -v version="$version" '{print; if ($2 != version) exit 1}'
# This library uses only the bundled standard library.
test ! -e package.lock
