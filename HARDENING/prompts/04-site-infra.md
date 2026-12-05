# Stream 4 — docs-site font, dev images, listener regression test

Repository: `/mnt/vmshare/05-research/spec-factory-audit/forks/openspec-hardened`
Branch: `hardened`. Do **not** commit, checkout, reset, or merge. Other workers are editing other
files in this same worktree; ignore their changes.

## Target (sole-writer files)

- `website/app/layout.tsx`
- `website/app/global.css`
- `website/components/mermaid.tsx`
- `.devcontainer/devcontainer.json`
- `.actrc`
- `test/core/no-network-listener.test.ts` (new)
- `HARDENING/STREAM-site-infra.md` (your report)

**Non-goals:** `website/package.json`, `website/pnpm-lock.yaml`, root `package.json`, source under
`src/` other than the new test, docs.

## Change

1. **Remove the Google font dependency (OS-013).** Delete `import { Inter } from 'next/font/google'`
   and the `Inter({...})` call in `website/app/layout.tsx`; remove `inter.className` from the body.
   Set a system font stack in `website/app/global.css` for the body (e.g.
   `font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;`).
   The docs site must build with no external font request.
2. **Mermaid font strip.** `beautiful-mermaid` injects a `fonts.googleapis.com` `@import` into its
   SVG. Keep the defensive strip in `website/components/mermaid.tsx`, but update the comment to say
   it defends against the upstream emitter; do not rely on it for the site's font.
3. **Dev images (OS-012).** Pin the devcontainer image and both `ghcr.io/devcontainers/features/*`
   entries to digests. Use `docker manifest inspect`, `crane digest`, or `skopeo inspect` if one is
   installed. If none is available, do not invent a digest: pin the feature versions to exact tags
   if known, and record the exact command the owner must run in the report. pnpm is already pinned to
   `10.34.5`; keep it. Do not re-add the `~/.ssh` mount.
4. **Act runner.** Pin `.actrc` to a digest if a tool is available; otherwise record the command and
   leave the tag, clearly noted.
5. **Listener regression test (OS-016).** Add `test/core/no-network-listener.test.ts` that walks
   `src/**/*.ts` (excluding comments is not required) and fails if it finds `createServer(` or
   `.listen(`. Keep the regex narrow enough not to match `listener` identifiers: use
   `/\.listen\s*\(/` and `/\bcreateServer\s*\(/`. Add a short comment naming the invariant.

## Acceptance

- `grep -rn "next/font/google\|fonts.googleapis.com" website/app website/components` → only the
  defensive comment/regex in `mermaid.tsx`; no import.
- `node --check test/core/no-network-listener.test.ts` passes.
- `node -e "JSON.parse(...)"` is not possible for JSONC; verify the devcontainer by eye and say so.
- `HARDENING/STREAM-site-infra.md` lists exact digests applied or the exact commands still needed.
- Do **not** run `pnpm install`, `pnpm test`, `pnpm build`, or a Docker build.

# Routing & plumbing

- Tier: fast
- Primary: `huggingface/deepseek-ai/DeepSeek-V4-Flash-0731`
- Fallback: `openrouter/deepseek/deepseek-v4-flash-0731`
- Thinking: default for tier
- Role: generate
- Estimated cost: 10–18k input / 3–6k output, 5–12 min
- Why this tier: the changes are mechanical; the only judgement is whether a digest tool exists,
  and the prompt fixes the fallback.
- Outputs: code edits above + `HARDENING/STREAM-site-infra.md`
