# Stream 2 — exact runtime pins + CI guard + SBOM

Repo: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened` (branch `hardened`).
Scope: `package.json` (`dependencies`, `scripts`), `scripts/check-runtime-pins.mjs` (new),
`.github/workflows/ci.yml` (one new job), this report. Nothing committed; other streams' file
changes were left untouched.

## Pins applied

Every `dependencies` spec was verified against `pnpm-lock.yaml` (importer `specifier` → `version`
and the lockfile `name@version:` package keys) and pinned to the exact resolved version:

| package          | pinned |
| ---------------- | ------ |
| @inquirer/core   | 12.1.1 |
| @inquirer/prompts| 8.5.2  |
| brace-expansion  | 5.0.13 |
| chalk            | 6.0.1  |
| commander        | 14.0.3 |
| cross-spawn      | 7.1.2  |
| diff             | 9.0.0  |
| ora              | 9.4.1  |
| picomatch        | 4.0.7  |
| skills           | 1.9.0  |
| tinyglobby       | 0.2.17 |
| yaml             | 2.9.1  |
| zod              | 4.6.7  |

**Deviation from the prompt's expected list:** the brief said `zod 4.4.3`, but the lockfile resolves
`zod: ^4.4.3` → `4.6.7` (importer block and `zod@4.6.7:` key). The prompt said to verify against the
lockfile rather than trust the list, so zod is pinned to **4.6.7**.

`@inquirer/*` defaults come in as `@inquirer/core@12.1.1(@types/…)` / `@inquirer/prompts@8.5.2(…)`
— peer-suffixed keys, still the intended resolved versions.

## Guard: `scripts/check-runtime-pins.mjs`

- Reads `package.json`; fails (exit 1) if there is no non-empty `dependencies` object.
- Fails if any dependency spec is not an exact `x.y.z`: rejects `^`, `~`, `>`, `<`, `*`, `latest`,
  URLs, `workspace:`, and prereleases.
- Reads `pnpm-lock.yaml`; fails if any pinned `name@version` pair does not appear as a lockfile
  package key.
- Exit 0 on success. No external dependencies (only `node:fs`, `node:url`, `node:path`), so it runs
  without an install.
- Script added: `"check:pins": "node scripts/check-runtime-pins.mjs"`.

Verified behavior:
- Happy path on the pinned `package.json` → exit 0.
- Temporarily setting `chalk` to `^6.0.1` → exit 1 with a clear message; reverted to `6.0.1` → exit 0.

Also verified `node -e "JSON.parse(require('./package.json'))"` parses cleanly, and
`grep -nE '"[~^]|latest' package.json` reports nothing under `dependencies` (the only matches are in
`devDependencies`, a designated non-goal).

## CI job

Added a single job **`pins`** (`name: Runtime deps pinned`, ubuntu-latest, 5 min) to
`.github/workflows/ci.yml`. Existing jobs untouched. Steps reuse the file's existing SHA-pinned
actions with matching versions:

- `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1`
- `pnpm/action-setup@73e46992e05b19abd31f2f3c20e0e7370d762115 # v6.1.1`
- `actions/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1 # v7.1.0` (node `22.20.0`, `cache: pnpm`)
- `run: node scripts/check-runtime-pins.mjs`

No floating action tags introduced. The job needs no `pnpm install` (the guard only reads
`package.json` and `pnpm-lock.yaml`), so it stays fast.

YAML validation: PyYAML is **not installed** (no `python3 -m pip` available), so the prompt's
fallback applied. The file was validated with `npx -y js-yaml`, which parsed it fully; the `pins`
job appears with all four steps and the expected SHA-pinned `uses:` values and `run:` step. Action
version comments (`# v7.0.1` etc.) are preserved in the file.

## SBOM outcome

**Not added.** The repo pins `pnpm` at `10.34.5` (`packageManager`, and the installed version),
and `pnpm sbom` is **not available** in that version — verified directly:

```
$ pnpm sbom --help
ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL  Command "sbom" not found
$ pnpm help sbom
... No results for "sbom"
```

The prompt forbids `pnpm sbom … || true` and says to leave a precise note rather than add a broken
script, so no `"sbom"` script and no SBOM CI step were added. Adding SBOM requires an upgrade to a
pnpm release that ships the `sbom` command (e.g. a later 10.x), which is out of scope for this
stream (would touch `packageManager` and the lockfile).

## Acceptance status

- `grep -nE '"[~^]|latest' package.json` → nothing under `dependencies` ✓
- `node scripts/check-runtime-pins.mjs` → exit 0 on pinned file; exit 1 with a caret temporarily
  introduced, restored to 0 after revert ✓
- `.github/workflows/ci.yml` → parses as YAML (via `npx js-yaml`; PyYAML unavailable) ✓
- SBOM → not added, reason documented above ✓