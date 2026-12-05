// Exercises the real src/commands/install-standalone.ts: local-source checks,
// bundled installer path, and one end-to-end install against a dummy asset.
// No network, no elevated permissions, no writes outside a temp directory.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const mod = await import(
  pathToFileURL(path.join(repo, 'src/commands/install-standalone.ts')).href
);
const { checkLocalSource, installerScriptPath, localAssetsDir, installStandalone } = mod;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'os-installer-verify-'));
let failed = 0;
function pass(name) { console.log(`PASS ${name}`); }
function fail(name, detail) { failed++; console.log(`FAIL ${name}${detail ? `: ${detail}` : ''}`); }
function expect(name, fn, expected) {
  try {
    const actual = fn();
    actual === expected ? pass(name) : fail(name, `${actual} !== ${expected}`);
  } catch (error) {
    fail(name, `threw ${error.message}`);
  }
}
function expectThrow(name, fn, fragment) {
  try {
    fn();
    fail(name, 'did not throw');
  } catch (error) {
    error.message.includes(fragment) ? pass(name) : fail(name, error.message);
  }
}

expect('bundled install.sh exists', () => fs.existsSync(installerScriptPath('linux')), true);
expect('bundled install.ps1 exists', () => fs.existsSync(installerScriptPath('win32')), true);
expect('plain directory accepted', () => checkLocalSource('X', root), path.resolve(root));
expect('file:// accepted', () => checkLocalSource('X', pathToFileURL(root).href), path.resolve(root));
expect('localAssetsDir resolves', () => localAssetsDir({ OPENSPEC_DOWNLOAD_URL: root }), path.resolve(root));

for (const url of ['https://example.com/x', 'http://127.0.0.1:8765', 'ftp://x/y']) {
  expectThrow(`refuses ${url}`, () => checkLocalSource('X', url), 'local directory');
}
const file = path.join(root, 'SHA256SUMS');
fs.writeFileSync(file, '');
expectThrow('refuses a file', () => checkLocalSource('X', file), 'must be a directory');
expectThrow('requires OPENSPEC_DOWNLOAD_URL', () => localAssetsDir({}), 'local release files');

// End to end: dummy asset, bundled installer, local checksum.
const assets = path.join(root, 'assets');
const bin = path.join(root, 'bin');
fs.mkdirSync(assets);
fs.mkdirSync(bin);
const bytes = Buffer.from('#!/bin/sh\necho "2.3.0-hardened"\n');
fs.writeFileSync(path.join(assets, 'openspec-linux-x64'), bytes, { mode: 0o755 });
const digest = createHash('sha256').update(bytes).digest('hex');
fs.writeFileSync(path.join(assets, 'SHA256SUMS'), `${digest}  openspec-linux-x64\n`);

process.env.OPENSPEC_DOWNLOAD_URL = assets;
process.env.OPENSPEC_INSTALL_DIR = bin;
process.env.OPENSPEC_INSTALL_NAME = 'openspec';
const originalLog = console.log;
console.log = () => {};
try {
  await installStandalone();
} catch (error) {
  console.log = originalLog;
  fail('end-to-end install', error.message);
} finally {
  console.log = originalLog;
}
try {
  const version = execFileSync(path.join(bin, 'openspec'), ['--version'], { encoding: 'utf8' }).trim();
  version === '2.3.0-hardened'
    ? pass('end-to-end local install')
    : fail('end-to-end local install', `version ${version}`);
} catch (error) {
  fail('end-to-end local install', error.message);
}

// A bad version is rejected before anything is read.
try {
  await installStandalone({ version: '1.2.3; rm -rf /' });
  fail('rejects a bad version');
} catch (error) {
  error.message.includes('Not a release version')
    ? pass('rejects a bad version')
    : fail('rejects a bad version', error.message);
}

fs.rmSync(root, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
