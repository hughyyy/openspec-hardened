#!/bin/sh
# Runs the dependency-free verification for the hardening changes.
set -eu
cd "$(dirname "$0")"
node --experimental-strip-types --experimental-loader ./ts-loader.mjs telemetry.test.mjs
node --experimental-strip-types --experimental-loader ./ts-loader.mjs installer.test.mjs
sh ../verify-local-install.sh
