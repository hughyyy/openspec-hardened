# Hardening orchestration — status

Baseline: `11e4065c` on branch `hardened`. Owner: orchestration session (this file is
orchestrator-owned; workers must not edit it). Capacity at dispatch: 24 cores, 16 GB available,
five workers.

## Wave 1 — dispatched 2026-12-05 08:0x UTC

| Stream | Tier / thinking | Pane | Scope | Sole-writer files | Report | Status |
|---|---|---|---|---|---|---|
| `net-gates` | 1017 / max | `wPJ:p1` | OS-003, OS-009, OS-010, `OPENSPEC_OFFLINE` | `offline.ts`, `version-check.ts`, `feedback.ts`, `cli/index.ts`, their tests | `STREAM-net-gates.md` | working |
| `deps-pins` | 0731 | `wPK:p1` | OS-004, OS-017 | `package.json` deps/scripts, `check-runtime-pins.mjs`, `ci.yml` | `STREAM-deps-pins.md` | working |
| `untrusted` | 1017 / max | `wPM:p1` | OS-007 | instruction/reference renderers + their tests | `STREAM-untrusted.md` | working |
| `site-infra` | 0731 | `wPN:p1` | OS-012, OS-013, OS-016 | `website/app/*`, `website/components/mermaid.tsx`, devcontainer, `.actrc`, new listener test | `STREAM-site-infra.md` | working |
| `skills-research` | 1017 / max | `wPP:p1` | OS-005/006 evidence | `skills-nostics-report.md` only | `skills-nostics-report.md` | working |

Dispatch prompts: `HARDENING/prompts/01…05-*.md`.

### Rules given to every worker

- No commit, checkout, reset, or merge. Integration owner commits.
- No dependency install, no full test suite, no build.
- Disjoint files only; shared docs are orchestrator-owned.
- `node --check` and the dependency-free harness are allowed.
- Report claims with `file:line`; mark `[V]/[I]/[?]`.

## Integration queue (orchestrator)

1. Review each worker's diff against its accepted scope; reject scope creep.
2. Run `HARDENING/verify/run.sh` plus `node --check` on every edited TS file.
3. Wire `isOffline()` into telemetry and `install-standalone` (net-gates owns the helper, orchestrator
   owns those two call sites).
4. Apply doc deltas the workers report (README/SECURITY/OPTIONS), keeping one writer.
5. Commit per stream with a scoped message; record the SHA here.
6. Independent review pass (separate reviewer session) before calling wave 1 done.
7. Wave 2: **keep `skills`** (research verdict: telemetry gated off, `detectAgents` never tracks,
   local source makes install inert, `tar.x` unreachable); guard the call-site invariants with a
   test. SBOM is blocked on pnpm 10.34.5 having no `sbom` command. Legacy-docs cleanup decision
   remains open.

## Wave 1 — settled 2026-12-05 ~03:13 UTC, committed

| Commit | Stream | Contents |
|---|---|---|
| `35249184` | offline | `OPENSPEC_OFFLINE` helper, telemetry wiring, master-switch docs |
| `f66ebccf` | net-gates | passive checks off, self-upgrade and `gh` removed, tests rewritten |
| `318a45b9` | deps-pins | exact pins, `check:pins`, lockfile importer aligned, CI job |
| `aa4a0f7a` | untrusted | `<untrusted_repo_content>` at context/rules/template/stores/lifecycle |
| `638a487d` | site-infra | font self-host, image digests, listener regression test |
| `6a3eecc8` | skills-research | keep `skills`; evidence report |

Verification at integration: `check:pins` passes; harness 32/32; all edited TS strips/checks;
net-gates smoke 16/16 (offline parsing, passive disabled, explicit blocked offline, feedback URL);
untrusted smoke 9/9 (wrapper, warning, forged close escaped). Full Vitest still deferred.

## Wave 2 — settled

| Stream | Tier | Pane | Scope | Report |
|---|---|---|---|---|
| `docs-align` | 0731 | `wPQ:p1` | SECURITY/cli/env/help/customize/stores, OPTIONS/README statuses, template labels | `STREAM-docs-align.md` |
| `skills-guard` | 0731 | `wPR:p1` | call-site invariant test (mocks `skills`): `telemetry:false` + local source + no fetch; the dependency audit is the evidence for the library itself | `STREAM-skills-guard.md` |

Wave 2 settled and committed as `490e4fad`. `docs-align` also corrected the SECURITY subprocess
inventory during integration.

## Wave 3 — independent review

| Stream | Tier | Pane | Scope |
|---|---|---|---|
| `harden-review` | 1017 / max | `wPS:p1` | read-only review of `11e4065c..HEAD`; output `REVIEW-wave1.md` |

Verdict: **ship with fixes** (`REVIEW-wave1.md` — 2 blockers, 6 should-fix; the core egress claims hold).

## Wave 4 — review fixes (settled)

| Stream | Tier | Scope | Report |
|---|---|---|---|
| `review-fixes` | 1017 / max | devcontainer feature `version` keys, importer-aware pin guard, per-kind untrusted warnings, envelope-tag escaping of entry fields | `STREAM-review-fixes.md` |
| `docs-skills-followup` | 0731 | committed-skills parity with generated templates, per-kind docs warnings, OS-007 / package-identity statuses | `STREAM-docs-followup.md` |

Committed as `a5b3fb84`; P3 placeholder regression fixed in `257e5179`.

Focused re-review verdict: **ship**, no blockers. Confirmed by execution: pins guard catches
importer specifier/version mutations and structural variants; renderer keeps one wrapper and
escapes repo fields while preserving `<spec-id>`/`<path>`; devcontainer has no feature `version`
keys; all call sites use the right warning kind. Residual: `--json` instructions stay raw
(OS-007 text-only), package identity is a publish blocker, lifecycle `auto` ungated, downstream
`tar` range accepted, SBOM blocked on pnpm 10.34.5.

## Final state

Branch `hardened`, HEAD `257e5179`, clean tree. Verification at close: harness 32/32,
`check:pins` 0, pin mutation 1, untrusted smoke 9/9, all edited TS type-strip/parse. Full Vitest,
build, and devcontainer/act runs remain deferred to a release environment.

## Verification gate

```sh
sh HARDENING/verify/run.sh          # telemetry, installer API/e2e, shell installer
node scripts/check-runtime-pins.mjs
node --check <each edited .ts>
git status --short                   # only intended paths
```

Full suite is deferred to a release environment:
`pnpm install --frozen-lockfile && pnpm test && pnpm build`.
