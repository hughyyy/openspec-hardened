# Hardening options — every finding, every fork decision

This is the walkthrough for turning OpenSpec into a clean, offline, local-first fork. Status is
one of **done**, **staged** (recommended next change), **proposed** (needs a design choice), or
**kept** (deliberately unchanged).

Baseline: upstream `7413e4142d8e1639f03dd718f654b771cc2b874d`, v2.3.0. The audit register is at
`../../../audits/OpenSpec/30-FINDINGS.md`.

## Fork principles

1. **No network by default.** Every outbound path must be opt-in and named in the docs.
2. **No downloaded code executes on the user's machine.** Installers and release assets are local
   files, checksum-verified, chosen by the user.
3. **No auto-update.** Upgrading is a package-manager action the user runs.
4. **Repo content is untrusted input**, not instructions the tool will execute.
5. **Pin everything that ships.** Exact versions, lockfile, action SHAs, container digests.
6. **One master switch.** `OPENSPEC_OFFLINE=1` should force every network path off, independent of
   individual settings (proposed; see below).

## Decision matrix

| ID | Finding | Status | Chosen option |
|---|---|---|---|
| OS-001 | Default-on telemetry | **done** | Opt-in only; unset/unknown/CI/DNT all mean off |
| OS-002 | `openspec install` executes `main` installer | **done** | Bundled installer + local asset directory; URLs refused |
| OS-003 | Default-on npm version check | **staged** | Disable non-requested checks; keep `--check` |
| OS-004 | Floating `^` runtime ranges | **staged** | Exact pins in `dependencies` |
| OS-005 | `nostics` in the runtime closure | **proposed** | Review, then vendor or replace `skills` |
| OS-006 | Downstream `tar` 7.x advisories | **staged** | Bump/vendor/patch; verify published closure |
| OS-007 | Repo content reaches the agent verbatim | **proposed** | Mark untrusted + opt-in instructions |
| OS-008 | Docs recommend `curl \| sh` | **partly done** | Primary docs rewritten; legacy `docs/` remain |
| OS-009 | Self-upgrade runs `npm i -g @latest` | **staged** | Remove execution; print the command |
| OS-010 | `feedback` spawns `gh` | **staged** | Print a prefilled URL only |
| OS-011 | `git commit` runs repo hooks | **done** | `--no-verify` |
| OS-012 | Unpinned devcontainer/act; SSH mount | **partly done** | pnpm pinned, SSH mount removed; digests pending |
| OS-013 | Google font at build/runtime | **proposed** | Self-host the font |
| OS-014 | `prepare` runs on clone installs | **kept** | Local build only; documented |
| OS-015 | `http://localhost` installer seam | **done** | Removed with the local-only installer |
| OS-016 | No listener / static docs | **kept** | Invariant; add a regression test |
| OS-017 | Pinning/CI hygiene | **kept** | Add SBOM in P2 |

## OS-001 — Telemetry

**Options**

| Option | Effect | Cost | Risk |
|---|---|---|---|
| A. Remove the client entirely | Zero telemetry code, zero key, zero endpoint | Delete ~200 lines + tests + docs | Loses usage signal; forks diverge more |
| B. Opt-in (chosen) | Nothing sent unless `OPENSPEC_TELEMETRY=1` or `telemetry.enabled: true` | Small gate change | Opted-in users still send a UUID |
| C. Keep opt-out | Upstream behavior | None | Fails the offline-first goal |

**Chosen: B.** The gate now reads: DNT/CI/explicit-off → off; explicit on → on; config `true` → on;
otherwise off. Unparseable config is off. The first-run notice only appears after an opt-in and says
telemetry is enabled. If you want the strictest fork, take A later: delete `src/telemetry/`, the
`preAction`/`postAction` calls, and the docs. That is a one-commit change and removes the endpoint
and the public PostHog key from the tree.

## OS-002 — Standalone install

**Options**

| Option | Effect | Cost | Risk |
|---|---|---|---|
| A. Remove `openspec install` | No installer execution at all | Delete the command + tests | Users must use the package manager |
| B. Bundled installer + local assets (chosen) | Script is in the package; assets are local and checksum-verified | Medium | Windows script still edits user PATH |
| C. Signed remote installer | Keep remote flow, add signature | High (key management) | Still fetches code |

