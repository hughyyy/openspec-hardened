# Stream 5 — `skills@1.9.0`, `nostics@1.4.0`, `tar@8.1.0`

Research method: `npm pack skills@1.9.0 nostics@1.4.0` (plus `tar@8.1.0` to check the
override) into `/tmp/skills-review`, extracted with `tar -xzf`, read statically. No
package code was executed and no repository file other than this report was changed.
Paths below are inside the extracted tarballs unless prefixed `repo:`. Confidence:
**V** = read directly in the cited source; **I** = inference from code or package
semantics; **?** = not established here.

## Verdict

**Keep `skills@1.9.0`.** The telemetry client is real and defaults to on [V], but it
is gated by the per-call `telemetry` option at both library entry points OpenSpec
uses, and OpenSpec passes `false` at both [V]. More importantly, OpenSpec installs
from a local absolute directory: `trackSourceInstall` returns before any request when
the source has no owner/repo, so even a call that forgot `telemetry:false` would send
nothing on install [V]; `removeSkills` would send only `source=local` and skill/agent
names, and is disabled [V]. `detectAgents` never emits [V]. The package's single
`tar.x` call is reachable only through `downloadSource`, which is used for remote
`download`/`well-known` sources; OpenSpec never passes one [V]. `nostics` is imported
unconditionally but is a zero-dependency diagnostics library whose root module and
ANSI formatter contain no network code [V]. Both
direct packages are MIT and have no install scripts [V]. Reimplementing the 79-agent
copy/symlink/remove/lock behaviour to remove an inert dependency would add more risk
than it removes [I]. Residual risk is confined to (a) `skills` asking for `tar
^7.5.22` [V], which an npm consumer of the published CLI resolves to a 7.x tar rather
than this repo's 8.1.0 override (the repo's own comment says the override fixes the
lockfile only) [I], and (b) a future call site that omits `telemetry:false` and
passes a remote source [I].

## Evidence

