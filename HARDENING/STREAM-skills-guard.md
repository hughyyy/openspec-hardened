# Stream 7 — regression guard for the `skills` call-site invariants

Branch `hardened`. No commit, checkout, reset, or merge performed. No source, `package.json`,
docs, or other tests were touched; this stream's sole-writer files are the two below.

## Files changed

| File | Change |
|---|---|
| `test/core/skill-installer-telemetry.test.ts` | **New.** Tripwire that mocks the `skills` package and pins the telemetry/source/network invariants the call site must keep. |
| `HARDENING/STREAM-skills-guard.md` | This report. |

## Invariants pinned (from `HARDENING/skills-nostics-report.md`)

- Install telemetry defaults to on, but OpenSpec passes `telemetry:false` to `installSkills`
  (`repo:src/core/skill-installer.ts:120`) and `removeSkills` (`:155`).
- The install source is a local absolute temp directory (`path.resolve(mkdtemp(...))`,
  `skill-installer.ts:107`), which classifies as `local` and makes install telemetry inert even
  without the flag (`remove.mjs:721-723,789-795,6718-6721`).
- `detectAgents` never tracks (`index.mjs:75-82`); the install path must not consult
  `getSupportedAgents` and must make zero `fetch` calls.

Each invariant maps to one mock/assertion so a future edit that breaks it fails this test without
running a real install or touching the network.

## Test structure

`vi.mock('skills')` supplies spies for `installSkills`, `removeSkills`, and `getSupportedAgents`
(no real package is loaded). `globalThis.fetch` is stubbed as a spy that throws, active for the
whole file. A real temp source is created by the code under test (`mkdtemp` under `os.tmpdir()`),
so nothing external runs.

### Functions called (exact)

- `installReleaseSkills({ scope: 'project', agents: ['claude'] }, ['openspec-propose'], '9.9.9-test')`
  from `src/core/skill-installer.ts` — drives `installSkills`.
- `removeManagedSkills({ scope: 'project', agents: ['claude'] }, ['openspec-propose'])` — drives
  `removeSkills`.

`scope: 'project'` keeps the path deterministic and skips `recordGlobalSkills` (global-only lock
writes), so the test never touches `~/.agents`. The version string is arbitrary: it only selects
local template text via `expectedSkillFiles`; nothing consults a tag or the network.

### Assertions

1. `installSkills` was called exactly once, and its first argument (`source`) is:
   - an absolute path (`path.isAbsolute`),
   - under `os.tmpdir()`,
   - not a URL (`/^[a-z][a-z0-9+.-]*:\/\//`).
   An absolute local path can never be a GitHub `owner/repo` string (those are relative).
2. `installSkills` options contain `{ telemetry: false }`.
3. `getSupportedAgents` was not called.
4. `fetch` was not called.
5. `removeSkills` was called exactly once with `['openspec-propose']` and options containing
   `{ telemetry: false }`.
6. `fetch` was not called (checked again after remove).

The `installSkills` mock resolves `installed` entries for every `agent × skill` (with the real
temp `source` as `path`) and empty `failed`/`skipped`, so `installReleaseSkills` returns an empty
failures map and the assertion runs on the mock's recorded call.

## Verification performed

| Check | Result |
|---|---|
| `node --experimental-strip-types --check test/core/skill-installer-telemetry.test.ts` | **PASS** (Node v24.21.0) |

The test imports only `skills` (`installSkills`, `removeSkills`, `getSupportedAgents`) and
`../../src/core/skill-installer.js` (`installReleaseSkills`, `removeManagedSkills`) — all real
exports; no invented symbols.

## Not verified

- **Vitest did not run.** `node_modules` is absent from this checkout, so `vitest` is not
  available and no dependency install was performed (kept hermetic, and outside this stream's
  scope). The mock wiring and the real `src/core/skill-installer.ts` execution paths were
  validated only by reading the source and by the type-strip syntax check above.
- The `vi.mock` factory / hoisting interplay with `import { … } from 'skills'` in the same file is
  the standard Vitest pattern (used identically elsewhere in the suite, e.g. mocks of
  `../../src/core/config.js`), but the green/red behavior is unproven until `pnpm test` runs.
- The "would fail if the invariant broke" claim is reasoned from the assertions, not demonstrated
  by mutating the source.