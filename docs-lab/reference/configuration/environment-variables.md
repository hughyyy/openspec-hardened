# Environment variables

> Every environment variable OpenSpec reads.

## OPENSPEC_TELEMETRY

Telemetry is off by default. Set `OPENSPEC_TELEMETRY=1` (`true`, `yes`, or `on` also work) to opt in. Any other value — including `0`, `false`, `off`, or an empty string — disables it. The setting is read as a hard override, so `OPENSPEC_TELEMETRY=0` wins over a config file with `telemetry.enabled: true`.

When enabled, the CLI sends the command name, its own version, and a random local UUID. It does not send arguments, paths, file contents, the environment, or the hostname, and IP capture is explicitly disabled.

## DO_NOT_TRACK

Set to any value other than an explicit off-value (`0`, `false`, `no`, `off`, or empty) to disable telemetry, regardless of `OPENSPEC_TELEMETRY` or the config file. This is the cross-tool standard, so it also suppresses telemetry even when you opt in. It does **not** gate an explicit `openspec version --check`.

## OPENSPEC_NO_UPDATE_CHECK

Set to any value to block all version checks, including an explicit `openspec version --check` (there are no passive checks left to skip). Useful on air-gapped hosts; `OPENSPEC_OFFLINE` is the broader master switch that also blocks it.

## OPENSPEC_OFFLINE

Set to `1` (or any value except `0`, `false`, `no`, `off`, or empty) to disable every outbound path: telemetry, update checks, and any future network feature. It is the master switch, so an opt-in elsewhere does not override it.

## XDG_CONFIG_HOME and XDG_DATA_HOME

## OPENSPEC_SKILLS_SCOPE

Set to `global` or `project` to choose where `openspec init` installs skills for a new repo. An explicit `--scope` takes precedence. Existing repo skills stay in place.

For a CI job that needs agent skills in its checkout:

```bash
OPENSPEC_SKILLS_SCOPE=project openspec init --tools claude
```

A validation-only job can run `openspec validate --all` directly.