**Chosen: B.** `INSTALLER_BASE` is gone. `installerScriptPath()` resolves
`scripts/binary/install.{sh,ps1}` inside the package; `localAssetsDir()` accepts only a directory or
`file://`; `OPENSPEC_LOCAL_ONLY=1` is passed to the script; the POSIX and PowerShell installers use
`cp`/`Copy-Item` and never read the release feed. The scripts are in `package.json` `files`, so the
published tarball carries them.

Choose A if you never want the standalone binary in this fork. The package-manager path is already
the primary install.

## OS-003 — Update check

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Disable non-requested checks (recommended) | `openspec update` makes no request; `openspec version --check` still works | One gate + test updates |
| B. Keep opt-out | Upstream behavior; still one default request | None |
| C. Remove the check entirely | No version query at all | Delete ~600 lines + upgrade flow |

**Recommendation: A.** In `src/core/version-check.ts`, make `isCheckEnabled(requested)` return
`false` when `requested` is false (after the hard env gates). `getAvailableCliUpdate()` then returns
null, so `openspec update` never offers an upgrade. This is the remaining default egress in the fork;
it should be the first P0 commit after this one.

## OS-004 — Floating runtime ranges

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Exact versions in `dependencies` (recommended) | Consumers get the tested tree; upgrades are deliberate | Low; Renovate/Dependabot bumps |
| B. Bundle the runtime | One artifact, no resolution at install | Medium; build change |
| C. Keep `^` | Fresh minors for consumers | None |

**Recommendation: A.** Pin the 11 caret entries to the lockfile versions. Add a CI grep that rejects
`^`, `~`, `latest`, or `*` under `dependencies`. Keep dev ranges free if you like; they do not ship.

## OS-005 — `skills` / `nostics`

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Review and accept | Keep upstream behavior | A source audit |
| B. Vendor the three functions OpenSpec uses | Removes the dependency and its transitive tree | Medium; `installSkills`/`removeSkills`/`detectAgents` are nontrivial |
| C. Replace `detectAgents` with local filesystem checks | Drops the only un-flagged call | Low–medium |

**Recommendation: C then B.** First pass `telemetry:false` to `detectAgents` if the API accepts it,
and replace it with a local check of the tool directories OpenSpec already knows. Then vendor the
skill installer (it writes files OpenSpec itself generates) and drop `skills`, `nostics`, and `tar`
from the runtime closure. That removes OS-005 and OS-006 together.

## OS-006 — Downstream `tar` advisories

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Bump `skills` to a tar-8-compatible release | One dependency bump | Low, if it exists |
| B. Vendor a minimal extractor | Removes tar from the runtime tree | Medium |
| C. Ship `pnpm.patchedDependencies` | Patches the published tree | Medium; npm compatibility |

**Recommendation: B, with A as the interim.** OpenSpec's installer writes its own skill folders and
does not accept remote archives, so the extraction surface is small. Vendoring removes 20 advisories
and the archive parser from every user's install.

## OS-007 — Prompt injection via repo content

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Mark repo blocks as untrusted | Agent sees a clear boundary; no behavior change | Low |
| B. Require confirmation before emitting lifecycle instructions | Human gate | Medium; breaks automation |
| C. Sandbox the agent | Out of scope for a CLI | High |

**Recommendation: A + docs.** Wrap `<context>`, schema templates, and lifecycle instructions in an
explicit `<untrusted_repo_content>` marker with a one-line warning, and document that a cloned repo
can direct the agent. Do not attempt to sanitize prose; the boundary is the honest control. B is
worth offering as a config flag (`lifecycle.mode: suggest` already exists; make `auto` require an
explicit opt-in).

## OS-008 — `curl | sh` docs

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Remove from primary docs (done) | Users build/link or install locally | Low |
| B. Keep with a verification step | Honest but still executes remote code | Low |
| C. Keep as-is | Upstream behavior | None |

**Done:** `README.md`, `docs-lab/start/installation.md`, and `install.md` now describe the local
build and local-asset install. **Remaining:** legacy `docs/*.md`, `README_OLD.md`, and historical
upgrade pages still show the one-liners. Either delete `docs/` and `README_OLD.md` in the fork or
mark them archival.

## OS-009 — Self-upgrade

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Remove execution (recommended) | `openspec update` prints the command | Delete `runGlobalUpgrade`/`offerCliUpgrade` |
| B. Keep behind `openspec update --upgrade` | Explicit execution | Small gate |
| C. Keep prompt | Upstream behavior | None |

**Recommendation: A.** For an offline-first fork, executing `npm install -g @latest` is the opposite
of the goal. Print `npm install -g <fork-package>@<version>` and stop.

