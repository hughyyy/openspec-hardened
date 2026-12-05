# openspec-hardened

A fork of `Fission-AI/OpenSpec` at `7413e4142d8e1639f03dd718f654b771cc2b874d` (v2.3.0) with the
first hardening tranche applied. The full per-finding walkthrough is in [OPTIONS.md](OPTIONS.md);
installer provenance is in [install-script-provenance.md](install-script-provenance.md).

## What changed in this tranche

| Area | Change | Files |
|---|---|---|
| Telemetry | **Opt-in.** Unset, unparseable, CI, and `DO_NOT_TRACK` all mean off. `OPENSPEC_TELEMETRY=1` or `telemetry.enabled: true` enables. Opt-outs win over opt-ins. | `src/telemetry/index.ts`, `src/telemetry/opt-out.ts` |
| Telemetry docs | README, SECURITY, config-json, environment-variables rewritten for opt-in | `README.md`, `SECURITY.md`, `docs-lab/reference/configuration/*` |
| Standalone install | Uses the installer **bundled in the package**; requires `OPENSPEC_DOWNLOAD_URL` to be a local directory (or `file://`); every URL scheme is refused; no script download, no release feed | `src/commands/install-standalone.ts`, `package.json` |
| Installers | New `OPENSPEC_LOCAL_ONLY=1` mode: `cp`/`cat` instead of `curl`/`wget`, local base required, feed skipped | `scripts/binary/install.sh`, `scripts/binary/install.ps1` |
| Git | Setup commit uses `--no-verify` so repository hooks do not run | `src/core/store/git.ts` |
| Dev container | pnpm pinned to `10.34.5`, `--frozen-lockfile`, host `~/.ssh` mount removed | `.devcontainer/devcontainer.json` |
| Install docs | Primary docs (README, docs-lab installation, agent `install.md`) no longer recommend `curl \| sh`; they build from the checkout or install from local files | `README.md`, `docs-lab/start/installation.md`, `install.md` |
| CLI help | `openspec install` says it never downloads | `src/cli/index.ts` |
| Tests | Telemetry expectations flipped to opt-in; installer tests target the local-only API; new unit tests for `checkLocalSource`, `localAssetsDir`, `installerScriptPath` | `test/telemetry/index.test.ts`, `test/core/global-config.unparseable.test.ts`, `test/commands/install-standalone.test.ts`, `test/cli-e2e/startup-modules.test.ts` |

Wave 1 (streams 1–5) added the network gates, exact runtime pins, untrusted-content markers, and
site hardening described below. Where a finding was resolved rather than changed, the decision and
evidence are in [OPTIONS.md](OPTIONS.md) and the per-stream reports.

Deliberately **kept or still open**: `skills`/`nostics` (kept after audit, OS-005), the downstream
`tar` range (accepted residual, OS-006), and the SBOM step (`pnpm 10.34.5` has no `sbom` command,
OS-017). OS-007 is **done for text output, JSON design pending**: the text renderer wraps payloads
with per-kind warnings, but the `--json` instructions the shipped skills use still return raw
`context`, `rules`, `template`, and `references`; task lists, custom-schema `instruction`/`description`,
apply `### Instruction`, lifecycle `--at` output, and `tasks.md` also stay unwrapped — the highest
residual risk. `OPENSPEC_OFFLINE` is implemented (telemetry and the version check read it); `install`
and `feedback` have no network path. See OPTIONS.md for the tradeoffs.

## What was verified

Run on 2026-12-05, Linux x86_64, Node 24.21.0. No dependency install and no full build were
performed in this workspace, so the TypeScript test suite was **not executed**.

| Check | Result |
|---|---|
| Installer provenance: `main` and `openspec.dev` copies vs repo | Byte-identical; SHA-256 recorded |
| `sh -n scripts/binary/install.sh` | OK |
| `node --check` on every edited `.ts` file | OK (syntax only, Node type stripping) |
| `HARDENING/verify/run.sh` — telemetry gate, 14 cases | All PASS (default off, env/config opt-in, DNT/CI precedence) |
| `HARDENING/verify/run.sh` — installer API + end-to-end, 14 cases | All PASS (bundled script, local assets, URL/file/missing refused, real install) |
| `HARDENING/verify-local-install.sh` — shell installer, 4 cases | All PASS |
| Package manifest parses | OK |
| No `INSTALLER_BASE` / `installerBase` / `checkSource` / raw-main URL left in `src` or `test` | none |

`HARDENING/verify/run.sh` runs the real TypeScript modules without installing dependencies, using
Node's type stripping and a loader that maps `.js` specifiers to `.ts` and stubs `chalk`. It is a
verification harness, not a replacement for the project's Vitest suite.

Still required before release: `pnpm install --frozen-lockfile && pnpm test && pnpm build`, then the
offline egress run from `../../../audits/OpenSpec/evidence/offline-run.sh` (with
`OPENSPEC_TELEMETRY` and `OPENSPEC_NO_UPDATE_CHECK` unset, to prove the new defaults). **Publish
blocker:** resolve the package identity (Wave-2 items) before publishing to any registry.

## Install (this fork)

```bash
pnpm install --frozen-lockfile
pnpm build
npm link
```

Standalone binary, from files you already have:

```bash
OPENSPEC_DOWNLOAD_URL=/path/to/release-files openspec install
```

## Usage notes

- Telemetry is off. To enable: `OPENSPEC_TELEMETRY=1` or `openspec config set telemetry.enabled true`.
- There are no passive update checks: plain `openspec version` and `openspec update` never contact the
  registry. Only `openspec version --check` requests it; `OPENSPEC_OFFLINE=1` (master switch) or
  `OPENSPEC_NO_UPDATE_CHECK=1` blocks even that.
- `openspec install` requires local release files; the upstream `curl | sh` flow is gone from the
  primary docs.

## Wave-2 items (next)

- **Docs alignment** — this stream (06): SECURITY, README, docs-lab cli/config/help/customize/stores,
  workflow-template copy notices brought in line with the hardened behavior.
- **Skills invariant test** — shipped as a call-site invariant test
  (`test/core/skill-installer-telemetry.test.ts`): it mocks `skills` and pins `telemetry:false` +
  local absolute source + zero fetches. The dependency audit (`skills-nostics-report.md`) is the
  evidence for the library itself, not the test.
- **Independent review** — an outside pass over `feedback`, `version-check`, and the instruction
  renderers before release; the per-stream smoke harnesses are not a full Vitest/build run.
- **Package identity — publish blocker.** `package.json` still names `@fission-ai/openspec`; an
  explicit `openspec version --check` derives `PACKAGE_NAME` from it and can print
  `npm install -g @fission-ai/openspec@latest`, which on a global install would replace the fork with
  upstream. A rename/identity decision is required before publishing; the `feedback` URL and the
  opt-in telemetry endpoint are still upstream too.
- **SBOM** — needs a `packageManager` upgrade (pnpm ≥ a build with `pnpm sbom`); see OS-017.
