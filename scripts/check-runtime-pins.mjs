// Guard that every runtime dependency in package.json is pinned to an exact
// x.y.z version that is actually present in pnpm-lock.yaml.
//
// Fails (exit 1) when:
//   - package.json cannot be read or has no "dependencies" object
//   - any dependency spec is not an exact x.y.z (rejects ^, ~, >, <, *, latest,
//     URLs, workspace:, prereleases)
//   - a pinned version does not appear for that name in pnpm-lock.yaml
//
// Exits 0 on success.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function fail(message) {
  console.error(`check-runtime-pins: ${message}`);
  process.exit(1);
}

const EXACT = /^\d+\.\d+\.\d+$/;

let pkg;
try {
  pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
} catch (e) {
  fail(`could not read package.json: ${e.message}`);
}

const deps = pkg.dependencies;
if (!deps || typeof deps !== 'object' || Object.keys(deps).length === 0) {
  fail('package.json has no non-empty "dependencies" object');
}

const invalid = [];
for (const [name, spec] of Object.entries(deps)) {
  if (!EXACT.test(spec)) {
    invalid.push(`  ${name}: "${spec}" is not an exact x.y.z version`);
  }
}
if (invalid.length) {
  fail(
    'all runtime dependencies must be pinned to an exact x.y.z version (no ^, ~, >, <, *, latest, URL, workspace:, or prerelease):\n' +
      invalid.join('\n')
  );
}

let lock;
try {
  lock = readFileSync(path.join(root, 'pnpm-lock.yaml'), 'utf8');
} catch (e) {
  fail(`could not read pnpm-lock.yaml: ${e.message}`);
}

// pnpm lock v9 lists each resolved package under a key like
//   brace-expansion@5.0.13:
//   '@inquirer/core@12.1.1(@types/node@22.20.7)':
// so the name@version pair must appear at the start of such a key.
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const missing = [];
for (const [name, version] of Object.entries(deps)) {
  const re = new RegExp(`${esc(name)}@${esc(version)}(?:[(:]|\\s*:)`);
  if (!re.test(lock)) {
    missing.push(`  ${name}@${version}`);
  }
}
if (missing.length) {
  fail(
    'pinned version not found for package in pnpm-lock.yaml:\n' +
      missing.join('\n')
  );
}

console.log(
  'check-runtime-pins: all runtime dependencies are pinned to exact versions present in pnpm-lock.yaml'
);