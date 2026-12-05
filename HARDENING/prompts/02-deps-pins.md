# Stream 2 — exact runtime pins + CI guard + SBOM

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge. Other workers are editing other
files in this same worktree; ignore their changes.

## Target (sole-writer files)

- `package.json` (only `dependencies`, `scripts`; leave `name`, `files`, `devDependencies` alone)
- `scripts/check-runtime-pins.mjs` (new)
- `.github/workflows/ci.yml` (add one job; do not restructure existing jobs)
- `HARDENING/STREAM-deps-pins.md` (your report)

**Non-goals:** `website/**`, `pnpm-lock.yaml`, source code, docs, devDependencies.

## Change

1. **Pin every entry under `dependencies` to the exact version resolved in `pnpm-lock.yaml`.**
   Current expected set (verify each against the lockfile, do not trust this list blindly):
   `@inquirer/core 12.1.1`, `@inquirer/prompts 8.5.2`, `brace-expansion 5.0.13`,
   `chalk 6.0.1`, `commander 14.0.3`, `cross-spawn 7.1.2`, `diff 9.0.0`, `ora 9.4.1`,
   `picomatch 4.0.7`, `skills 1.9.0`, `tinyglobby 0.2.17`, `yaml 2.9.1`, `zod 4.4.3`.
2. **Add `scripts/check-runtime-pins.mjs`:** read `package.json`; fail with a clear message if any
   `dependencies` spec is not an exact `x.y.z` (reject `^`, `~`, `>`, `<`, `*`, `latest`, URLs,
   `workspace:`). Also fail if a pinned version does not appear in `pnpm-lock.yaml` for that name.
   Exit 0 on success. Add `"check:pins": "node scripts/check-runtime-pins.mjs"` to scripts.
3. **Add a CI job** named `pins` to `.github/workflows/ci.yml`: checkout + setup-node + pnpm (copy the
   existing SHA-pinned `uses:` lines and versions from the file), then `node scripts/check-runtime-pins.mjs`.
   Do not add floating action tags.
4. **SBOM:** add `"sbom": "pnpm sbom --format cyclonedx-json --output openspec.cdx.json"` and run it
   in the release workflow **only if** the workflow already has a build step where it fits; otherwise
   add it to the `pins` job as `pnpm sbom … || true` is **not** acceptable. If `pnpm sbom` is not
   available for this pnpm version, leave a precise note in the report instead of adding a broken
   script. Do not guess.
5. Run `node scripts/check-runtime-pins.mjs` and `node -e "JSON.parse(...)"` on package.json.

## Acceptance

- `grep -nE '"[~^]|latest' package.json` shows nothing under `dependencies`.
- `node scripts/check-runtime-pins.mjs` exits 0 on the pinned file and exits 1 when a caret is
  temporarily introduced (test it on a copy or by editing and reverting; do not leave it broken).
- `.github/workflows/ci.yml` parses as YAML (use `python3 -c "import yaml"`; if PyYAML is missing,
  inspect indentation and say so).
- `HARDENING/STREAM-deps-pins.md` lists the pins applied, the guard's behavior, the CI job name, and
  the SBOM outcome.
- Do **not** run `pnpm install`, `pnpm test`, or `pnpm build`.

# Routing & plumbing

- Tier: fast
- Primary: `huggingface/deepseek-ai/DeepSeek-V4-Flash-0731`
- Fallback: `openrouter/deepseek/deepseek-v4-flash-0731`
- Thinking: default for tier
- Role: generate
- Estimated cost: 10–18k input / 3–6k output, 5–10 min
- Why this tier: mechanical version pins, one small validator, one CI job — the contract is fixed.
- Outputs: code edits above + `HARDENING/STREAM-deps-pins.md`
