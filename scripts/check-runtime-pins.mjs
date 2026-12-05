// Guard that every runtime dependency in package.json is pinned to an exact
// x.y.z version and that pnpm-lock.yaml's root importer agrees with it.
//
// Fails (exit 1) when:
//   - package.json cannot be read or has no "dependencies" object
//   - any dependency spec is not an exact x.y.z (rejects ^, ~, >, <, *, latest,
//     URLs, workspace:, prereleases)
//   - pnpm-lock.yaml has no importers/: / .: / dependencies: block
//   - the root importer has a non-empty optionalDependencies block
//   - a package.json dependency has no root-importer entry, or its
//     `specifier` or `version` (ignoring a `(peer@…)` suffix) differs from
//     the pin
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

// ---------------------------------------------------------------------------
// Root importer (pnpm lockfile v9)
//
// The block is a fixed-indentation YAML mapping:
//
//   importers:
//
//     .:
//       dependencies:
//         chalk:
//           specifier: 6.0.1
//           version: 6.0.1
//
// `yaml` is deliberately not imported: it is a runtime dependency of the
// published package, not something this script may assume is installed in a
// bare checkout. The parser is line-oriented and only understands this shape;
// anything it cannot find is a hard error, never a silent pass.
// ---------------------------------------------------------------------------

function indentOf(line) {
  return line.length - line.trimStart().length;
}

/** Strip the optional quotes YAML allows around a scalar. */
function unquote(value) {
  const quoted =
    value.length >= 2 &&
    ((value.startsWith("'") && value.endsWith("'")) ||
      (value.startsWith('"') && value.endsWith('"')));
  return quoted ? value.slice(1, -1) : value;
}

/** `name:` or `'@scope/name':` at dependency-entry indentation. */
function parseDependencyKey(line) {
  const match = line.trim().match(/^(?:'([^']+)'|"([^"]+)"|(.+?)):\s*$/);
  if (!match) {
    fail(`cannot parse pnpm-lock.yaml importer dependency key: ${line.trim()}`);
  }
  return match[1] ?? match[2] ?? match[3];
}

function parseRootImporter(lockText) {
  const lines = lockText.split(/\r?\n/);

  const importersAt = lines.findIndex((line) => line.trim() === 'importers:');
  if (importersAt === -1) {
    fail('pnpm-lock.yaml has no "importers:" block');
  }

  let rootAt = -1;
  for (let i = importersAt + 1; i < lines.length; i++) {
    if (lines[i].trim() === '') continue;
    const indent = indentOf(lines[i]);
    if (indent === 0) break; // left the importers section
    if (indent === 2 && lines[i].trim() === '.:') {
      rootAt = i;
      break;
    }
  }
  if (rootAt === -1) {
    fail('pnpm-lock.yaml has no root ".:" importer block');
  }

  // Everything under the root importer, up to the next importer (2-space) or
  // the end of the importers section.
  const block = [];
  for (let i = rootAt + 1; i < lines.length; i++) {
    if (lines[i].trim() !== '' && indentOf(lines[i]) <= 2) break;
    block.push(lines[i]);
  }

  function section(name) {
    const headerAt = block.findIndex(
      (line) => indentOf(line) === 4 && line.trim().startsWith(`${name}:`)
    );
    if (headerAt === -1) {
      return null;
    }

    const inline = block[headerAt].trim().slice(name.length + 1).trim();
    if (inline !== '') {
      if (inline === '{}') {
        return [];
      }
      fail(
        `pnpm-lock.yaml root importer has an unsupported inline "${name}" value: ${inline}`
      );
    }

    const entries = [];
    let current = null;
    for (let i = headerAt + 1; i < block.length; i++) {
      const line = block[i];
      if (line.trim() === '') continue;
      const indent = indentOf(line);
      if (indent <= 4) break; // next section in the same importer
      if (indent === 6) {
        current = { name: parseDependencyKey(line), specifier: null, version: null };
        entries.push(current);
        continue;
      }
      if (indent === 8 && current) {
        const match = line.trim().match(/^(specifier|version):\s*(.*)$/);
        if (match) {
          current[match[1]] = unquote(match[2].trim());
        }
      }
    }
    return entries;
  }

  const dependencies = section('dependencies');
  if (dependencies === null) {
    fail('pnpm-lock.yaml root importer has no "dependencies:" block');
  }

  return { dependencies, optionalDependencies: section('optionalDependencies') ?? [] };
}

const importer = parseRootImporter(lock);

if (importer.optionalDependencies.length > 0) {
  fail(
    'pnpm-lock.yaml root importer has optionalDependencies; pin them explicitly so the lock cannot drift:\n' +
      importer.optionalDependencies.map((entry) => `  ${entry.name}`).join('\n')
  );
}

const importerByName = new Map(
  importer.dependencies.map((entry) => [entry.name, entry])
);

const importerIssues = [];
for (const [name, version] of Object.entries(deps)) {
  const entry = importerByName.get(name);
  if (!entry) {
    importerIssues.push(`  ${name}: no entry in importers['.'].dependencies`);
    continue;
  }
  if (entry.specifier !== version) {
    importerIssues.push(
      `  ${name}: specifier ${JSON.stringify(entry.specifier)} does not equal the package.json pin ${JSON.stringify(version)}`
    );
  }
  // pnpm appends resolved peer suffixes, e.g. `12.1.1(@types/node@22.20.7)`.
  const resolved = entry.version === null ? null : entry.version.split('(')[0].trim();
  if (resolved !== version) {
    importerIssues.push(
      `  ${name}: version ${JSON.stringify(entry.version)} does not resolve to the package.json pin ${JSON.stringify(version)}`
    );
  }
}
if (importerIssues.length) {
  fail(
    "pnpm-lock.yaml root importer does not match package.json pins:\n" +
      importerIssues.join('\n')
  );
}

// Second assertion: the resolved package key must still be present in the
// lock body. pnpm lock v9 lists each resolved package under a key like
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
  'check-runtime-pins: all runtime dependencies are pinned to exact versions that the root importer and pnpm-lock.yaml agree on'
);
