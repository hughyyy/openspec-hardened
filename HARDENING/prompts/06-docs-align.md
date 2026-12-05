# Stream 6 — align docs with the hardened behavior

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge.

## Target (sole-writer files)

- `SECURITY.md`
- `README.md` (only the telemetry/master-switch and status lines; preserve existing opt-in text)
- `docs-lab/reference/cli.md`
- `docs-lab/reference/configuration/environment-variables.md`
- `docs-lab/help/upgrade-to-2.md`
- `docs-lab/customize/project-config.md`
- `docs-lab/multi-repo/stores.md`
- `HARDENING/README.md`
- `HARDENING/OPTIONS.md`
- `src/core/templates/workflows/*.ts` (comment/label text only; no logic changes)
- `HARDENING/STREAM-docs-align.md` (report)

**Non-goals:** no source logic, no package.json, no tests, no `HARDENING/STATUS.md`, no other
worker's report.

## Changes required (source: worker reports in `HARDENING/STREAM-*.md`)

### `SECURITY.md`

- "Running other programs": `feedback` no longer runs `which gh` or `gh auth status`; it prints a
  URL. Every remaining subprocess is listed with its fixed literal/argv.
- "Installing software": `openspec update` never runs `npm install -g`; it only prints the command.
  `openspec install` uses the bundled installer against local release files.
- "Network": passive update checks are gone. Only an explicit `openspec version --check` requests
  the registry; `OPENSPEC_OFFLINE`, `OPENSPEC_NO_UPDATE_CHECK`, and `NODE_ENV=test` block it.
  `DO_NOT_TRACK`/`OPENSPEC_TELEMETRY`/`CI` do not gate an explicit check.
- Threat model: add the OS-007 boundary — repository `context`, `rules`, schema templates,
  referenced-store summaries/fixes, and lifecycle instructions are data, not executable
  instructions; a cloned repo can still direct an agent through them.

### `README.md`

- Keep the opt-in and master-switch text.
- If it mentions update checks or `feedback`, correct them.
- Do not restate the whole audit.

### `docs-lab/reference/cli.md`

- `openspec update`: no upgrade offer, no passive check; manual command only, never executed.
- `openspec version`: passive calls are `disabled`; `--check` is the only request; `canSelfUpgrade`
  is always `false`; `OPENSPEC_OFFLINE` blocks; CI/DNT/telemetry do not suppress `--check`.
- `openspec feedback`: URL-only; no `gh`, no formatted body, no gh exit codes; `--body` goes into
  `what_happened`.
- `openspec instructions` examples: show the `<untrusted_repo_content source="…">` wrapper and the
  warning line for context, rules, template, referenced stores, and lifecycle. Add `templateSource`
  to the artifact JSON field list.
- Config-unparseable note: no background check remains.

### `docs-lab/reference/configuration/environment-variables.md`

- `DO_NOT_TRACK`: drop the claim that it suppresses the update check.
- `OPENSPEC_NO_UPDATE_CHECK`: it now blocks even explicit `version --check`.
- Keep the existing `OPENSPEC_OFFLINE` section.

### `docs-lab/help/upgrade-to-2.md`

- Remove the sentence about declining an `openspec update` upgrade offer.

### `docs-lab/customize/project-config.md`

- The annotated `tasks.md` example: nest `<project_context>` and `<rules>` inside the wrapper.

### `docs-lab/multi-repo/stores.md`

- The `<referenced_stores>` example: nest it inside
  `<untrusted_repo_content source="referenced_store:<id>">` with the warning line.

### Generated workflow templates

`src/core/templates/workflows/*.ts`: wherever they say not to copy `<context>`, `<rules>`, or
`<project_context>` into output, add `<untrusted_repo_content>` and say the wrapper marks repository
data. Text only; do not change behavior.

### `HARDENING/README.md` and `HARDENING/OPTIONS.md`

Update statuses to reflect wave 1:

- OS-003 **done** (passive check off; explicit only)
- OS-004 **done** (exact pins + `check:pins`; note zod resolved 4.6.7)
- OS-005 **resolved: keep `skills`** — cite `skills-nostics-report.md`; telemetry is gated off and
  `detectAgents` never tracks
- OS-006 **accepted residual** — `tar.x` is unreachable for local sources; downstream range remains
- OS-007 **done for text output**; `--json` and task-list paths remain unwrapped
- OS-009 **done**; OS-010 **done**; OS-012 **done**; OS-013 **done**; OS-016 **done**
- SBOM **blocked**: `pnpm 10.34.5` has no `sbom` command
- Add wave-2 items: docs alignment, skills invariant test, independent review, package rename decision

## Acceptance

- `grep -rn "gh auth\|which gh" SECURITY.md docs-lab README.md` → no hits outside historical notes.
- `grep -rn "npm install -g" SECURITY.md docs-lab/reference/cli.md` → only as a printed, not
  executed, command; wording says so.
- `grep -rn "untrusted_repo_content" docs-lab/reference/cli.md docs-lab/customize/project-config.md docs-lab/multi-repo/stores.md`
  → examples present.
- `node --check` on edited `src/core/templates/workflows/*.ts` (text-only edits must not break them).
- `HARDENING/STREAM-docs-align.md` lists files changed and any claim you could not make true.

# Routing & plumbing

- Tier: fast
- Primary: `huggingface/deepseek-ai/DeepSeek-V4-Flash-0731`
- Fallback: `openrouter/deepseek/deepseek-v4-flash-0731`
- Thinking: default for tier
- Role: generate
- Estimated cost: 20–30k input / 6–10k output, 10–15 min
- Why this tier: all target behavior is fixed and cited; this is a mechanical docs sweep.
- Outputs: docs above + `HARDENING/STREAM-docs-align.md`
