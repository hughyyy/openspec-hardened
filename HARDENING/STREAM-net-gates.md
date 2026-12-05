# Stream 1 — network gates (offline switch, update check, self-upgrade, feedback)

Branch `hardened`. No commit, checkout, reset, or merge performed. Other streams' working-tree
changes were left alone.

## Files changed

| File | Change |
|---|---|
| `src/core/offline.ts` | **New.** `isOffline(env)` reads `OPENSPEC_OFFLINE`; only explicit off-values re-enable the network. |
| `src/core/version-check.ts` | Passive checks disabled; `OPENSPEC_OFFLINE` gate added; self-upgrade execution deleted with its dead helpers. |
| `src/commands/feedback.ts` | `gh` discovery/auth/submission removed; prints the prefilled issue URL from the existing form-param logic. |
| `src/cli/index.ts` | `update` offer path removed; `version` JSON keeps `canSelfUpgrade` as a constant `false`; `feedback` wiring unchanged. |
| `test/core/version-check.test.ts` | Rewritten gate expectations; offer/rerun/probe tests deleted; install-layout and registry tests retained. |
| `test/commands/feedback.test.ts` | Rewritten for URL-only, no-subprocess behavior (623 → 161 lines). |

Deleted from `src/core/version-check.ts` (now unused): `runGlobalUpgrade`, `offerCliUpgrade`,
`shouldOfferUpgrade`, `canSelfUpgrade`, `rerunUpdateWithUpgradedCli`, `upgradedBinPath`,
`readCliVersion`, `displayUpgradeCommand`, `UpgradeOutcome`, `isPromptCancellation`,
`isDefaultRegistry`, the lazy `cross-spawn` loader, and `VERSION_PROBE_TIMEOUT_MS`.
`displayCliUpdateNote` and `buildCliUpdateLines` remain (manual advice only); their unused
`withCommand` option was removed. Nothing under `src` spawns npm or `gh` now.

## Behavior matrix

`isOffline()` parsing (`OPENSPEC_OFFLINE`), trimmed and case-insensitive:

| Value | Offline? |
|---|---|
| unset | no |
| `''`, `0`, `false`, `no`, `off` | no |
| anything else (`1`, `true`, `yes`, `on`, `maybe`, `air-gapped`) | **yes** (fail safe) |

Version check:

| Environment / call | Passive (`openspec update`, plain `openspec version`, `getAvailableCliUpdate()`) | Explicit (`openspec version --check` → `checkForCliUpdate({requested:true})`) |
|---|---|---|
| Default | `disabled`, **0 requests** | registry request |
| `OPENSPEC_OFFLINE` on | `disabled`, 0 requests | `disabled`, **0 requests** |
| `OPENSPEC_NO_UPDATE_CHECK` set (any value) | `disabled`, 0 requests | `disabled`, 0 requests |
| `NODE_ENV=test` | `disabled`, 0 requests | `disabled`, 0 requests |
| `CI=true` / `DO_NOT_TRACK=1` / `OPENSPEC_TELEMETRY=0` | `disabled`, 0 requests | request (still runs) |
| `npm_config_registry` rejected (non-HTTPS) | `disabled`, 0 requests | `disabled`, 0 requests |
| Standalone binary marked | `disabled`, 0 requests | GitHub release-feed request, unless offline |

- `getAvailableCliUpdate()` stays exported as the compatibility surface; it calls the passive path,
  so it now always resolves `null`.
- No code path executes a package manager. `openspec update` refreshes files and, if a newer version
  were already known, prints the manual command via `displayCliUpdateNote`; with passive checks off
  it is null in practice.
- `version --check --json` keeps its schema. `canSelfUpgrade` remains in the object but is always
  `false` (no execution path); `command` is still the printed package-manager command.
- Standalone feed selection is unchanged, but it is unreachable passively and unreachable with
  `OPENSPEC_OFFLINE` on.

Feedback:

| Environment | Behavior |
|---|---|
| Any (including `OPENSPEC_OFFLINE=1`) | Prints `https://github.com/Fission-AI/OpenSpec/issues/new?…`, exits 0 |
| `gh` missing / unauthenticated / installed | Same output — no probe, no subprocess, no network, no repo read |

The URL keeps the existing `params` logic: `template=bug_report.yml`, shortened title,
`what_happened` (message + `--body`), `version`, `environment` (platform + Node). Form ids not
answerable by the CLI (`repro`, `body`) stay unset.

## Tests changed

`test/core/version-check.test.ts`:

- Added `isOffline` unit cases: unset, all off-values trimmed/case-insensitive, unknown values fail
  safe.
- Passive path: `disabled` + zero requests; stays off with `CI=false`, `DO_NOT_TRACK=0`,
  `OPENSPEC_TELEMETRY=1`.
- Explicit path: available/current/offline, dist-tag endpoint and Accept header, redirect policy,
  TLS-leaving redirect refusal, redirect loop, 500/non-JSON/non-SemVer responses, budget teardown,
  stalled body, rejected registry.
- `OPENSPEC_OFFLINE`: blocks explicit requests for `1`/`true`/`yes`/`on`/unknown; every explicit
  off-value lets the request through; hard gates (`OPENSPEC_NO_UPDATE_CHECK`, `NODE_ENV=test`)
  still block; explicit check still runs in CI with telemetry off.
- Standalone: all feed tests now pass `{requested:true}`; added zero-request tests for
  `OPENSPEC_OFFLINE=1` and for the passive path.
- Child-process tests (`unroutable registry`, CLI `version --check --json`) call the explicit path
  and unset `OPENSPEC_OFFLINE`.
