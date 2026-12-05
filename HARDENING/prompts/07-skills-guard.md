# Stream 7 — regression test for the `skills` call-site invariants

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge.

## Target (sole-writer files)

- `test/core/skill-installer-telemetry.test.ts` (new)
- `HARDENING/STREAM-skills-guard.md` (report)

**Non-goals:** no source edits, no package.json, no docs, no other tests.

## Context

`HARDENING/skills-nostics-report.md` proves:
- `skills` telemetry defaults to on, but OpenSpec passes `telemetry:false` to both `installSkills`
  and `removeSkills` (`src/core/skill-installer.ts:120,155`).
- The install source is a local absolute temp directory, which makes install telemetry inert even
  without the flag.
- `detectAgents` never tracks.

Those are the invariants a future edit could silently break. Add a Vitest regression test that
would fail if it did.

## Change

Create `test/core/skill-installer-telemetry.test.ts` in the style of the existing
`test/core/skill-installer*.test.ts` files.

1. `vi.mock('skills', ...)` with spies for `installSkills`, `removeSkills`, and
   `getSupportedAgents`.
2. Call the real `installReleaseSkills` / `removeManagedSkills` (or the exported functions that wrap
   them) with a temp source/skill fixture. Read `src/core/skill-installer.ts` for the exact
   signatures; do not guess.
3. Assert:
   - `installSkills` received `{ telemetry: false }` and a source that is an absolute local path
     (not a URL, not an `owner/repo` string).
   - `removeSkills` received `{ telemetry: false }`.
   - no `fetch` was called (stub `globalThis.fetch` as a throw/spy tripwire).
4. Keep the test hermetic: temp dirs under `os.tmpdir()`, cleanup in `afterEach`, no network, no
   dependency install.
5. Do not duplicate the full installer suite; this file is the invariant tripwire only.

## Acceptance

- `node --check` via type stripping passes for the new test (or state the exact check you used).
- The test file imports only what exists; no invented exports.
- `HARDENING/STREAM-skills-guard.md` lists the assertions, the exact functions called, and what is
  still unverified without running Vitest.

# Routing & plumbing

- Tier: fast
- Primary: `huggingface/deepseek-ai/DeepSeek-V4-Flash-0731`
- Fallback: `openrouter/deepseek/deepseek-v4-flash-0731`
- Thinking: default for tier
- Role: generate
- Estimated cost: 12–20k input / 4–7k output, 8–12 min
- Why this tier: one test file with a fixed contract; the report supplies the evidence.
- Outputs: `test/core/skill-installer-telemetry.test.ts` + `HARDENING/STREAM-skills-guard.md`
