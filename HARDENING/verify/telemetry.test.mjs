// Exercises the real src/telemetry gate: default off, explicit opt-in, opt-out
// precedence, CI, and config opt-in/opt-out. No network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'os-telemetry-verify-'));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.XDG_CONFIG_HOME = home;
process.env.APPDATA = path.join(home, 'appdata');

const { isTelemetryEnabled } = await import(
  pathToFileURL(path.join(repo, 'src/telemetry/index.ts')).href
);

const configDir = path.join(home, 'openspec');
const configFile = path.join(configDir, 'config.json');
fs.mkdirSync(configDir, { recursive: true });

let failed = 0;
function check(name, actual, expected) {
  const ok = actual === expected;
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}: ${actual} (expected ${expected})`);
}
function env(vars) {
  delete process.env.OPENSPEC_TELEMETRY;
  delete process.env.DO_NOT_TRACK;
  delete process.env.CI;
  delete process.env.OPENSPEC_OFFLINE;
  Object.assign(process.env, vars);
}
function config(value) {
  fs.writeFileSync(configFile, typeof value === 'string' ? value : JSON.stringify(value));
}

env({});
config({});
check('default (no env, no config)', isTelemetryEnabled(), false);

env({ OPENSPEC_TELEMETRY: '1' });
check('OPENSPEC_TELEMETRY=1', isTelemetryEnabled(), true);
env({ OPENSPEC_TELEMETRY: 'true' });
check('OPENSPEC_TELEMETRY=true', isTelemetryEnabled(), true);
env({ OPENSPEC_TELEMETRY: '0' });
check('OPENSPEC_TELEMETRY=0', isTelemetryEnabled(), false);
env({ OPENSPEC_TELEMETRY: 'off' });
check('OPENSPEC_TELEMETRY=off', isTelemetryEnabled(), false);
env({ OPENSPEC_TELEMETRY: '1', DO_NOT_TRACK: '1' });
check('DO_NOT_TRACK wins over opt-in', isTelemetryEnabled(), false);
env({ OPENSPEC_TELEMETRY: '1', CI: '1' });
check('CI wins over opt-in', isTelemetryEnabled(), false);
env({ OPENSPEC_TELEMETRY: '1', CI: 'false' });
check('CI=false allows opt-in', isTelemetryEnabled(), true);
env({ OPENSPEC_TELEMETRY: '1', OPENSPEC_OFFLINE: '1' });
check('OPENSPEC_OFFLINE=1 wins over opt-in', isTelemetryEnabled(), false);
env({ OPENSPEC_TELEMETRY: '1', OPENSPEC_OFFLINE: '0' });
check('OPENSPEC_OFFLINE=0 allows opt-in', isTelemetryEnabled(), true);

env({});
config({ telemetry: { enabled: true } });
check('config enabled:true', isTelemetryEnabled(), true);
config({ telemetry: { enabled: false } });
check('config enabled:false', isTelemetryEnabled(), false);
config({ telemetry: { anonymousId: 'id-only' } });
check('config without enabled', isTelemetryEnabled(), false);
config({});
check('empty config', isTelemetryEnabled(), false);
config('not json');
check('invalid JSON', isTelemetryEnabled(), false);
config({ telemetry: { enabled: true } });
env({ OPENSPEC_TELEMETRY: '0' });
check('env off beats config true', isTelemetryEnabled(), false);

fs.rmSync(home, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
