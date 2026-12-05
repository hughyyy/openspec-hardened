# Stream 8 — independent review of the hardening diff

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. **Read-only.** Do not edit source, tests, docs, or the status board. Do not
commit, checkout, reset, or merge.

## Target (sole output)

- `HARDENING/REVIEW-wave1.md`

## What to review

The commits after the fork baseline:

```
git log --oneline 11e4065c..HEAD
git diff 11e4065c..HEAD -- src test package.json pnpm-lock.yaml scripts .github website .devcontainer .actrc
```

Also read the worker reports (`HARDENING/STREAM-*.md`, `skills-nostics-report.md`) and the audit
register `../../../audits/OpenSpec/30-FINDINGS.md`.

Treat every worker claim as a hypothesis. Verify against the code; do not trust summaries.

## Questions the review must answer

1. **Default egress.** With no environment variables and no config file, what network calls remain
   for: any command, `openspec update`, `openspec version`, `openspec install`, `openspec feedback`?
   Trace the call sites. Is telemetry off? Is the passive update check truly unable to request?
2. **Master switch.** Does `OPENSPEC_OFFLINE=1` block every path, including an explicit
   `version --check` and the standalone release feed? Any path that reads the variable but ignores
   it?
3. **Removed execution.** Is there any remaining spawn of `npm` or `gh`, or any other path that
   downloads and executes code? Check `install-standalone` too (it should use the bundled script and
   local assets only).
4. **Untrusted envelope.** Can repo-controlled text close or forge
   `<untrusted_repo_content>`? Are all text render sites wrapped? What remains unwrapped (JSON,
   task list, schema instruction) and is that documented? Does wrapping break the XML contract the
   skills rely on?
5. **Pins.** Do `package.json`, the lockfile importer specifiers, and resolved versions agree? Does
   `scripts/check-runtime-pins.mjs` actually fail on a caret and on a lockfile mismatch?
6. **Tests.** Do the changed tests assert behavior, or did they just delete inconvenient coverage?
   Name any removed assertion that still matters.
7. **Images.** Are the devcontainer/act digests plausible and used in the right form? Flag anything
   that would break a build.
8. **Residual risk.** Rank what is left for an offline/local-first fork (downstream `tar` range,
   `--json` instructions, lifecycle `auto`, package name still upstream, feedback URL still
   upstream).

## Method

- Static reading plus `HARDENING/verify/run.sh`, `node scripts/check-runtime-pins.mjs`, and targeted
  greps. No dependency install, no full suite, no build.
- Every finding gets `file:line` at the current commit and a severity: **blocker / should-fix /
  note**.
- Distinguish "the code is wrong" from "the test suite was not run here".
- If a claim in a worker report is false, say which report and which line.

## Output format

`HARDENING/REVIEW-wave1.md`:

- **Verdict:** ship / ship with fixes / do not ship, one paragraph.
- **Blockers:** numbered, each with evidence and the exact fix.
- **Should-fix:** same.
- **Notes / residual risk.**
- **Verified claims:** the worker claims you independently confirmed, with the command or
  `file:line`.
- **Unverified:** what you could not check without installing dependencies.

# Routing & plumbing

- Tier: high (independent review)
- Primary: `openrouter/deepseek/deepseek-v4.1-flash-1017`
- Fallback: `huggingface/deepseek-ai/DeepSeek-V4.1-Flash-1017`
- Thinking: max
- Role: verify
- Estimated cost: 40–60k input / 8–14k output, 15–30 min
- Why this tier: a missed network path or a forgeable trust boundary would invalidate the fork's
  core claim; judgement, not retrieval, is the cost.
- Outputs: `HARDENING/REVIEW-wave1.md`