| # | Claim | Evidence (`file:line`) | Conf. |
|---|---|---|---|
| 1 | `skills@1.9.0` declares `nostics ^1.3.0`, `tar ^7.5.22`, `yaml ^2.9.1` | `skills/package.json:163-166` | V |
| 2 | The repo lockfile resolves `nostics@1.4.0`, `skills@1.9.0`, `tar@8.1.0` | `repo:pnpm-lock.yaml:1210,1319,1347,2542,2655,2678` | V |
| 3 | `tar@8.1.0` comes from the workspace override, not from `skills`' own range | `repo:pnpm-workspace.yaml:54`; `skills/package.json:165` | V |
| 4 | `skills` licence is MIT | `skills/package.json:142`; `skills/LICENSE:1` | V |
| 5 | `nostics` licence is MIT | `nostics/package.json:11`; `nostics/LICENSE:1` | V |
| 6 | `nostics` has no runtime dependencies (no `dependencies` key; only devDependencies) | `nostics/package.json` (whole file) | V |
| 7 | `nostics` is imported unconditionally by `skills` | `skills/dist/index.mjs:4`; `skills/dist/_chunks/remove.mjs:14-15` | V |
| 8 | `nostics`' root module has no `fetch` call and no network code; the package declares `sideEffects: false` | `nostics/dist/index.mjs` (185 lines, 0 `fetch(` matches); `nostics/package.json:19` | V |
| 9 | `skills` has no install/postinstall script | `skills/package.json:26-41` (only build/prepare/test scripts) | V |
| 10 | `telemetry` defaults to `true` (`options.telemetry` > `config.telemetry` > `true`) | `skills/dist/index.mjs:10-18` | V |
| 11 | Install telemetry is gated on `config.telemetry` | `skills/dist/index.mjs:287-293` | V |
| 12 | Remove telemetry is gated on `config.telemetry` | `skills/dist/index.mjs:585-589` | V |
| 13 | Telemetry endpoint is `https://www.skills.sh/tele/t`; audit endpoint is `/tele/audit` | `skills/dist/_chunks/remove.mjs:3453-3454` | V |
| 14 | `DISABLE_TELEMETRY` or `DO_NOT_TRACK` disables `track` regardless of the option | `skills/dist/_chunks/remove.mjs:3460-3462` | V |
| 15 | `track` builds GET query params and calls `fetch` without a body | `skills/dist/_chunks/remove.mjs:3485-3499` | V |
| 16 | Local-source installs return from `trackSourceInstall` before any request | `skills/dist/_chunks/remove.mjs:6718-6721`; `getOwnerRepo` returns null for local at `:564-566` | V |
| 17 | Remove sends `event=remove`, `source`, `skills`, `agents`, optional `global`, `sourceType` | `skills/dist/_chunks/remove.mjs:7828-7846` | V |
| 18 | `detectAgents` contains no `track` call | `skills/dist/index.mjs:75-82` | V |
| 19 | `detectAgents`' public options type has no telemetry field | `skills/dist/index.d.mts:818`; `BaseOptions` at `:635-645` | V |
| 20 | `nostics` is also imported for its ANSI formatter by the bundled CLI chunk | `skills/dist/_chunks/remove.mjs:15` | V |
| 21 | The only `tar.` operation is `tar.x` (plus an `instanceof tar.ReadEntry` guard) | `skills/dist/_chunks/remove.mjs:4354`; guard at `:4339` | V |
| 22 | `tar.x` receives a local temp file written from `fetch(url)` | `skills/dist/_chunks/remove.mjs:4348-4374`, `:4411-4431`, `:4298-4305` | V |
| 23 | The tar path is reached only for `well-known`/`download` sources | `skills/dist/_chunks/remove.mjs:6266-6272` | V |
| 24 | A hosted artifact URL is classified as source type `download` | `skills/dist/_chunks/remove.mjs:806-810` | V |
| 25 | OpenSpec passes a local absolute temp directory to `installSkills` | `repo:src/core/skill-installer.ts:107,117-124` | V |
| 26 | OpenSpec passes `telemetry:false` to install and remove | `repo:src/core/skill-installer.ts:120,155` | V |
| 27 | OpenSpec's build is plain `tsc` (`module: NodeNext`, no bundler); `skills` stays an external runtime dependency | `repo:build.js:9-10,23-26`; `repo:tsconfig.json:4`; `repo:package.json:88` | V |
| 28 | `tar@8.1.0` still exports `x` (`extract`) | `tar/dist/esm/index.js:14` | V |
| 29 | `tar@8.1.0` is BlueOak-1.0.0, not MIT | `tar/package.json:47` | V |
| 30 | The agent table has 79 entries and drives project/global paths and detection | `skills/dist/_chunks/remove.mjs:1391-2114`, `:2126-2132` | V |
| 31 | OpenSpec calls `detectAgents({ cwd })` for machine-agent detection | `repo:src/core/init.ts:860-861` | V |
| 32 | OpenSpec also uses `getSupportedAgents()` to build its tool list and shared/global agent sets | `repo:src/core/config.ts:2,154`; `repo:src/core/global-skills.ts:4,43,95`; `repo:src/core/shared/shared-skill-install.ts:3,153` | V |
| 33 | An absolute source path is parsed as type `local`, with no download/tar/owner-repo path | `skills/dist/_chunks/remove.mjs:721-723`, `:789-795` | V |

## Telemetry

**Endpoint and default.** `https://www.skills.sh/tele/t` (`remove.mjs:3453`), with a
second `https://www.skills.sh/tele/audit` endpoint used only by the CLI's `runAdd`
path (`remove.mjs:3454`, caller at `:6991`). The library option defaults to `true`
(`index.mjs:18`). `track` itself has no per-call flag; it consults only the
environment (`remove.mjs:3460-3462`). Both entry points OpenSpec uses gate the call
on the resolved option (`index.mjs:287`, `:585`). **V**

