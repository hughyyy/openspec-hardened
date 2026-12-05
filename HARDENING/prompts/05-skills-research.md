# Stream 5 — evidence on `skills` / `nostics` / `tar` (research only)

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge. Other workers are editing files in
this same worktree; ignore their changes.

## Target (sole output)

- `HARDENING/skills-nostics-report.md`

**Non-goals:** no source edits, no dependency install, no changes to `pnpm-lock.yaml`, no commits.
Downloading package tarballs into `/tmp` for inspection is allowed; installing them is not.

## Question

OpenSpec depends on `skills@1.9.0`, which pulls `nostics@1.4.0` and `tar@8.1.0` (lockfile
`pnpm-lock.yaml:1210,2657`). OpenSpec calls:

- `installSkills(source, { … telemetry: false, lockfile: false })` at `src/core/skill-installer.ts:117`
- `removeSkills(names, { … telemetry: false })` at `:155`
- `detectAgents({ cwd })` at `src/core/init.ts:860`

The fork needs to know exactly what that dependency does before deciding to vendor, replace, or keep
it. Answer with evidence, not inference.

## Method

1. `mkdir -p /tmp/skills-review && cd /tmp/skills-review`
2. `npm pack skills@1.9.0` and `npm pack nostics@1.4.0` (registry metadata/tarball only). Extract
   each with `tar -xzf`.
3. Read the packed `package.json` and the shipped source (`dist/` or `src/`). Locate:
   - the telemetry client and its default state; which endpoint/host it uses; what it sends;
   - whether `detectAgents` accepts a telemetry option and whether it emits by default;
   - every `tar.` call: which function, what input it receives, whether the archive can come from
     a remote/attacker-controlled source;
   - the exact `installSkills` / `removeSkills` / `detectAgents` API shape (types/signatures);
   - licence fields for both packages.
4. Check whether `nostics` is imported unconditionally by `skills`, and whether `telemetry:false`
   actually suppresses it (trace the option through the code).
5. Do not run the packages' code. Static reading only.

## Report format (`HARDENING/skills-nostics-report.md`)

- **Verdict:** keep / vendor / replace, with one paragraph.
- **Evidence table:** claim, `file:line` inside the extracted package, confidence V/I/?.
- **Telemetry:** endpoint, default, payload, how `telemetry:false` is honored, whether
  `detectAgents` is covered.
- **Tar:** every call site, reachability from OpenSpec's calls, attacker-controlled input (yes/no/?).
- **API:** exact signatures OpenSpec would need to reimplement if vendoring.
- **Licence:** SPDX id from each packed `package.json`.
- **Replacement plan:** concrete files/functions to vendor or write, estimated effort, and what
  tests would prove it.
- **What is still unknown** and the exact command to resolve it.

## Acceptance

- Report exists at the path above with `file:line` citations from the extracted packages.
- Every claim is tagged V/I/?; no invented advisories or versions.
- No file outside the report is modified.

# Routing & plumbing

- Tier: high
- Primary: `openrouter/deepseek/deepseek-v4.1-flash-1017`
- Fallback: `huggingface/deepseek-ai/DeepSeek-V4.1-Flash-1017`
- Thinking: max
- Role: generate (research)
- Estimated cost: 30–50k input / 8–14k output, 15–25 min
- Why this tier: deciding whether a runtime dependency can be dropped is a supply-chain judgement;
  a wrong "it's inert" call leaves a telemetry/exfiltration path in the fork.
- Outputs: `HARDENING/skills-nostics-report.md`
