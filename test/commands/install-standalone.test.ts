import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  installStandalone,
  checkLocalSource,
  installerScriptPath,
  localAssetsDir,
  removeCommandFor,
  resolveInstallTarget,
} from '../../src/commands/install-standalone.js';
import { findCopiesOnPath } from '../../src/utils/executable-path.js';

describe('openspec install', () => {
  describe('resolveInstallTarget', () => {
    it('uses the installers\' default folder', () => {
      expect(resolveInstallTarget({}, 'darwin', null)).toEqual({
        dir: path.join(os.homedir(), '.local', 'bin'),
        name: 'openspec',
      });
      expect(resolveInstallTarget({ LOCALAPPDATA: 'C:\\Users\\a\\AppData\\Local' }, 'win32', null)).toEqual({
        dir: path.join('C:\\Users\\a\\AppData\\Local', 'Programs', 'openspec'),
        name: 'openspec.exe',
      });
    });

    it('reinstalls the standalone binary where it is, under its own name', () => {
      const binary = path.join(os.tmpdir(), 'tools', 'openspec-linux-x64');
      expect(resolveInstallTarget({}, 'linux', binary)).toEqual({
        dir: path.dirname(binary),
        name: 'openspec-linux-x64',
      });
    });

    it('honors OPENSPEC_INSTALL_DIR and resolves it to an absolute folder', () => {
      expect(resolveInstallTarget({ OPENSPEC_INSTALL_DIR: 'relative/bin' }, 'linux', '/x/openspec')).toEqual({
        dir: path.resolve('relative/bin'),
        name: 'openspec',
      });
    });
  });

  describe('removeCommandFor', () => {
    const global = (packageManager: string | null, location = '/usr/lib/node_modules/@fission-ai/openspec') =>
      ({ location, packageManager, scope: 'global' }) as Parameters<typeof removeCommandFor>[0];

    it('names the uninstall command of the package manager that owns the copy', () => {
      expect(removeCommandFor(global('npm'))).toBe('npm uninstall -g @fission-ai/openspec');
      expect(removeCommandFor(global('pnpm'))).toBe('pnpm remove -g @fission-ai/openspec');
      expect(removeCommandFor(global('yarn'))).toBe('yarn global remove @fission-ai/openspec');
      expect(removeCommandFor(global('bun'))).toBe('bun remove -g @fission-ai/openspec');
      expect(removeCommandFor(global('volta'))).toBe('volta uninstall @fission-ai/openspec');
    });

    it('sends the Homebrew formula to brew', () => {
      const cellar = '/opt/homebrew/Cellar/openspec/1.14.3/libexec/lib/node_modules/@fission-ai/openspec';
      expect(removeCommandFor(global('homebrew', cellar))).toBe('brew uninstall openspec');
    });

    it('suggests no npm command for a Nix store copy (#2186)', () => {
      const store = '/nix/store/abc123-openspec-2.1.0/lib/node_modules/@fission-ai/openspec';
      expect(removeCommandFor(global('nix', store))).toBeNull();
    });

    it('suggests nothing for copies that are not a global install', () => {
      expect(removeCommandFor({ location: '/p/node_modules/@fission-ai/openspec', packageManager: 'npm', scope: 'project' })).toBeNull();
      expect(removeCommandFor({ location: '/repo', packageManager: null, scope: 'source' })).toBeNull();
      expect(removeCommandFor({ location: null, packageManager: null, scope: 'standalone' })).toBeNull();
    });
  });

  describe('findCopiesOnPath', () => {
    let root: string;
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-path-'));
    });
    afterEach(() => {
      fs.rmSync(root, { recursive: true, force: true });
    });

    const place = (dir: string, name: string, mode = 0o755) => {
      fs.mkdirSync(path.join(root, dir), { recursive: true });
      fs.writeFileSync(path.join(root, dir, name), '', { mode });
      return path.join(root, dir, name);
    };

    it.skipIf(process.platform === 'win32')('lists runnable copies in PATH order, once each', () => {
      const first = place('a', 'openspec');
      place('b', 'openspec', 0o644); // not executable: a shell skips it
      const second = place('c', 'openspec');
      const pathValue = ['a', 'missing', 'b', 'c', 'a'].map((dir) => path.join(root, dir)).join(path.delimiter);

      expect(findCopiesOnPath(pathValue, 'linux')).toEqual([first, second]);
    });

    it('finds the Windows executable and npm\'s .cmd shim', () => {
      const exe = place('a', 'openspec.exe');
      const shim = place('b', 'openspec.cmd');
      const pathValue = [path.join(root, 'a'), path.join(root, 'b')].join(path.delimiter);

      expect(findCopiesOnPath(pathValue, 'win32')).toEqual([exe, shim]);
    });
  });

  describe('installerScriptPath', () => {
    it('points at the installer shipped inside the package', () => {
      expect(installerScriptPath('linux')).toMatch(/scripts[\\/]binary[\\/]install\.sh$/);
      expect(installerScriptPath('win32')).toMatch(/scripts[\\/]binary[\\/]install\.ps1$/);
      expect(fs.existsSync(installerScriptPath('linux'))).toBe(true);
      expect(fs.existsSync(installerScriptPath('win32'))).toBe(true);
    });
  });

  describe('checkLocalSource', () => {
    let root: string;
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-assets-'));
    });
    afterEach(() => {
      fs.rmSync(root, { recursive: true, force: true });
    });

    it('accepts a local directory, as a plain path or a file:// URL', () => {
      expect(checkLocalSource('X', root)).toBe(path.resolve(root));
      expect(checkLocalSource('X', pathToFileURL(root).href)).toBe(path.resolve(root));
    });

    it.each([
      'https://mirror.example.com/openspec/',
      'http://127.0.0.1:8765',
      'http://localhost:9/x',
      'ftp://localhost/',
      'not a url',
    ])('refuses the network source %s', (unsafe) => {
      expect(() => checkLocalSource('OPENSPEC_DOWNLOAD_URL', unsafe)).toThrow();
    });

    it('refuses a path that does not exist, and a file', () => {
      const missing = path.join(root, 'missing');
      expect(() => checkLocalSource('X', missing)).toThrow('does not exist');
      const file = path.join(root, 'SHA256SUMS');
      fs.writeFileSync(file, '');
      expect(() => checkLocalSource('X', file)).toThrow('must be a directory');
    });
  });

  describe('localAssetsDir', () => {
    it('requires OPENSPEC_DOWNLOAD_URL: this build never downloads', () => {
      expect(() => localAssetsDir({})).toThrow('local release files');
    });

    it('returns the resolved local directory', () => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'openspec-assets-'));
      try {
        expect(localAssetsDir({ OPENSPEC_DOWNLOAD_URL: root })).toBe(path.resolve(root));
      } finally {
        fs.rmSync(root, { recursive: true, force: true });
      }
    });
  });

  it('refuses a version that is not a release version, before downloading anything', async () => {
    await expect(installStandalone({ version: '1.2.3; rm -rf /' })).rejects.toThrow('Not a release version');
    await expect(installStandalone({ version: 'main' })).rejects.toThrow('Not a release version');
  });
});