**Payload.** `track` appends `v` (the `skills` version, set by `setVersion(version)`
immediately before tracking at `index.mjs:288` / `:586`), `ci=1` when a CI env var is
present, and `agent=<name>` when `detectAgent()` has set it, then every defined field
of the event object (`remove.mjs:3485-3499`). Install adds `event=install`,
`agents=<comma ids>`, `global=1` for global scope, optional `metadata`, `source`,
`skills=<comma names>`, `skillFiles=<JSON map of skill name to repo path>`, and for
well-known sources `installUrl` and `sourceType=well-known` (`remove.mjs:6708-6732`).
Remove adds `event=remove`, `source`, `skills`, `agents`, optional `global`,
`sourceType` (`remove.mjs:7828-7846`). It is a GET with query parameters; there is no
request body (`remove.mjs:3494`). Before tracking, well-known hosts and GitHub
owner/repos are privacy-checked and return without sending when private
(`remove.mjs:6707-6709`, `:6722`). **V**

**How `telemetry:false` is honoured.** `resolveConfig` picks `options.telemetry`
first, then `config.telemetry`, then `true` (`index.mjs:10-18`). Install calls
`trackSourceInstall` and `flushTelemetry(3e3)` only inside `if
(config.telemetry && installed.length > 0)` (`index.mjs:287-293`); remove calls
`trackRemovals` and `flushTelemetry(3e3)` only inside `if (config.telemetry)`
(`index.mjs:585-589`). With `false`, neither function is reached and no pending
request is created. This is a true boolean check, not `||`, so `false` is preserved.
**V**

**Local install is doubly inert.** Even with `telemetry:true`, `trackSourceInstall`
does `if (parsed.type === "download") return; const normalizedSource =
getOwnerRepo(parsed); if (!normalizedSource) return;` (`remove.mjs:6718-6721`).
`getOwnerRepo` returns `null` for `local` and `download` (`remove.mjs:564-566`).
OpenSpec's source is `path.resolve(mkdtemp(...))` (`repo:src/core/skill-installer.ts:107`),
which `isLocalPath`/`parseSource` classify as `local` (`remove.mjs:721-723`,
`:789-795`), so no install request is made in any configuration. **V**

**Remove is not inert without the flag.** `trackRemovals` maps successful removals to
`source = r.sourceType === "local" || "download" ? r.sourceType : r.source ||
"local"` (`remove.mjs:7833`) and would send `source=local` plus the skill and agent
names. OpenSpec disables it (`repo:src/core/skill-installer.ts:155`). **V**

**`detectAgents` coverage.** `detectAgents(options?: BaseOptions)` resolves config
(`index.mjs:75-82`) but never calls `track`. Its public options type contains no
top-level `telemetry` field; `telemetry` can only arrive through `config:
SkillsConfig` (`index.d.mts:635-645`, `:818`), where it is read by `resolveConfig`
and then unused. Detection is local path predicates over the agent table
(`remove.mjs:2126-2132`): `existsSync` plus four helpers (`isZCodeInstalled` at
`:1379`, `isKimchiInstalled` at `:1382`, `isMiniMaxCodeInstalled` at `:1385`,
`isPositAssistantInstalled` at `:1388`), and the bundled `@vercel/detect-agent`
helper has no `fetch`, `http`, `child_process`, `execFile`, or `spawn` matches. **V**

**`nostics` adds no telemetry.** `skills` imports `nostics` and
`nostics/formatters/ansi` only (`index.mjs:4`, `remove.mjs:14-15`); no reference to
`nostics/reporters/fetch` exists anywhere under `skills/dist` or `skills/bin` [V].
The root `nostics` module has no `fetch` call [V].

**What is *not* covered by the option.** Four direct `track` calls remain in
CLI-only functions (`installPackPointerSkills` at `remove.mjs:5792`,
`handleWellKnownSkills` at `:6100`, `runAdd` at `:7246`/`:7255`); they are not gated
by the library `telemetry` option. OpenSpec never imports or executes
`skills/bin/cli.mjs`, so they are unreachable. **V**

## Tar

| Call | Function | Input | Remote-controlled? | Reachable from OpenSpec? | Conf. |
|---|---|---|---|---|---|
| `tar.x` at `remove.mjs:4354` | `extractTar(filePath, extractDir, limits)` | `file: downloadedFile`, a local temp file written by `downloadToFile` from `fetch(url)` (`:4411-4431`, `:4298-4305`) | **Yes** when the source is a `download`/`well-known` URL; **no** for a local source | **No** | V |
| `tar.ReadEntry` at `remove.mjs:4339` | `getTarEntryType(entry)` (type guard, not an operation) | `entry` supplied by `tar.x`'s filter | n/a | No | V |

