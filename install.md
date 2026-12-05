# openspec

> OpenSpec gives you and your coding agent a shared, reviewable plan before code is written. This file installs its CLI and sets up your project.

I want you to install OpenSpec and set up my project. Follow the steps below in order, and stop where a step tells you to stop.

OBJECTIVE: Install the OpenSpec CLI globally and initialize the user's project.

DONE WHEN:

- `openspec --version` prints a version number
- the project the user confirmed has an `openspec/` folder created or refreshed by `openspec init`
- the user has been told the exact spelling to invoke OpenSpec in their AI coding tool

TODO:

- [ ] Install this hardened build with the user's confirmation — from this checkout, or from local release files
- [ ] Verify `openspec` is on PATH
- [ ] Confirm which folder to set up, then run `openspec init --tools <ids>` there
- [ ] Report what init actually created and how to invoke it

## 1. Install (local-first)

Run `openspec --version` first. If it already prints a version, the CLI is installed: say so, run `openspec version --check`, offer to run the printed update command, and skip ahead to step 3. Never switch an install method on your own; that leaves two copies competing on PATH.

**This build never downloads an installer.** Do not fetch or pipe `install.sh`, `install.ps1`, or this file from the network. Choose one of these, show the exact commands, and run them only after the user confirms:

**A. From this checkout** (Node.js 22.20.0 or higher):

```bash
pnpm install --frozen-lockfile
pnpm build
npm link
```

**B. Standalone binary from files the user already has.** Put `SHA256SUMS` and the release asset in one directory, then:

```bash
OPENSPEC_DOWNLOAD_URL=/path/to/release-files openspec install
```

`OPENSPEC_DOWNLOAD_URL` must be a local directory (or `file://` URL). A network URL is refused; if the user has no local release files, use option A.

**C. Package manager, only if this fork has been published under its own name.** Use the fork's package name, never upstream `@fission-ai/openspec`: that would install the unforked build.

Run `node --version` before A or C. If Node is missing or older than 22.20.0, don't install Node, switch versions, or reconfigure the user's version manager yourself; stop and leave them with their next move: https://nodejs.org.

Show the exact command and get confirmation before running it; this installs software outside the project.

## 2. PATH

Run `openspec --version`. If the command isn't found, say where it was installed (`npm link` uses npm's global bin folder; the standalone installer prints its folder, `~/.local/bin` by default) and how to add that folder to PATH for the user's shell and OS, then stop until they confirm.

Stop and ask again if the install needs sudo or admin rights, fails with a permissions error, or reports that its global bin directory is missing or unconfigured. Never edit shell startup files (.bashrc, .zshrc, .profile, fish, PowerShell profile), and never run a setup command that edits them; show the change and let the user make it.

## 3. Initialize

Work out where `openspec/` should go, and lead with your best guess rather than an open question: the root of the project the user is working in is almost always right. Name the folder you picked and let them correct it, for example "you're in ~/code/acme-api, so I'll set OpenSpec up there". Prefer the version control root over the current directory, and in a monorepo say which package you chose and why. To target a folder other than the current one, pass it: `openspec init <path> --tools <ids>`.

init creates `openspec/` wherever you point it and won't warn you when that's wrong. If the folder is a home directory, a temp directory, or holds no project at all, stop and ask where the project is.

Then work out which AI coding tools the user works with, and again lead with an inference instead of an open question: you are probably running inside one of them, so name it and ask what else they use, suggesting a few common options (Claude Code, Cursor, Copilot, Codex). Explain that new projects use machine-wide skills by default. Each selected tool can read them across projects, and one `openspec update` refreshes them. If the team wants to share the skills through Git, use `--scope project` and run `openspec update` in each repo that commits them. Map each tool to an id from `openspec init --help` (Copilot is `github-copilot`, Zoo Code is `roocode`). `--tools` takes a comma-separated list, so name all of them.

`openspec init --tools <ids>` deletes leftovers from older OpenSpec versions automatically, without asking, including `opsx-*.md` prompt files in the home directory (Codex keeps them in `~/.codex/prompts`). Before running it, look for those: `.../commands/openspec/` folders, OpenSpec marker blocks in files like CLAUDE.md or AGENTS.md, and home-directory `opsx-*.md` prompts. List whatever you find, say plainly that init will delete these, and wait for a go-ahead; if you find nothing, say so and carry on without asking. An existing `openspec/` folder is not a problem: init refreshes it and leaves specs and changes alone.

Then run: `openspec init --tools <ids>`, adding the path when it isn't the current folder.

## 4. Report

Don't assume what should exist; relay what init actually printed: how many skills it created and where, the config file line, any "Setup required" note, and what to restart or reload. OpenSpec installs skills only, so zero command files is expected, not a failure.

Finish by telling the user how to invoke OpenSpec in their tool, using the "Getting started" line init printed: skills are invoked by name (`/openspec-propose` in most tools, `$openspec-propose` in Codex, `/skill:openspec-propose` in Kimi Code), or the user can ask for the work in plain words.

EXECUTE NOW: Complete the TODO list above to achieve: the OpenSpec CLI installed, this project initialized, and the user told exactly how to invoke OpenSpec in their AI coding tool.

More context for agents: the docs in `docs-lab/` in this checkout.
