import { describe, expect, it } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// Invariant: the CLI is a local tool and must never open a network socket of
// its own. A stray `createServer()` or `.listen()` in src/ would make runs
// hang on an unexpected server, so this sweep fails the suite the moment one
// appears. The patterns stay narrow — a leading dot for `.listen(` and a word
// boundary before `createServer(` — so identifiers like `listener` or
// `createServerless` never match.
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SRC = path.join(REPO_ROOT, 'src');

const CREATE_SERVER = /\bcreateServer\s*\(/;
const LISTEN = /\.listen\s*\(/;

function* walkTsFiles(dir: string): Generator<string> {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') {
        continue;
      }
      yield* walkTsFiles(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      yield fullPath;
    }
  }
}

describe('no network listener', () => {
  it('keeps createServer( and .listen( out of src/', () => {
    const offenders: string[] = [];

    for (const filePath of walkTsFiles(SRC)) {
      const lines = fs.readFileSync(filePath, 'utf-8').split('\n');
      lines.forEach((line, index) => {
        if (CREATE_SERVER.test(line) || LISTEN.test(line)) {
          offenders.push(
            `${path.relative(REPO_ROOT, filePath)}:${index + 1}: ${line.trim()}`
          );
        }
      });
    }

    expect(offenders, `network listener found in src/:\n${offenders.join('\n')}`).toEqual([]);
  });
});