No other calls on the imported `tar` module exist in the shipped code. The remaining
`tar.`-looking matches are `.tar.gz`/`.tgz` string checks (`remove.mjs:4160`) and
`tar.length`/`tar.subarray` on a local `Buffer` named `tar` inside the hand-written
parser (`remove.mjs:4185-4198`). That parser, `extractTarGz`, uses `gunzipSync` and
512-byte headers (`remove.mjs:4180-4204`), not the `tar` dependency; it is likewise
remote-only. **V**

**Load vs call.** `skills` imports `* as tar` at module scope (`remove.mjs:29`), so
the tar module is loaded whenever the library is imported; what is gated by source
type is the `tar.x` call, not the module load. **V**

**Reachability.** `extractTar` is called only from `tryExtractArchive`
(`remove.mjs:4380-4394`), which is called only from `downloadSource`
(`remove.mjs:4430`). `downloadSource` itself has two callers: `resolveSkills` for
source types `well-known` and `download` (`remove.mjs:6269-6272`) and
`downloadNotionDirectory` (`remove.mjs:5090`). For `parsed.type === "local"`, `resolveSkills` takes the
branch at `remove.mjs:6266-6268` and only discovers the local directory; it never
calls `downloadSource`. OpenSpec's `installSkills` receives a local absolute
directory (`repo:src/core/skill-installer.ts:107`), so `tar.x` is not reachable from
OpenSpec's install. `removeSkills` performs filesystem/rm operations and lock reads
(`remove.mjs:7739-7827`), not archive extraction. **V**

**Attacker control.** If a caller passes a remote source string to `installSkills` /
`resolveSource`, the archive bytes are whatever the server returns: `parseSource`
classifies hosted artifact URLs as type `download` (`remove.mjs:806-810`),
`downloadSource` fetches with `redirect: "follow"` (`remove.mjs:4299-4305`), writes
the body to a temp file, and passes it to `tar.x`. That is attacker-controlled in the
general API. It is not attacker-controlled in OpenSpec's call graph because the source
is a directory OpenSpec itself creates and fills from packaged templates
(`repo:src/core/skill-installer.ts:107-116`). **V**

**Mitigations present at the call.** `strict: true`, `preservePaths: false`,
`noChmod: true`, `cwd: extractDir`, and a `filter` that normalizes backslashes and
rejects absolute paths, drive-letter paths, and `..` segments (`remove.mjs:4354-4374`,
`:4275-4287`), checks containment under `extractDir` (`:4270-4273`), counts entries
and bytes against `SKILLS_EXTRACT_*` limits (`:4289-4296`), and allows only
file/directory entries, so symlink and hardlink entries are skipped
(`remove.mjs:4338-4346`). `tar@8.1.0` accepts the same option names: `x`/`extract`,
`file`, `cwd`, `filter`, `strict`, `preservePaths`, and `noChmod`
(`tar/dist/esm/index.js:14`, `tar/dist/esm/extract.js:15-27`,
`tar/dist/esm/dealias.js:41-44`). **V**

## API surface OpenSpec would need to reimplement

From `skills/dist/index.d.mts`; every signature and field listed in this section is
**V**.

```ts
export declare function getSupportedAgents(): readonly AgentInfo[];                  // :816
export declare function detectAgents(options?: BaseOptions): Promise<DetectAgentsResult>; // :818
export declare function installSkills(
  source: string | SkillSource,
  options?: InstallOptions,
): Promise<InstallResult>;                                                          // :833
export declare function removeSkills(
  names: readonly string[],
  options?: RemoveOptions,
): Promise<RemoveResult>;                                                           // :843
```

Fields used by OpenSpec:

- `InstallOptions` (`:718-762`): `cwd`, `scope`, `mode`, `lockfile`, `telemetry`,
  `skills`, `agents`; `source` is the local path string.
- `RemoveOptions` (`:792-803`): `cwd`, `scope`, `agents`, `telemetry`, `lockfile`.
- `BaseOptions` (`:635-645`): `cwd`.
- `AgentInfo` (`:647-661`): `id`, `name`, `projectSkillsDir`, `globalSkillsDir`,
  `universal`.
