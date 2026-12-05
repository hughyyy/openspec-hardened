# Stream 1 — network gates: offline switch, update check, self-upgrade, feedback

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge. Other workers are editing other
files in this same worktree; ignore their changes.

## Target (sole-writer files)

- `src/core/offline.ts` (new)
- `src/core/version-check.ts`
- `src/commands/feedback.ts`
- `src/cli/index.ts` (only the `update`, `version`, and `feedback` action wiring)
- `test/core/version-check.test.ts`
- `test/commands/feedback.test.ts`
- `HARDENING/STREAM-net-gates.md` (your report)

**Non-goals:** `src/telemetry/**`, `src/commands/install-standalone.ts`, `package.json`, `README.md`,
`SECURITY.md`, `docs-lab/**`, any file owned by another stream. Do not rename package exports other
streams use. Do not edit `HARDENING/OPTIONS.md`.

## Change

### 1. `src/core/offline.ts` (new)

```ts
export function isOffline(env: NodeJS.ProcessEnv = process.env): boolean
```

True when `OPENSPEC_OFFLINE` is set to anything except an explicit off-value (`''`, `0`, `false`,
`no`, `off`, case-insensitive, trimmed). Unset means online. Fail safe: unknown values mean offline.

### 2. `src/core/version-check.ts`

- `isCheckEnabled(requested)` must return **false for every passive check**. Keep
  `OPENSPEC_NO_UPDATE_CHECK` and `NODE_ENV=test` as hard gates. `requested === true`
  (`openspec version --check`) still runs, unless `isOffline()` is true.
- `isOffline()` must also disable the standalone release-feed path and any upgrade offer.
- **Remove self-upgrade execution.** Delete `runGlobalUpgrade`, `offerCliUpgrade`, and the
  spawn-of-npm path (grep `spawn('npm'`). `openspec update` must never execute a package manager.
  Keep printing the manual command (`displayUpgradeCommand` / `displayCliUpdateNote`) where useful.
  Remove now-dead helpers and the lazy `cross-spawn` loader if nothing else uses it. Prefer a clean
  cutover over leaving unused exports.
- `getAvailableCliUpdate()` may stay as the compatibility surface, but with passive checks disabled
  it returns null. Keep `checkForCliUpdate({ requested: true })` working.

### 3. `src/commands/feedback.ts`

- Remove every `execFileSync('gh', …)`, `where`/`which gh`, and `gh auth status` call.
- `openspec feedback <message>` must print the prefilled GitHub issue URL built by the existing
  `params` logic and exit 0. No subprocess, no auth check, no repository content.
- `isOffline()` does not change this: printing a URL is local. Keep it.

### 4. `src/cli/index.ts`

- `openspec update`: remove the upgrade offer path (`offerCliUpgrade`, `rerunUpdateWithUpgradedCli`,
  `shouldOfferUpgrade`, `canSelfUpgrade` if now unused). Update the command to refresh files and
  print the manual upgrade command when a newer version is already known (it will not be, since the
  passive check is off). Keep `--dry-run`/`--json` behavior intact.
- `version --check` must still call `checkForCliUpdate({ requested: true })`.
- `feedback` wiring unchanged apart from the implementation.

### 5. Tests

Update `test/core/version-check.test.ts` and `test/commands/feedback.test.ts`:

- Passive checks are disabled by default; only `requested: true` reaches the registry, and
  `OPENSPEC_OFFLINE=1` blocks even that.
- No `npm install` is ever spawned; `openspec update` prints a command instead.
- `feedback` prints a `github.com/.../issues/new?...` URL and runs no subprocess.
- Delete tests that assert removed behavior; do not leave skipped tests for dead code.

## Acceptance

- `grep -rn "spawn('npm'\|execFileSync('gh'\|where.*gh\|which.*gh" src` → no hits.
- `grep -rn "runGlobalUpgrade\|offerCliUpgrade" src test` → no hits.
- `node --check` passes for every edited `.ts` file.
- `HARDENING/STREAM-net-gates.md` lists: files changed, exact behavior matrix, tests changed, any
  doc deltas the orchestrator must apply, and what you could not verify (no dependency install).
- Do **not** run `pnpm install`, `pnpm test`, or `pnpm build`.

# Routing & plumbing

- Tier: high
- Primary: `openrouter/deepseek/deepseek-v4.1-flash-1017`
- Fallback: `huggingface/deepseek-ai/DeepSeek-V4.1-Flash-1017`
- Thinking: max
- Role: generate
- Estimated cost: 25–40k input / 8–12k output, 10–20 min
- Why this tier: removing an upgrade execution path and changing privacy gates requires judgement
  across a 1,700-line test file and several call sites.
- Outputs: code edits above + `HARDENING/STREAM-net-gates.md`
