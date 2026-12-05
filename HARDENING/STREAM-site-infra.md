# Stream 4 — docs-site font, dev images, listener regression test

Repo: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened` (branch `hardened`).
Scope: `website/app/layout.tsx`, `website/app/global.css`, `website/components/mermaid.tsx`,
`.devcontainer/devcontainer.json`, `.actrc`, `test/core/no-network-listener.test.ts` (new), this
report. Nothing committed; other streams' files were left untouched.

## OS-013 — Google font removed

`website/app/layout.tsx` no longer imports or instantiates `Inter`:

- Removed `import { Inter } from 'next/font/google';` and the `Inter({ subsets: ['latin'] })` call.
- Removed `inter.className` from `<html>`; the metadata and body are unchanged.
- `website/app/global.css` now sets a system font stack on `body`
  (`ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`),
  placed after the `@import`s so it wins over the Fumadocs preset with no external font request.

`website/components/mermaid.tsx`: the `fonts.googleapis.com` `@import` strip is kept byte-for-byte;
the comment now states it is a defensive strip against beautiful-mermaid's upstream emitter and does
not supply the site's font. The regex is untouched.

## OS-012 — dev images pinned to digests

Tools found: `podman manifest inspect` (docker/crane/skopeo/regctl are not installed) and direct
registry API calls via `curl` for the canonical `Docker-Content-Digest`. Every digest below was
cross-checked: `sha256sum` of the fetched manifest body equals the `Docker-Content-Digest` header
(and `podman manifest inspect <ref>@<digest>` output for the image).

| Ref (before) | Pin applied (after) | Type | Verified version |
| --- | --- | --- | --- |
| `mcr.microsoft.com/devcontainers/typescript-node:1-22-bookworm` | `…@sha256:7c2e711a4f7b02f32d2da16192d5e05aa7c95279be4ce889cff5df316f251c1d` | OCI index (amd64, arm64 + attestations) | n/a (image) |
| `ghcr.io/devcontainers/features/git:1` | `…@sha256:fd75977de13a9979000e0e78baf949adb0ca71d2398995fa22e0a36d7e7e7fe2` | devcontainers image manifest | `1.3.8` (`dev.containers.metadata`) |
| `ghcr.io/devcontainers/features/github-cli:1` | `…@sha256:bd7ab48a832228f633239277552c30b353867fef2e5b037e064b4e64f0b843f2` | devcontainers image manifest | `1.1.3` (`dev.containers.metadata`) |

The feature refs were pinned to the **single devcontainers image manifest** (not the collection
index) — the devcontainers CLI resolves `@sha256:` feature refs by fetching
`/v2/<owner>/<repo>/manifests/<digest>` and rejects anything whose config media type is not
`application/vnd.devcontainers`, so an index digest would break feature resolution. Feature
`version` properties were set to the exact version each digest carries (`1.3.8`, `1.1.3`) instead of
`latest`; `ppa: true` on git is kept. pnpm stays pinned at `10.34.5`; the `~/.ssh` mount was not
re-added. A short comment in the file records how to reproduce.

**Reproduce/verify commands (owner can rerun):**

```
# devcontainer image (index digest)
podman manifest inspect mcr.microsoft.com/devcontainers/typescript-node:1-22-bookworm
curl -sI -H 'Accept: application/vnd.oci.image.index.v1+json' \
  https://mcr.microsoft.com/v2/devcontainers/typescript-node/manifests/1-22-bookworm \
  | grep -i docker-content-digest

# features (per-arch devcontainers manifest + version)
T=$(curl -s "https://ghcr.io/token?scope=repository:devcontainers/features/git:pull" | jq -r .token)
curl -s -H "Authorization: Bearer $T" -H 'Accept: application/vnd.oci.image.manifest.v1+json' \
  -D - https://ghcr.io/v2/devcontainers/features/git/manifests/1 | grep -i docker-content-digest
# same for github-cli; version from .annotations['dev.containers.metadata']
```

## Act runner pinned

`.actrc` now maps `ubuntu-latest` to `catthehacker/ubuntu@sha256:56b783ee801cafa8461172f811f43e42bd284151c16338b3f13d1ea889ba8277`
— the `act-latest` tag's OCI index (amd64 + arm64), verified the same way (header
`Docker-Content-Digest` == `sha256sum` of the fetched index body). Command the owner can rerun:

```
podman manifest inspect ghcr.io/catthehacker/ubuntu:act-latest
curl -sI -H 'Accept: application/vnd.oci.image.index.v1+json' \
  -H "Authorization: Bearer $(curl -s 'https://ghcr.io/token?scope=repository:catthehacker/ubuntu:pull' | jq -r .token)" \
  https://ghcr.io/v2/catthehacker/ubuntu/manifests/act-latest | grep -i docker-content-digest
```

## OS-016 — listener regression test

New `test/core/no-network-listener.test.ts` walks `src/**/*.ts` (recursive, skipping
`node_modules`/`dist`) and fails the suite listing `file:line` if it finds `/\bcreateServer\s*\(/`
or `/\.listen\s*\(/` (word-boundary and leading-dot keep `listener`/`createServerless` from
matching). A comment names the invariant: the CLI is a local tool and must never open a socket of
its own. The patterns cannot match this test file, which lives under `test/`, not `src/`, and the
regexes are the narrow forms the brief specified.

## Acceptance status

- `node --check test/core/no-network-listener.test.ts` → passes ✓
- `grep -rn "next/font/google\|fonts.googleapis.com" website/app website/components` → single hit:
  the defensive comment in `website/components/mermaid.tsx:7` (the regex itself uses escaped dots,
  so it does not literally contain `fonts.googleapis.com`); no import anywhere ✓
- Whole-`website` sweep for `next/font`/`Inter` (`.ts/.tsx/.css/.mjs/.js`, excluding
  `node_modules`) → no other references ✓
- `src/` greps for both forbidden patterns → no matches (the check the new test performs) ✓
- Devcontainer: JSONC cannot be `JSON.parse`-checked, so verified **by eye** line-by-line — all
  braces/commas balanced, digest refs in the image and both feature keys, `ppa: true` preserved,
  versions `1.3.8`/`1.1.3`, pnpm `10.34.5` intact, no `~/.ssh` mount. Assist: a comment-strip +
  `JSON.parse` smoke in `node` also parsed it and confirmed exactly those values ✓
- Not run, per the brief: `pnpm install`, `pnpm test`, `pnpm build`, any Docker build, no commit ✓
