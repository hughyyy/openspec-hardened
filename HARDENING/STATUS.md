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
7. Wave 2: implement the `skills`/`nostics`/`tar` replacement from the research report; add SBOM if
   `pnpm sbom` is viable; legacy-docs cleanup decision.

## Verification gate

```sh
sh HARDENING/verify/run.sh          # telemetry, installer API/e2e, shell installer
node --check <each edited .ts>
git status --short                   # only intended paths
```

Full suite is deferred to a release environment:
`pnpm install --frozen-lockfile && pnpm test && pnpm build`.