## OS-010 — Feedback

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Print a prefilled URL (recommended) | No subprocess, no auth, user chooses | Low |
| B. Remove the command | Smallest surface | Low |
| C. Keep `gh` | Convenient | Keeps a subprocess and PII path |

**Recommendation: A.** Delete the `gh` calls; `https://github.com/<fork>/issues/new?...` is enough.

## OS-011 — Git hooks

**Done:** the setup commit is now `git commit --no-verify`. A shared store's hooks no longer run
during `openspec store` setup. No test changes were needed (the tests drive real git and assert the
resulting commit, not the argv).

## OS-012 — Dev infrastructure

**Done:** devcontainer pnpm is pinned to `10.34.5`, installs with `--frozen-lockfile`, and the host
`~/.ssh` mount is gone. **Remaining:** digest-pin
`mcr.microsoft.com/devcontainers/typescript-node:1-22-bookworm`, the two `ghcr.io/devcontainers`
features, and `.actrc`; or delete the devcontainer/act config from the fork entirely.

## OS-013 — Docs fonts

**Options**

| Option | Effect | Cost |
|---|---|---|
| A. Self-host Inter (recommended) | No build-time or runtime Google request | Low |
| B. Keep `next/font` | Build-time fetch only | None |
| C. Keep the regex strip | Fragile | None |

**Recommendation: A.** Put the woff2 in `website/public/docs/`, use `next/font/local`, and delete the
`fonts.googleapis.com` strip in `website/components/mermaid.tsx`. The docs site is static; it should
build offline too.

## OS-014 — `prepare`

**Kept.** `prepare` builds with the local TypeScript compiler; it is how a clone becomes runnable and
how `npm link` works. It makes no network call. Document it; do not remove it.

## OS-015 — Localhost installer seam

**Done.** There is no remote installer URL left to point at localhost. `OPENSPEC_DOWNLOAD_URL` is now
a local directory, and every URL scheme is refused before the installer runs.

## OS-016 — No listener

**Kept.** The CLI still has no server, socket, or daemon. Add a unit test that walks `src/` and fails
on `createServer`/`listen(` so a future feature cannot add one silently.

## OS-017 — Pinning and CI

**Kept.** Both lockfiles are fully integrity-pinned, every Action is SHA-pinned, and only `esbuild`
may run a dependency build script. Add `pnpm sbom` (or CycloneDX) to the release job and publish it
next to the tarball.

## Cross-cutting decisions

### Package identity

| Option | Effect |
|---|---|
| Keep `@fission-ai/openspec` | Cannot publish to the same name; `npm i -g @fission-ai/openspec` gets upstream, not this fork |
| Rename to `@your-org/openspec-hardened` (recommended) | Clear provenance; no dependency confusion |
| Private/unpublished | Safest; install from the checkout only |

If you rename, also change the `PACKAGE_NAME` used by the version check, or remove the check (OS-003).
Keep the binary name `openspec` so existing docs and agent skills work.

### Master offline switch

Add `OPENSPEC_OFFLINE=1` checked first in `isTelemetryEnabled`, `isCheckEnabled`, `installStandalone`,
and `feedback`. It should mean: no telemetry, no update check, install refuses even a local directory
unless `--local` is explicit, feedback prints only. This is defense in depth for hosts where a user
might otherwise opt in by accident. Proposed, not implemented.

### Distribution

1. Build from source (`pnpm install --frozen-lockfile && pnpm build && npm link`) — primary.
2. `npm pack` the tarball and install it from disk.
3. Nix flake (already pins nixpkgs) for reproducible builds.
4. No `curl | sh` in this fork's docs.

### Dependency policy

- Exact runtime pins; lockfile committed; `--frozen-lockfile` everywhere.
- No `skills`/`nostics` once vendored; no `tar` in the runtime closure.
- One allowed build script (`esbuild`, dev-only) or none.
- Quarterly `pnpm audit --prod` and OSV scan against the **published** tree, not just the lockfile.

## Suggested commit order

1. **This change:** telemetry opt-in, bundled/local installer, `--no-verify`, devcontainer pinning,
   primary docs.
2. Disable the non-requested update check; remove the self-upgrade execution.
3. Exact-pin runtime dependencies; add the CI range check.
4. Vendor/replace `skills`; drop `nostics` and `tar`.
5. Untrusted-content markers for repo instructions; feedback URL-only.
6. SBOM, egress test, docs cleanup (`docs/`, `README_OLD.md`), image digests.