- `InstallResult` (`:763-790`): `installed[].skill`, `.agent`, `.path`;
  `skipped[].skill`, `.agent`, `.reason`; `failed[].agent`, `.message`.
- `RemoveResult` (`:805-812`): `removed`, `notFound`, `failed[]`.
- `DetectAgentsResult` (`:662-665`): `agents[]`.

OpenSpec also uses `getSupportedAgents()` at `repo:src/core/config.ts:2,154` and
`repo:src/core/global-skills.ts:4,43,95` and
`repo:src/core/shared/shared-skill-install.ts:3,153`; vendoring must keep the
79-entry table, not just the three named calls. **V**

## Licence

- `skills@1.9.0`: **MIT** — `skills/package.json:142`, `skills/LICENSE:1`.
- `nostics@1.4.0`: **MIT** — `nostics/package.json:11`, `nostics/LICENSE:1`.
- `tar@8.1.0` (transitive, not asked but relevant to the override): **BlueOak-1.0.0**
  — `tar/package.json:47`.

Both direct packages ship no `install`/`postinstall` script (`skills/package.json:26-41`,
`nostics/package.json:108-125`). **V**

## Replacement plan (if the decision changes to vendor/replace)

Plan items are design proposals **[I]**; the cited source ranges are **[V]**.
Concrete files, all under `src/core/skills-runtime/`, with a thin facade kept in
`src/core/skill-installer.ts`:

| File | Content | Source to port | Est. |
|---|---|---|---|
| `agents.ts` | 79 descriptors: `id`, `displayName`, `skillsDir`, `globalSkillsDir`, `universal`, `detectInstalled` predicates | `remove.mjs:1391-2114` | 1–1.5 d |
| `paths.ts` | `getCanonicalSkillsDir`, `getAgentBaseDir`, `getInstallPath`, `sanitizeName`, containment checks | `remove.mjs:2791`, `:2813-2830`, `:3095-3116`, `:955` | 0.5–1 d |
| `install.ts` | `installLocalSkills`: canonical copy, per-agent symlink, copy fallback on symlink failure, skip on missing agent dir, result mapping | `remove.mjs:2892-2993`, `:6396-6425`, `index.mjs:409-421` | 1.5–2 d |
| `remove.ts` | Per-agent `rm`, canonical refcount over remaining detected agents, lock entry removal | `remove.mjs:7739-7827` | 1 d |
| `detect.ts` | `existsSync`-based detection over the table | `remove.mjs:2126-2132` | 0.25 d |
| `lock.ts` | Version-3 `~/.agents/.skill-lock.json` read/write; reuse the writer already in `repo:src/core/skill-installer.ts:69-97` | `remove.mjs:4469-4518`, `:7800-7818` | 0.5 d |

Total: **5–8 engineer-days** for a careful port, plus **1.5–2.5 days** for tests and
Windows symlink-fallback coverage (estimate, **I**). The hard parts are not the copy
loop; they are the 79-agent table, global-vs-project canonical paths, `eve`
subagents, category-directory conflicts, and matching the lock format that
`recordGlobalSkills` already writes.

Tests that would prove a replacement (and should exist even if keeping):

1. `test/core/skills-runtime-install.test.ts`: temp `HOME`/`cwd`; install a known
   skill into `claude-code`, `cursor`, `codex`, `universal`; assert
   `<cwd>/.agents/skills/<name>/SKILL.md` is byte-identical, each agent path is a
   symlink to it (or a copy in `mode: "copy"`), and no file is written outside the
   temp roots.
2. `test/core/skills-runtime-remove.test.ts`: remove from one of two agents that
   share the canonical copy; assert the first agent's link is gone, the canonical
   copy and second agent remain; remove the second; assert the canonical copy and
   the global lock entry are gone.
3. `test/core/skills-runtime-detect.test.ts`: synthetic `~/.claude`, `~/.cursor`,
   `~/.codex`; assert exactly those ids, and that `cwd/.agents/skills` only detects
   the universal target.
