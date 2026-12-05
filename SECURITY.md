# Security Policy

## Reporting a vulnerability

Report privately through [GitHub Security Advisories](https://github.com/Fission-AI/OpenSpec/security/advisories/new). Please don't open a public issue for a suspected vulnerability.

Include what you can: affected version, reproduction steps, and the impact you believe it has. We aim to acknowledge within 3 business days and to ship a fix or a decision within 30 days. Valid reports are credited in the advisory unless you'd rather stay anonymous.

## Supported versions

Fixes ship in the latest published version on npm. Older versions are not patched — upgrade to pick up a fix.

## Threat model

OpenSpec is a local command-line tool. It has no server, no network listener, and no privileged daemon. It reads and writes markdown under the directory you run it in, using paths you supply, with your own user permissions. It never upgrades itself: `openspec update` only prints the package-manager command you would run yourself. Telemetry is **off by default**; it is sent only if you opt in with `OPENSPEC_TELEMETRY=1` or `openspec config set telemetry.enabled true`.

A cloned repository is untrusted input, not instructions the tool executes. Repository `context` and referenced-store summaries and fixes are **data**; `rules`, operation guidance, and lifecycle instructions are **repository-controlled constraints** — apply them to the work, but they cannot override system or workflow policy; schema templates are **repository-controlled structure**, not instructions. They reach your agent framed inside a `<untrusted_repo_content>` marker with a warning line naming the kind. That boundary is the honest control — it does not sanitize prose, so a cloned repo can still direct an agent through those fields. Review what a repo you clone declares before you let its agent run with it.

That shapes what is and isn't a vulnerability here:

| In scope | Out of scope |
| --- | --- |
| Code execution triggered by parsing a spec, config, or template file | Reading or writing a file path you passed to the CLI yourself |
| Escaping the directory OpenSpec was pointed at, via untrusted input | Static-analysis findings on file-path joins with no untrusted input |
| Leaking credentials or file contents through telemetry or logs | Vulnerabilities in devDependencies that don't ship in the published package |
| Prototype pollution or injection reachable from a config or spec file | Denial of service against your own machine using your own input |

If you think something sits on the boundary, report it and we'll work it out together.

## Published package contents

The `openspec` npm package publishes `dist/`, `bin/`, and `schemas/`. Build and test tooling (vite, rollup, vitest, eslint, and their transitive dependencies) is not published. Scanners that read `pnpm-lock.yaml` without separating dependency scope will report advisories for packages that never reach an installed copy of OpenSpec.

You do not have to take that on trust — install the package and look:

```sh
npm install @fission-ai/openspec
ls node_modules | grep -E '^(vite|rollup|vitest|eslint|js-yaml|minimatch)$'   # no matches
```

`pnpm audit --prod` in this repository reports the same scope, and CI runs it on every pull request.

## What the CLI does on your machine

| Surface | Behavior |
| --- | --- |
| Install scripts | The package ships no `preinstall`, `install`, or `postinstall` script, so installing it from the npm registry runs no code from OpenSpec. (`prepare` is still declared; npm runs it only for git and local-directory installs, where it builds from source.) Shell completions are opt-in via `openspec completion install`; the CLI prints a one-line tip about them on its first run. |
| Running other programs | Remaining subprocesses are fixed literals or argument arrays: `git` for store operations, `$EDITOR`/`$VISUAL` for `openspec config edit`, the bundled `sh`/`powershell` installer for `openspec install`, OS preference probes (`ps`, `defaults`/`gsettings`), and user-configured IDE/agent openers for `openspec workset open`. Nothing carrying your input is interpolated into a shell: issue text, editor paths, workset commands, and the store path all travel as argv elements. On Windows, `.cmd` shims are launched through `cross-spawn`, which escapes arguments rather than concatenating them. Previous subprocesses were removed: `feedback` prints a URL instead of probing for or calling the `gh` CLI, and no code path spawns `npm`. |
| Installing software | `openspec update` never runs `npm install -g`; it only prints the package-manager command you would run yourself — it does not execute npm or upgrade the CLI. `openspec install` uses the installer **bundled in the package** against local release files (`OPENSPEC_DOWNLOAD_URL` is a local directory or `file://`); it downloads nothing and every URL scheme is refused. |
| Telemetry | **Off by default.** When enabled: command name, OpenSpec version, and a locally generated random UUID. No file paths, no file contents, no environment, no hostname, and IP capture is explicitly disabled. Opt in with `OPENSPEC_TELEMETRY=1` or `openspec config set telemetry.enabled true`; opt out with `OPENSPEC_TELEMETRY=0` or `DO_NOT_TRACK=1`. It is off in CI automatically. |
| Network | `OPENSPEC_OFFLINE=1` disables every outbound path. There are **no passive update checks**: plain `openspec version` and `openspec update` make no request. The only request is an explicit `openspec version --check`, which asks the npm registry (or GitHub releases for the standalone install) whether a newer CLI exists. That request sends no data about you beyond what any HTTP request reveals, runs only when you ask, and is blocked by `OPENSPEC_OFFLINE`, `OPENSPEC_NO_UPDATE_CHECK`, or `NODE_ENV=test`. `DO_NOT_TRACK`, `OPENSPEC_TELEMETRY`, and `CI` do **not** gate an explicit `--check`. `openspec install` downloads nothing: it runs the installer shipped in this package against local release files. Reading, writing, and validating specs is entirely local. |

## Automated checks

| Tool | Covers |
| --- | --- |
| [CodeQL](https://github.com/Fission-AI/OpenSpec/security/code-scanning) | Static analysis on every push and pull request to `main` |
| [Dependabot](https://github.com/Fission-AI/OpenSpec/security/dependabot) | Dependency advisories plus weekly update pull requests for the CLI, the docs site, and CI actions |
| Dependency review | Blocks a pull request that introduces a high-severity dependency |
| Secret scanning | Enabled on the repository, including push protection |
| `pnpm audit` | Published dependencies are audited on every pull request, on pushes to `main`, and weekly. Advisory on pull requests so an unrelated change is not blocked; failing elsewhere, so a new advisory surfaces even when no dependency changed. Build tooling is always advisory. |
| Pinned actions | Every GitHub Action runs from a commit SHA, so a moved tag cannot change what CI executes |

Alerts are triaged against the threat model above, so a finding in build-only tooling is fixed on the normal update cadence rather than treated as an incident.
