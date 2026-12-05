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

Deliberately **not** changed yet: the default-on npm version check (OS-003), floating runtime
ranges (OS-004), `skills`/`nostics`/`tar` (OS-005/006), prompt-injection markers (OS-007),
self-upgrade execution (OS-009), `gh` feedback (OS-010), docs fonts (OS-013). See OPTIONS.md for the
tradeoffs and suggested commit order.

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
`OPENSPEC_TELEMETRY` and `OPENSPEC_NO_UPDATE_CHECK` unset, to prove the new defaults).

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
- `openspec update` still performs the upstream npm version check (OS-003, next commit). Set
  `OPENSPEC_NO_UPDATE_CHECK=1` on air-gapped hosts in the meantime.
- `openspec install` requires local release files; the upstream `curl | sh` flow is gone from the
  primary docs.
