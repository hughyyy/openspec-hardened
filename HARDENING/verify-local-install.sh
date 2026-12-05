#!/bin/sh
# Proves the hardened install path without touching the network:
#   1. a local asset directory installs,
#   2. a URL is refused,
#   3. a missing directory is refused,
#   4. a bad checksum is refused.
# Run from anywhere: sh HARDENING/verify-local-install.sh
set -eu

ROOT=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

mkdir -p "$WORK/assets" "$WORK/bin"
cat > "$WORK/assets/openspec-linux-x64" <<'EOF'
#!/bin/sh
echo "2.3.0-hardened"
EOF
chmod +x "$WORK/assets/openspec-linux-x64"
( cd "$WORK/assets" && sha256sum openspec-linux-x64 > SHA256SUMS )

pass() { printf 'PASS %s\n' "$1"; }
fail() { printf 'FAIL %s\n' "$1" >&2; exit 1; }

# 1. Local install succeeds and the installed file runs.
OPENSPEC_LOCAL_ONLY=1 OPENSPEC_DOWNLOAD_URL="$WORK/assets" \
  OPENSPEC_INSTALL_DIR="$WORK/bin" sh "$ROOT/scripts/binary/install.sh" >"$WORK/out" 2>&1 ||
  { cat "$WORK/out" >&2; fail "local install"; }
[ "$("$WORK/bin/openspec" --version)" = "2.3.0-hardened" ] || fail "installed binary"
pass "local install"

# 2. A network source is refused.
if OPENSPEC_LOCAL_ONLY=1 OPENSPEC_DOWNLOAD_URL="https://example.com/x" \
  OPENSPEC_INSTALL_DIR="$WORK/bin2" sh "$ROOT/scripts/binary/install.sh" >"$WORK/out2" 2>&1; then
  fail "URL was accepted"
fi
grep -q "filesystem path" "$WORK/out2" || { cat "$WORK/out2" >&2; fail "URL refusal message"; }
pass "URL refused"

# 3. A missing directory is refused.
if OPENSPEC_LOCAL_ONLY=1 OPENSPEC_DOWNLOAD_URL="$WORK/nope" \
  OPENSPEC_INSTALL_DIR="$WORK/bin3" sh "$ROOT/scripts/binary/install.sh" >"$WORK/out3" 2>&1; then
  fail "missing directory was accepted"
fi
grep -q "not a directory" "$WORK/out3" || { cat "$WORK/out3" >&2; fail "missing-dir message"; }
pass "missing directory refused"

# 4. A checksum mismatch is refused.
printf 'deadbeef  openspec-linux-x64\n' > "$WORK/assets/SHA256SUMS"
if OPENSPEC_LOCAL_ONLY=1 OPENSPEC_DOWNLOAD_URL="$WORK/assets" \
  OPENSPEC_INSTALL_DIR="$WORK/bin4" sh "$ROOT/scripts/binary/install.sh" >"$WORK/out4" 2>&1; then
  fail "bad checksum was accepted"
fi
grep -q "checksum mismatch" "$WORK/out4" || { cat "$WORK/out4" >&2; fail "checksum message"; }
pass "checksum mismatch refused"
