# Installer provenance and review

Date: 2026-12-05. Target commit: `7413e4142d8e1639f03dd718f654b771cc2b874d`.

## What was fetched

Four URLs were fetched once, into `/tmp`, and compared byte-for-byte with the copies already in
this checkout.

| Source | SHA-256 | Bytes | Identical to |
|---|---|---|---|
| `https://raw.githubusercontent.com/Fission-AI/OpenSpec/main/scripts/binary/install.sh` | `e95c9059ac3fcdecaab379104eac9602505f2b55f2cab755776239e7a71c7aca` | 7156 | `scripts/binary/install.sh` |
| `https://raw.githubusercontent.com/Fission-AI/OpenSpec/main/scripts/binary/install.ps1` | `1f0e2670a1eeedb45fd6afa8efb866675b34547cda5e5b20c244e48533e61ee2` | 10118 | `scripts/binary/install.ps1` |
| `https://openspec.dev/cli/install.sh` | `e95c9059ac3fcdecaab379104eac9602505f2b55f2cab755776239e7a71c7aca` | 7156 | same as above |
| `https://openspec.dev/cli/install.ps1` | `1f0e2670a1eeedb45fd6afa8efb866675b34547cda5e5b20c244e48533e61ee2` | 10118 | same as above |

So the script served from `main` and from `openspec.dev` on this date is exactly the file in the
repository. The fork's baseline copy is therefore verified, not a guess.

## What `install.sh` does (POSIX)

1. Detects OS (`Linux`/`Darwin`) and CPU (`x86_64`/`arm64`), with a Rosetta check on macOS and a
   musl check on Linux.
2. Resolves the version: `OPENSPEC_VERSION` if set, else the newest release tag whose files are all
   attached (reads `releases.atom`, probes `SHA256SUMS`).
3. Downloads `SHA256SUMS` and the asset (`openspec-<os>-<arch>.tar.gz` or the bare binary) with
   `curl` or `wget`.
4. Verifies the asset's SHA-256 against `SHA256SUMS`, extracts the tarball when needed, `chmod 755`,
   runs the binary's `--version` once, then atomically moves it into the install directory.
5. Prints PATH advice. It never uses `sudo`, never edits shell profiles, and writes only under the
   install directory and a temp directory inside it.

## What `install.ps1` does (Windows)

Same flow with `Invoke-WebRequest`, `Get-FileHash`, `Expand-Archive`, and `Unblock-File`. One
additional side effect: it appends the install directory to the **current user's** `PATH` under
`HKCU\Environment` when missing. No elevation, no machine-wide change.

## Risks that remain in the upstream design

| Risk | Status in this fork |
|---|---|
| The script itself is fetched from a moving branch and executed unverified | **Removed.** The script is bundled in the package and run from disk. |
| Checksums come from the same origin as the payload | Still true for a local directory, but the directory is chosen by the user; there is no transport to tamper with. |
| Version resolution reads a remote feed | **Removed in local-only mode**; the asset directory is the source of truth. |
| Windows installer edits the user PATH | Kept (opt-in install), but it now runs the bundled script with local files. |
| Downloaded binary is executed once (`--version`) before install | Kept; it is the only way to prove the asset runs on this machine. The binary is checksum-verified first. |

## Fork changes to the scripts

- New `OPENSPEC_LOCAL_ONLY=1` mode, set by `openspec install`.
- In that mode `OPENSPEC_DOWNLOAD_URL` must be a directory (plain path or `file://`); every other
  scheme is refused.
- `download`/`fetch` use `cp`/`cat` instead of `curl`/`wget`; the release feed is never read.
- The script no longer needs to come from the network at all: `src/commands/install-standalone.ts`
  resolves `scripts/binary/install.{sh,ps1}` inside the package and runs it directly.
- `package.json`'s `files` now includes both scripts, so the published tarball carries them.

Verified with a dummy asset: local install succeeds, URL is refused, missing directory is refused,
and a bad checksum is refused (see `HARDENING/verify-local-install.sh` and `HARDENING/README.md`).
