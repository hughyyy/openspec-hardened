import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import chalk from 'chalk';
import { findCopiesOnPath, samePath } from '../utils/executable-path.js';
import {
  getCliInstallInfo,
  getStandaloneBinaryPath,
  type CliInstallInfo,
} from '../core/version-check.js';

/**
 * `openspec install`: installs the standalone binary (no Node.js needed) from
 * the installer shipped inside this package and a local directory of release
 * files, then says how to retire the package-manager copy. It never downloads
 * code and never removes that copy itself: switching is the user's choice, and
 * so is when.
 */

const RELEASE_VERSION = /^v?\d{1,10}\.\d{1,10}\.\d{1,10}(?:-[0-9A-Za-z.-]{1,64})?$/;

export interface InstallTarget {
  dir: string;
  name: string;
}

/**
 * Where the installer will put the binary. Mirrors install.sh and install.ps1,
 * and is passed to them explicitly so both sides agree. The standalone binary
 * reinstalls itself where it is, under its own name.
 */
export function resolveInstallTarget(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  standalonePath: string | null = getStandaloneBinaryPath()
): InstallTarget {
  const defaultName = platform === 'win32' ? 'openspec.exe' : 'openspec';
  if (env.OPENSPEC_INSTALL_DIR) {
    return { dir: path.resolve(env.OPENSPEC_INSTALL_DIR), name: env.OPENSPEC_INSTALL_NAME || defaultName };
  }
  if (standalonePath) {
    return { dir: path.dirname(standalonePath), name: path.basename(standalonePath) };
  }
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return { dir: path.join(localAppData, 'Programs', 'openspec'), name: defaultName };
  }
  return { dir: path.join(os.homedir(), '.local', 'bin'), name: defaultName };
}

/** The command that removes a package-manager install, or null when there is nothing to remove. */
export function removeCommandFor(install: CliInstallInfo): string | null {
  if (install.scope !== 'global') return null;
  switch (install.packageManager) {
    case 'homebrew':
      return 'brew uninstall openspec';
    case 'npm':
      return 'npm uninstall -g @fission-ai/openspec';
    case 'pnpm':
      return 'pnpm remove -g @fission-ai/openspec';
    case 'yarn':
      return 'yarn global remove @fission-ai/openspec';
    case 'bun':
      return 'bun remove -g @fission-ai/openspec';
    case 'volta':
      return 'volta uninstall @fission-ai/openspec';
    default:
      return null;
  }
}

/** The installer shipped inside this package. */
export function installerScriptPath(platform: NodeJS.Platform = process.platform): string {
  const name = platform === 'win32' ? 'install.ps1' : 'install.sh';
  return fileURLToPath(new URL(`../../scripts/binary/${name}`, import.meta.url));
}

/**
 * Checks the local directory holding the release files. This build never
 * fetches an installer or an asset: a remote source could swap both the
 * binary and its SHA256SUMS, so URLs are refused outright and only a
 * filesystem path (or file:// URL) is accepted.
 */
export function checkLocalSource(label: string, value: string): string {
  let localPath = value;
  if (/^file:\/\//i.test(value)) {
    try {
      localPath = fileURLToPath(value);
    } catch {
      throw new Error(`${label} is not a valid file:// URL: ${value}`);
    }
  } else if (/^[A-Za-z][A-Za-z0-9+.-]*:\/\//.test(value)) {
    throw new Error(`${label} must be a local directory in this build, not a URL: ${value}`);
  }

  const resolved = path.resolve(localPath);
  let stat: fs.Stats;
  try {
    stat = fs.statSync(resolved);
  } catch {
    throw new Error(`${label} does not exist: ${resolved}`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`${label} must be a directory of release files: ${resolved}`);
  }
  return resolved;
}

/** The local release-assets directory this install will use. */
export function localAssetsDir(env: NodeJS.ProcessEnv = process.env): string {
  if (!env.OPENSPEC_DOWNLOAD_URL) {
    throw new Error(
      'This build installs only from local release files. Set OPENSPEC_DOWNLOAD_URL to a directory holding SHA256SUMS and the release asset, or install with your package manager.'
    );
  }
  return checkLocalSource('OPENSPEC_DOWNLOAD_URL', env.OPENSPEC_DOWNLOAD_URL);
}

/**
 * Runs the bundled installer directly. The path is a fixed file inside the
 * package and reaches the child as an argv element, never as shell text.
 */
function runInstaller(scriptPath: string, env: NodeJS.ProcessEnv): Promise<number> {
  const windows = process.platform === 'win32';
  const command = windows ? 'powershell.exe' : 'sh';
  const args = windows
    ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptPath]
    : [scriptPath];
  const { promise, resolve, reject } = Promise.withResolvers<number>();
  const child = spawn(command, args, {
    stdio: 'inherit',
    env,
  });
  child.on('error', reject);
  child.on('close', (code) => resolve(code ?? 1));
  return promise;
}

export async function installStandalone(options: { version?: string } = {}): Promise<void> {
  const { version } = options;
  if (version && version !== 'latest' && !RELEASE_VERSION.test(version)) {
    throw new Error(`Not a release version: ${version}. Use one like 1.15.0, or leave it out for the latest.`);
  }

  const assetsDir = localAssetsDir();
  const scriptPath = installerScriptPath();
  if (!fs.existsSync(scriptPath)) {
    throw new Error(`The bundled installer is missing: ${scriptPath}`);
  }

  const target = resolveInstallTarget();
  const exitCode = await runInstaller(scriptPath, {
    ...process.env,
    OPENSPEC_LOCAL_ONLY: '1',
    OPENSPEC_DOWNLOAD_URL: assetsDir,
    OPENSPEC_INSTALL_DIR: target.dir,
    OPENSPEC_INSTALL_NAME: target.name,
    ...(version && version !== 'latest' ? { OPENSPEC_VERSION: version } : {}),
  });
  if (exitCode !== 0) {
    throw new Error(`The standalone install did not finish (installer: ${scriptPath}).`);
  }

  const installedPath = path.join(target.dir, target.name);
  const defaultName = process.platform === 'win32' ? 'openspec.exe' : 'openspec';
  // A custom file name is never what `openspec` on PATH finds, so skip that check.
  const first = target.name === defaultName ? findCopiesOnPath()[0] : undefined;
  const runsStandalone = first !== undefined && samePath(first, installedPath);
  // Run from a package manager, the old copy stays until the user removes it.
  const remove = getStandaloneBinaryPath() ? null : removeCommandFor(getCliInstallInfo());

  console.log();
  if (runsStandalone) {
    console.log('openspec now runs the standalone copy.');
  } else if (first) {
    console.log(`${first} comes first on your PATH, so it still runs.`);
  } else if (target.name === defaultName) {
    console.log('Open a new terminal so it picks up the new PATH.');
  }
  if (remove) {
    console.log(runsStandalone ? 'To remove your package-manager copy:' : 'To switch, remove your package-manager copy:');
    console.log(chalk.cyan(`  ${remove}`));
  }
  console.log(chalk.dim("Check with 'openspec version'; it shows (standalone)."));
}