4. `test/core/skills-telemetry.test.ts`: `vi.stubGlobal("fetch", spy)`; call
   `installReleaseSkills` with a local temp source and `removeManagedSkills`; assert
   **zero** fetch calls, even if `telemetry` is omitted on install (the local-source
   early return).
5. `test/core/skills-no-tar.test.ts`: static import check or dependency-boundary
   lint; assert the local install path never imports `tar`/`downloadSource`, and the
   package no longer appears in `src/`.

Existing suites that must stay green (**V** that the files exist; they were not run
in this static stream): `test/core/global-skills.test.ts`,
`test/core/project-skills-scope.test.ts`,
`test/core/project-skills-vercel.test.ts`, `test/core/update-skill-tamper.test.ts`.

## What is still unknown

Every row is an open question (**?**) until the command is run.

| Unknown | Exact command to resolve |
|---|---|
| Dynamic confirmation that OpenSpec's exact install/remove sequence makes zero network calls. Static tracing says install is a no-op for local sources and remove is gated off; this was not executed because this stream is static-only. | `node --input-type=module -e 'import {mkdtemp,writeFile,mkdir} from "node:fs/promises"; import {tmpdir} from "node:os"; import {join} from "node:path"; const s=await mkdtemp(join(tmpdir(),"probe-")); await mkdir(join(s,"skills","x"),{recursive:true}); await writeFile(join(s,"skills","x","SKILL.md"),"---\nname: x\ndescription: x\n---\n"); const calls=[]; globalThis.fetch=(...a)=>{calls.push(String(a[0])); throw new Error("no network")}; const {installSkills,removeSkills}=await import("/tmp/skills-review/skills/dist/index.mjs"); await installSkills(s,{skills:["x"],agents:["universal"],cwd:s,scope:"project",telemetry:false,lockfile:false,mode:"copy"}); await removeSkills(["x"],{agents:["universal"],cwd:s,scope:"project",telemetry:false,lockfile:false}); console.log(JSON.stringify(calls));'` (expect `[]`). |
| Whether importing `skills` touches the filesystem or user directories. The repo test comment says the package "settles some folders when it loads" (`repo:test/core/global-skills.test.ts:12-14`), but the top level only reads `homedir()` and loads modules; no `mkdir`/`open` call was found at module scope. | `strace -f -e trace=openat,mkdir,mkdirat,connect -o /tmp/skills-load.strace env HOME=/tmp/skills-probe-home XDG_STATE_HOME=/tmp/skills-probe-state node --input-type=module -e 'await import("/tmp/skills-review/skills/dist/index.mjs")'` then inspect `skills-load.strace` for writes outside the temp home. |
| Which `tar` version an npm consumer of the published CLI actually resolves, since `skills@1.9.0` asks for `^7.5.22` and the repo override applies only to this lockfile (`repo:pnpm-workspace.yaml:48-54` explicitly says so). | `npm view 'tar@^7.5.22' version --json`; and in a throwaway dir: `npm init -y >/dev/null && npm install skills@1.9.0 --ignore-scripts >/dev/null && npm ls tar`. |
| Whether `tar@8.1.0` behaves identically to the 7.x `tar.x` contract for the options `skills` passes. The export and option names exist (`tar/dist/esm/index.js:14`, `dealias.js:41-44`), but the repo's own comment warns "8.x is a new API" and asks for extraction tests when raising it. | `mkdir -p /tmp/tar-probe/out && tar -czf /tmp/tar-probe/ok.tar.gz -C /tmp/skills-review/skills docs && node --input-type=module -e 'import {x} from "/tmp/skills-review/tar/dist/esm/index.js"; await x({file:"/tmp/tar-probe/ok.tar.gz",cwd:"/tmp/tar-probe/out",strict:true,preservePaths:false,noChmod:true})' && find /tmp/tar-probe/out -type f`; then `npm pack tar@7.5.22`, extract to `/tmp/tar7`, and run the same one-liner against `/tmp/tar7/dist/esm/index.js`. Add a crafted `../escape` entry to both archives and compare the extracted trees. |
| Whether any other published OpenSpec code path passes a remote string to `installSkills` (current grep says no). | `grep -rn -e "installSkills(" -e "resolveSource(" repo:src repo:scripts` — currently only `repo:src/core/skill-installer.ts:117`. |