- Deleted tests asserting removed behavior: upgrade offers, prompt decline/Ctrl-C/failure,
  binary-version probes, upgraded-CLI rerun, `upgradedBinPath`, `canSelfUpgrade` /
  `shouldOfferUpgrade` assertions (including from retained Homebrew/Nix/volta/source tests).
- Retained unchanged: install classification, npm/Homebrew/Nix layout detection, project-local /
  ephemeral detection, `buildCliUpdateLines` / `buildUpgradeCommandLines` output, registry URL
  selection, `buildVersionReportLines`.

`test/commands/feedback.test.ts`:

- Asserts one `github.com/Fission-AI/OpenSpec/issues/new?…` URL is printed and `process.exit` is not
  called.
- `child_process` is mocked as a tripwire: zero `execFileSync` calls.
- URL param coverage (template/title/what_happened/version/environment, no repro/body), form-id
  match against `.github/ISSUE_TEMPLATE/bug_report.yml`, whitespace preservation, long-title
  shortening, grapheme safety, exact boundary, quotes, offline still prints, stderr empty.
- Removed all gh availability/auth/submission/fallback/exit-code tests.

## Verification performed

| Check | Result |
|---|---|
| `grep -rn "spawn('npm'\|execFileSync('gh'\|where.*gh\|which.*gh" src` | No hits (exit 1) |
| `grep -rn "runGlobalUpgrade\|offerCliUpgrade" src test` | No hits (exit 1) |
| `node --check` on every edited `.ts` | **PASS 6/6**, via `module.stripTypeScriptTypes(..., {mode:'strip'})` → temp `.mjs` → `node --check` (Node 24.21 `--check` cannot parse TypeScript directly; the flag alone fails on any type annotation) |
| Offline module smoke (repo TS loader) | 14/14 PASS |
| Version gate smoke: passive disabled/0 requests, explicit request reaches local registry, `OPENSPEC_OFFLINE=1` blocks with 0 requests, `OPENSPEC_NO_UPDATE_CHECK` blocks, compatibility surface null | 7/7 PASS |
| Feedback smoke via `FeedbackCommand.execute` with `OPENSPEC_OFFLINE=1` | URL + all params correct, exit normally (7/7 assertions) |

Smoke harness: `node --experimental-strip-types --experimental-loader HARDENING/verify/ts-loader.mjs`
(loads the real `src` modules, stubs `chalk`). Temporary scripts were kept out of the repo.

## Not verified

- `pnpm test`, `pnpm build`, `tsc` type-check: forbidden by the prompt, and `node_modules`/`dist`
  are absent. The Vitest suites were not executed; the `dist/`-based child-process tests and the
  full type surface are therefore unverified.
- No dependency install was run, so no lint/format pass.
- Cross-platform (Windows `.cmd`) behavior was not exercised.

## Doc deltas the orchestrator must apply

1. `SECURITY.md`
   - "Running other programs": remove `which gh` / `gh auth status`; `feedback` now spawns nothing.
   - "Installing software": remove the self-upgrade paragraph; the CLI only prints the manual
     command and never runs `npm install -g`.
   - "Network": passive `openspec update` check is gone; only explicit `version --check` requests.
     Update the skip list: `CI`, `DO_NOT_TRACK`, `OPENSPEC_TELEMETRY` no longer gate an explicit
     check; `OPENSPEC_NO_UPDATE_CHECK`, `NODE_ENV=test`, and `OPENSPEC_OFFLINE` do.
2. `HARDENING/README.md`
   - "Deliberately not changed yet": remove OS-003, OS-009, OS-010.
   - "Usage notes": replace "`openspec update` still performs the upstream npm version check" with
     the new rule (no passive check; `version --check` only; `OPENSPEC_OFFLINE=1` master switch).
3. `docs-lab/reference/cli.md`
   - `openspec update` (~line 162): no upgrade offer; manual command only if a version is already
     known.
   - `openspec version` status table: `disabled` also covers passive calls and `OPENSPEC_OFFLINE`;
     `canSelfUpgrade` is always `false`; remove the claim that `update` performs a background check;
     state that `DO_NOT_TRACK`/`OPENSPEC_TELEMETRY=0`/`CI` do not suppress `--check`.
   - `openspec feedback`: rewrite for URL-only output; no `gh`, no formatted-feedback block, no
     gh-derived exit codes; `--body` goes into the form's `what_happened`.
   - Config-unparseable note (~line 394): no background check remains; only `--check` is affected
     by `OPENSPEC_NO_UPDATE_CHECK`/`OPENSPEC_OFFLINE`.
4. `docs-lab/reference/configuration/environment-variables.md`
   - `DO_NOT_TRACK`: drop "also suppresses the update check" (it no longer gates `--check`).
   - `OPENSPEC_NO_UPDATE_CHECK`: it now also blocks explicit `version --check`, not a passive
     update-time request.
5. `docs-lab/help/upgrade-to-2.md` (~line 149): remove "When `openspec update` offers to upgrade the
   CLI, decline."
6. Legacy `docs/cli.md` (non-primary, upstream mirror) still describes the update-time check and
   `gh` feedback; leave or mark legacy per OS-008.

## Notes for integration

- `src/cli/index.ts` still emits `canSelfUpgrade: false` in `version --json` to keep the schema and
  `test/cli-e2e/basic.test.ts` (another stream's file) passing. Do not delete the field without
  updating that e2e test.
- `getCliUpdateCommand()`/`buildUpgradeCommandLines()` remain pure advice; no caller executes them.
- `OPENSPEC_OFFLINE` is not yet applied to telemetry or `install-standalone.ts`; those are outside
  this stream's sole-writer set and remain for the owning stream.
