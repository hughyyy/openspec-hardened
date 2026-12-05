import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import { FileSystemUtils } from '../utils/file-system.js';
import { isOffline } from './offline.js';
import { findCopiesOnPath, samePath } from '../utils/executable-path.js';

const require = createRequire(import.meta.url);
const { name: PACKAGE_NAME, version: OPENSPEC_VERSION } = require('../../package.json');

const DEFAULT_REGISTRY = 'https://registry.npmjs.org';
const REQUEST_TIMEOUT_MS = 1500;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_REDIRECTS = 3;

/**
 * A version we are willing to print. The registry only ever serves SemVer here,
 * so anything else is either a broken mirror or a hostile response — and since
 * this string lands in the terminal next to an install command, an unvalidated
 * one could smuggle ANSI cursor controls and repaint the lines around it.
 */
const SAFE_VERSION = /^\d{1,10}\.\d{1,10}\.\d{1,10}(?:-[0-9A-Za-z.-]{1,64})?(?:\+[0-9A-Za-z.-]{1,64})?$/;

let standaloneBinaryPath: string | null = null;

/**
 * Called by the standalone binary's entry point. That copy has no package
 * manager behind it, so a package-manager command is the wrong upgrade advice.
 */
export function markStandaloneBinary(executablePath: string): void {
  standaloneBinaryPath = executablePath;
}

/** The standalone binary's own path, or null when running from a package. */
export function getStandaloneBinaryPath(): string | null {
  return standaloneBinaryPath;
}

/**
 * `openspec install` reinstalls the standalone binary where it already is,
 * under its own name, so the new copy cannot end up shadowed by the old one.
 * Spelled with the full path when `openspec` on PATH is some other copy.
 * Null when this is not the binary.
 */
function standaloneUpgradeCommand(): string | null {
  if (!standaloneBinaryPath) return null;
  const first = findCopiesOnPath()[0];
  if (first && samePath(first, standaloneBinaryPath)) return 'openspec install';
  return process.platform === 'win32'
    ? `& '${standaloneBinaryPath.replace(/'/g, "''")}' install`
    : `'${standaloneBinaryPath.replace(/'/g, `'\\''`)}' install`;
}

/**
 * Passive checks are off entirely: `openspec update` and plain
 * `openspec version` make no request. Only an explicit
 * `openspec version --check` (`requested === true`) may reach the network.
 *
 * The hard gates still stop even that request: the update-check opt-out, the
 * test guard, and the master offline switch. CI and telemetry signals are not
 * consulted — a requested check is the user asking for exactly this one
 * request, and no passive check exists for them to suppress.
 */
function isCheckEnabled(requested: boolean): boolean {
  if (process.env.OPENSPEC_NO_UPDATE_CHECK !== undefined) return false;
  if (process.env.NODE_ENV === 'test') return false;
  if (isOffline()) return false;
  return requested === true;
}

/**
 * The configured registry, if npm exported one. Not trustworthy: npm exports
 * every config source it read, including a `registry=` line in a
 * repository-local .npmrc that travels with a clone.
 */
function configuredRegistry(): string | undefined {
  const configured = process.env.npm_config_registry?.trim();
  return configured ? configured : undefined;
}

/**
 * The registry to ask. A configured registry is honored only over TLS: a
 * cleartext hop would aim the request at a link-local or internal address and
 * let anyone on the path choose the "newer version" answer.
 *
 * A rejected registry disables the check rather than falling back to public
 * npm. Falling back would send a request an organization on an internal mirror
 * deliberately avoided, and would then report a version resolved against a
 * registry the printed upgrade command does not use.
 */
export function registryUrl(): string | null {
  const configured = configuredRegistry();
  if (configured && !/^https:\/\//i.test(configured)) return null;
  const base = configured ?? DEFAULT_REGISTRY;
  return `${base.replace(/\/+$/, '')}/${PACKAGE_NAME}/latest`;
}

/**
 * Compares two prerelease tags per SemVer: dot-separated identifiers compared
 * one by one, numeric identifiers numerically (so beta.10 > beta.2), numeric
 * ranking below alphanumeric, and a longer identifier list winning ties.
 */
function comparePrerelease(a: string, b: string): number {
  if (a === b) return 0;
  if (a === '') return 1;
  if (b === '') return -1;

  const left = a.split('.');
  const right = b.split('.');

  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const l = left[i];
    const r = right[i];
    if (l === undefined) return -1;
    if (r === undefined) return 1;

    const lNumeric = /^\d+$/.test(l);
    const rNumeric = /^\d+$/.test(r);

    if (lNumeric && rNumeric) {
      const diff = Number.parseInt(l, 10) - Number.parseInt(r, 10);
      if (diff !== 0) return diff > 0 ? 1 : -1;
      continue;
    }
    if (lNumeric !== rNumeric) return lNumeric ? -1 : 1;
    if (l !== r) return l > r ? 1 : -1;
  }

  return 0;
}

/**
 * Compares two semver-ish versions. Returns 1 when a > b, -1 when a < b, 0
 * otherwise. Prereleases sort below their release (1.7.0-beta.1 < 1.7.0).
 */
export function compareVersions(a: string, b: string): number {
  const parse = (version: string) => {
    const withoutBuild = version.trim().replace(/^v/, '').split('+', 1)[0] ?? '';
    const separator = withoutBuild.indexOf('-');
    const core = separator === -1 ? withoutBuild : withoutBuild.slice(0, separator);
    const prerelease = separator === -1 ? '' : withoutBuild.slice(separator + 1);
    const parts = core.split('.').map((n) => Number.parseInt(n, 10));
    return {
      numbers: [parts[0] || 0, parts[1] || 0, parts[2] || 0],
      prerelease,
    };
  };

  const left = parse(a);
  const right = parse(b);

  for (let i = 0; i < 3; i++) {
    if (left.numbers[i] > right.numbers[i]) return 1;
    if (left.numbers[i] < right.numbers[i]) return -1;
  }

  return comparePrerelease(left.prerelease, right.prerelease);
}

interface HttpsResponse {
  status: number;
  body: string;
}

/**
 * One GET, finished by `deadline`. Uses node:http(s) rather than fetch so the
 * timeout can destroy the socket. Aborting a fetch that is still completing
 * its TCP handshake — a firewall dropping packets, a captive portal — leaves
 * the connect handle open and the CLI cannot exit until the OS gives up, long
 * after the hint has printed.
 *
 * Resolves the final status (with the body only for a 200), or null on any
 * network failure, an oversized body, or a redirect that cannot be followed.
 * With `followRedirects: false` a redirect is returned as-is, unread.
 */
function httpsGet(
  url: URL,
  options: { deadline: number; followRedirects: boolean }
): Promise<HttpsResponse | null> {
  return new Promise((resolve) => {
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (result: HttpsResponse | null) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };

    // Mirrors and corporate front-ends redirect; without following one the
    // check would be permanently and silently dead for them.
    let redirectsLeft = MAX_REDIRECTS;

    // The budget timer must tear down whichever request is open when it
    // fires. Closing over the first hop's request would leave a redirected
    // socket alive: a target that trickles bytes keeps resetting its idle
    // timeout, and only the body-size cap would end it.
    let activeRequest: http.ClientRequest | undefined;

    const send = (target: URL): void => {
      const request = (target.protocol === 'http:' ? http : https).get(
        target,
        { timeout: REQUEST_TIMEOUT_MS },
        (response) => {
          const status = response.statusCode ?? 0;
          const location = response.headers.location;

          if (status >= 300 && status < 400 && location) {
            response.resume();
            request.destroy();
            if (!options.followRedirects) {
              finish({ status, body: '' });
              return;
            }
            if (redirectsLeft <= 0) {
              finish(null);
              return;
            }
            redirectsLeft -= 1;
            try {
              const next = new URL(location, target);
              // Cross-host is allowed - that is the whole point of following a
              // redirect for a mirror or corporate front-end - but never off
              // TLS: a MITM on a cleartext hop would control the "newer
              // version" answer, and that answer only ever reaches the
              // terminal as advice (the version is re-validated against a
              // strict pattern, and nothing is installed).
              if (next.protocol === 'https:') {
                send(next);
                return;
              }
            } catch {
              // Unparseable Location.
            }
            finish(null);
            return;
          }

          if (status !== 200) {
            response.resume();
            request.destroy();
            finish({ status, body: '' });
            return;
          }

          let body = '';
          response.setEncoding('utf-8');
          response.on('data', (chunk: string) => {
            body += chunk;
            // Version documents are small; refuse to buffer a firehose.
            if (body.length > MAX_RESPONSE_BYTES) {
              request.destroy();
              finish(null);
            }
          });
          response.on('end', () => finish({ status, body }));
          response.on('error', () => finish(null));
        }
      );

      activeRequest = request;

      request.on('timeout', () => {
        request.destroy();
        finish(null);
      });
      request.on('error', () => finish(null));

      // One budget for the whole exchange, redirects included.
      if (!timer) {
        timer = setTimeout(() => {
          activeRequest?.destroy();
          finish(null);
        }, Math.max(0, options.deadline - Date.now()));
      }
    };

    send(url);
  });
}

/**
 * Reads the `latest` dist-tag. Sends no custom Accept header: the registry
 * answers `/<pkg>/latest` with 406 for npm's abbreviated-metadata type, which
 * it only serves on the full packument.
 */
async function fetchLatestVersion(): Promise<string | null> {
  let url: URL;
  try {
    const resolved = registryUrl();
    if (resolved === null) return null;
    url = new URL(resolved);
  } catch {
    return null;
  }

  const response = await httpsGet(url, {
    deadline: Date.now() + REQUEST_TIMEOUT_MS,
    followRedirects: true,
  });
  if (!response || response.status !== 200) return null;
  try {
    const version = (JSON.parse(response.body) as { version?: unknown }).version;
    return typeof version === 'string' && SAFE_VERSION.test(version) ? version : null;
  } catch {
    return null;
  }
}

/**
 * Where `openspec install` gets the standalone binary: install.sh and
 * install.ps1 default to this releases page.
 */
const RELEASES_URL = 'https://github.com/Fission-AI/OpenSpec/releases';

/**
 * The release `openspec install` would install, found the way install.sh and
 * install.ps1 find it: stable tags from the releases feed, newest first, and
 * the first one whose SHA256SUMS (uploaded last) exists. npm's `latest` is not
 * the answer here: it is published minutes before the standalone files are
 * attached to the GitHub release (and for good, if that job fails), and
 * offering a version the installer cannot get makes `openspec install`
 * quietly reinstall the old one.
 *
 * Stops at the first tag that is not newer than this CLI, since nothing from
 * there on is an update, so an up-to-date binary costs only the feed request.
 * Null when the answer is not known: the feed or a probe failed or ran out of
 * time, or every listed newer release is still incomplete.
 */
async function fetchLatestStandaloneRelease(): Promise<string | null> {
  // The same total budget as the registry check, across every request.
  const deadline = Date.now() + REQUEST_TIMEOUT_MS;
  const feed = await httpsGet(new URL(`${RELEASES_URL}.atom`), { deadline, followRedirects: true });
  if (!feed || feed.status !== 200) return null;

  const versions = [
    ...new Set(Array.from(feed.body.matchAll(/\/releases\/tag\/v(\d+\.\d+\.\d+)"/g), (m) => m[1])),
  ].filter((version) => SAFE_VERSION.test(version));

  for (const version of versions) {
    if (compareVersions(version, OPENSPEC_VERSION) <= 0) return version;
    // GitHub answers for an attached file with a redirect to its storage, so
    // the file itself never needs downloading.
    const probe = await httpsGet(new URL(`${RELEASES_URL}/download/v${version}/SHA256SUMS`), {
      deadline,
      followRedirects: false,
    });
    if (!probe) return null;
    if (probe.status === 200 || (probe.status >= 300 && probe.status < 400)) return version;
    // Still being prepared: the installer moves on to the next release too.
    if (probe.status === 404) continue;
    // Rate-limited or failing: not knowing beats a wrong answer.
    return null;
  }
  return null;
}

export type CliUpdateStatus = 'available' | 'current' | 'disabled' | 'offline';

export interface CliUpdateCheck {
  status: CliUpdateStatus;
  latest: string | null;
}

/**
 * Checks the registry while preserving enough detail for callers to explain
 * why no newer version was reported. Never throws.
 *
 * Passive calls are always disabled: there is no background or update-time
 * request. Pass `requested: true` only for an explicit `version --check`; even
 * then `OPENSPEC_NO_UPDATE_CHECK`, `NODE_ENV=test`, and `OPENSPEC_OFFLINE`
 * turn it into `disabled` without opening a socket.
 */
export async function checkForCliUpdate(
  options: { requested?: boolean } = {}
): Promise<CliUpdateCheck> {
  // The standalone binary updates from GitHub releases, not npm, so the
  // registry neither answers for it nor can disable its check.
  const standalone = standaloneBinaryPath !== null;
  if (!isCheckEnabled(options.requested === true) || (!standalone && registryUrl() === null)) {
    return { status: 'disabled', latest: null };
  }

  try {
    const latest = standalone ? await fetchLatestStandaloneRelease() : await fetchLatestVersion();
    if (!latest) return { status: 'offline', latest: null };
    return {
      status: compareVersions(latest, OPENSPEC_VERSION) > 0 ? 'available' : 'current',
      latest,
    };
  } catch {
    return { status: 'offline', latest: null };
  }
}

/**
 * Returns the published version when the installed CLI is behind it, otherwise
 * null. Kept as the compatibility surface used by `openspec update`.
 */
export async function getAvailableCliUpdate(): Promise<string | null> {
  const result = await checkForCliUpdate();
  return result.status === 'available' ? result.latest : null;
}

/**
 * Directory the running CLI was loaded from, or null when it cannot be
 * resolved. Shown in the upgrade hint so anyone who upgraded but still runs an
 * old binary — a stale pnpm/volta/npx shim, or two installs on PATH — can see
 * which copy is actually answering.
 */
export function getInstallDir(): string | null {
  // The binary is not a package install, so no package-manager logic applies.
  if (standaloneBinaryPath) return null;
  // Resolved at runtime from this module's own (symlink-resolved) location.
  // require.resolve would be resolved by the binary's bundler at build time,
  // baking the build machine's path into it.
  const packageJson = fileURLToPath(new URL('../../package.json', import.meta.url));
  return fs.existsSync(packageJson) ? path.dirname(packageJson) : null;
}

/**
 * True when the running CLI resolves from a `node_modules` belonging to the
 * project being updated or any ancestor of it — the hoisted-root layout npm and
 * pnpm workspaces produce. Anchored on the target path rather than the working
 * directory, since `openspec update <path>` and running from a sub-package are
 * both normal. Never throws: process.cwd() fails when the directory has been
 * deleted, and a wrong upgrade hint must not take down a successful update.
 */
export function isProjectLocalInstall(
  installDir: string | null,
  projectPath: string = '.'
): boolean {
  if (!installDir) return false;

  // Windows paths differ in case and drive-letter casing between sources.
  const normalize = (value: string) =>
    process.platform === 'win32' ? value.toLowerCase() : value;

  try {
    let dir = FileSystemUtils.canonicalizeExistingPath(projectPath);
    const target = normalize(FileSystemUtils.canonicalizeExistingPath(installDir));

    for (;;) {
      if (target.startsWith(normalize(path.join(dir, 'node_modules') + path.sep))) {
        return true;
      }
      const parent = path.dirname(dir);
      if (parent === dir) return false;
      dir = parent;
    }
  } catch {
    return false;
  }
}

/**
 * True for the throwaway caches npx/pnpm dlx/bunx unpack into. Telling those
 * users to install globally would create the second copy on PATH they were
 * deliberately avoiding.
 */
export function isEphemeralRunnerInstall(installDir: string | null): boolean {
  if (!installDir) return false;
  const segments = installDir.split(/[\\/]/).map((segment) => segment.toLowerCase());
  return segments.some(
    (segment, i) =>
      segment === '_npx' ||
      segment === '_bunx' ||
      // Only a package manager's own cache, never a user directory that
      // happens to be called "dlx". Windows uses pnpm-cache for the same job.
      (segment === 'dlx' &&
        ['pnpm', 'bun', '.pnpm', 'pnpm-cache', 'bun-cache'].includes(segments[i - 1] ?? ''))
  );
}

/**
 * Directories npm installs global packages into. Derived from the running node
 * rather than by shelling out to `npm prefix -g`, which would cost more than
 * the version check itself. Only a hint: `process.execPath` is realpath'd, so
 * on Homebrew it lands in the Cellar rather than the brew prefix — which is
 * why the install's own layout is the primary signal below.
 */
export function npmGlobalRoots(): string[] {
  const roots: string[] = [];
  const nodeDir = path.dirname(process.execPath);

  if (process.platform === 'win32') {
    roots.push(path.join(nodeDir, 'node_modules'));
    if (process.env.APPDATA) {
      roots.push(path.join(process.env.APPDATA, 'npm', 'node_modules'));
    }
  } else {
    roots.push(path.resolve(nodeDir, '..', 'lib', 'node_modules'));
  }

  const prefix = process.env.npm_config_prefix;
  if (prefix) {
    roots.push(
      process.platform === 'win32'
        ? path.join(prefix, 'node_modules')
        : path.join(prefix, 'lib', 'node_modules')
    );
  }

  return roots;
}

/**
 * The prefix of an npm global install, read from the install's own shape:
 * `<prefix>/lib/node_modules/<pkg>` on POSIX, `<prefix>/node_modules/<pkg>` on
 * Windows. Self-describing, so it holds for Homebrew, nvm, Debian and anywhere
 * else npm's prefix is not derivable from the node binary. Null when the
 * layout does not match.
 */
export function npmPrefixFromInstallDir(installDir: string | null): string | null {
  if (!installDir) return null;

  let dir = installDir;
  for (;;) {
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    if (path.basename(dir).toLowerCase() === 'node_modules') break;
    dir = parent;
  }

  const container = path.dirname(dir);
  if (process.platform === 'win32') return container;
  // POSIX npm always nests the root under lib/.
  return path.basename(container).toLowerCase() === 'lib' ? path.dirname(container) : null;
}

/**
 * True only when npm itself owns this copy. Everything else — a pnpm, bun,
 * yarn or volta global — would be handed the wrong upgrade command: `npm
 * install -g` adds a second copy that may not even be the one on PATH.
 */
export function isNpmGlobalInstall(
  installDir: string | null,
  roots: string[] = npmGlobalRoots()
): boolean {
  if (!installDir) return false;
  // Another manager's layout can still look like npm's (volta nests a whole
  // node install), so who owns it is decided before where it sits.
  if (detectPackageManager(installDir) !== 'npm') return false;

  const normalize = (value: string) =>
    process.platform === 'win32' ? value.toLowerCase() : value;
  const target = normalize(installDir);
  if (roots.some((root) => target.startsWith(normalize(root + path.sep)))) return true;

  // The derived roots miss any prefix that is not beside the node binary, so
  // fall back to the install's own shape plus the bin directory npm would
  // have written the shim into.
  const prefix = npmPrefixFromInstallDir(installDir);
  if (!prefix) return false;
  try {
    // Corroborate with something npm itself wrote: the bin dir on POSIX, the
    // .cmd shim on Windows. The prefix alone proves nothing — it is just the
    // parent of the node_modules dir the CLI resolved from, so a hand-copied
    // portable tree would pass and be labelled an npm install it never was.
    return fs.existsSync(
      process.platform === 'win32' ? path.join(prefix, 'openspec.cmd') : path.join(prefix, 'bin')
    );
  } catch {
    return false;
  }
}

/**
 * True when the CLI is running from a clone rather than an install. Upgrade
 * advice is meaningless there: the version is whatever the branch says.
 */
export function isSourceCheckout(installDir: string | null): boolean {
  if (!installDir) return false;
  try {
    return fs.existsSync(path.join(installDir, '.git'));
  } catch {
    return false;
  }
}

export type PackageManager = 'npm' | 'pnpm' | 'bun' | 'yarn' | 'volta' | 'homebrew' | 'nix';
export type InstallScope = 'global' | 'project' | 'temporary' | 'source' | 'standalone';

export interface CliInstallInfo {
  location: string | null;
  packageManager: PackageManager | null;
  scope: InstallScope | null;
}

function detectKnownPackageManager(installDir: string | null): PackageManager | null {
  const segments = (installDir ?? '').split(/[\\/]/).map((segment) => segment.toLowerCase());
  const has = (...names: string[]) => names.some((name) => segments.includes(name));

  // Homebrew and Nix both build the package into npm's own layout
  // (`lib/node_modules/<pkg>` with `bin` beside it), so they are named before
  // anything reads that layout as an npm global (#2186).
  if (segments.some((segment, index) => segment === 'cellar' && segments[index + 1] === 'openspec')) {
    return 'homebrew';
  }
  if (segments[0] === '' && segments[1] === 'nix' && segments[2] === 'store') return 'nix';
  if (has('.volta') || (has('volta') && has('tools') && has('image'))) return 'volta';
  if (has('.bun', '_bunx', 'bun-cache')) return 'bun';
  if (has('_npx')) return 'npm';
  if (has('.pnpm', '.pnpm-global', 'pnpm-cache')) return 'pnpm';
  if (has('pnpm') && has('global', 'dlx', 'store')) return 'pnpm';
  if (has('.yarn') || (has('yarn') && has('global'))) return 'yarn';
  return null;
}

/**
 * The package manager that owns this copy, so the printed command is one the
 * user's setup will actually honor.
 */
export function detectPackageManager(installDir: string | null): PackageManager {
  return detectKnownPackageManager(installDir) ?? 'npm';
}

// Null for Nix: the right command depends on how the store path got there
// (`nix profile`, a flake input, home-manager, a system configuration).
const GLOBAL_UPGRADE_COMMANDS: Record<PackageManager, string | null> = {
  npm: `npm install -g ${PACKAGE_NAME}@latest`,
  pnpm: `pnpm add -g ${PACKAGE_NAME}@latest`,
  bun: `bun add -g ${PACKAGE_NAME}@latest`,
  yarn: `yarn global add ${PACKAGE_NAME}@latest`,
  volta: `volta install ${PACKAGE_NAME}@latest`,
  homebrew: 'brew upgrade openspec',
  nix: null,
};

function detectGlobalPackageManager(installDir: string | null): PackageManager | null {
  const owner = detectKnownPackageManager(installDir);
  if (owner === 'homebrew' || owner === 'nix') return owner;
  if (isNpmGlobalInstall(installDir)) return 'npm';
  if (!installDir) return null;

  const segments = installDir.split(/[\\/]/).map((segment) => segment.toLowerCase());
  const has = (...names: string[]) => names.some((name) => segments.includes(name));
  const hasSequence = (...names: string[]) =>
    segments.some((_, index) => names.every((name, offset) => segments[index + offset] === name));

  if (hasSequence('.volta', 'tools', 'image') || hasSequence('volta', 'tools', 'image')) {
    return 'volta';
  }
  if (has('.pnpm-global') || hasSequence('pnpm', 'global')) return 'pnpm';
  if (hasSequence('yarn', 'global') || hasSequence('yarn', 'data', 'global')) return 'yarn';
  if (hasSequence('.bun', 'install', 'global')) return 'bun';
  return null;
}

/** Describes the running copy without guessing when its owner is ambiguous. */
export function getCliInstallInfo(
  installDir: string | null = getInstallDir(),
  projectPath: string = '.'
): CliInstallInfo {
  if (standaloneBinaryPath) {
    return { location: path.dirname(standaloneBinaryPath), packageManager: null, scope: 'standalone' };
  }
  if (!installDir) {
    return { location: null, packageManager: null, scope: null };
  }
  if (isSourceCheckout(installDir)) {
    return { location: installDir, packageManager: null, scope: 'source' };
  }
  if (isEphemeralRunnerInstall(installDir)) {
    return {
      location: installDir,
      packageManager: detectKnownPackageManager(installDir),
      scope: 'temporary',
    };
  }
  if (isProjectLocalInstall(installDir, projectPath)) {
    return {
      location: installDir,
      packageManager: detectKnownPackageManager(installDir),
      scope: 'project',
    };
  }

  const packageManager = detectGlobalPackageManager(installDir);
  return {
    location: installDir,
    packageManager,
    scope: packageManager ? 'global' : null,
  };
}

/** Returns a safe update command only for an install with known global ownership. */
export function getCliUpdateCommand(install: CliInstallInfo): string | null {
  if (install.scope === 'standalone') return standaloneUpgradeCommand();
  if (install.scope !== 'global' || install.packageManager === null) return null;
  return GLOBAL_UPGRADE_COMMANDS[install.packageManager];
}

/** Builds the concise human-readable form of the version report. */
export function buildVersionReportLines(
  version: string,
  install: CliInstallInfo,
  update?: CliUpdateCheck,
  command: string | null = null
): string[] {
  const details = [install.packageManager, install.scope].filter(Boolean).join(', ');
  const lines = [`OpenSpec ${version}${details ? ` (${details})` : ''}`];
  if (!update) return lines;

  if (update.status === 'available') {
    lines.push(`Update available: ${update.latest}`);
    if (command) lines.push(`  ${command}`);
  } else if (update.status === 'current') {
    lines.push('OpenSpec is up to date.');
  } else if (update.status === 'disabled') {
    lines.push('Update check disabled.');
  } else {
    lines.push('Could not check for updates.');
  }
  return lines;
}

/**
 * Builds the hint, with the upgrade command chosen for how this copy of the CLI
 * was installed. Pure so every branch is assertable.
 */
export function buildCliUpdateLines(
  latestVersion: string,
  installDir: string | null,
  projectPath: string
): string[] {
  const lines = [`A newer OpenSpec CLI is available (v${OPENSPEC_VERSION} → v${latestVersion}).`];
  lines.push(...buildUpgradeCommandLines(installDir, projectPath));
  if (installDir) {
    lines.push(`  Running from: ${installDir}`);
  }

  return lines;
}

/**
 * The upgrade command for however this copy was installed, plus the reminder
 * that instruction files come from the CLI and so need a second pass.
 */
export function buildUpgradeCommandLines(
  installDir: string | null,
  projectPath: string
): string[] {
  const lines: string[] = [];

  const standalone = standaloneUpgradeCommand();
  if (standalone) {
    lines.push(`  ${standalone}`);
    lines.push('  Then run "openspec update" again to pick up new workflows.');
    return lines;
  }

  if (isEphemeralRunnerInstall(installDir)) {
    // That command *is* the update, so there is nothing to run afterwards.
    lines.push(`  npx ${PACKAGE_NAME}@latest update`);
    return lines;
  }

  if (isProjectLocalInstall(installDir, projectPath)) {
    // Its package manager owns the lockfile; naming npm could be wrong.
    lines.push(`  Update the ${PACKAGE_NAME} dependency in this project.`);
  } else {
    const command = GLOBAL_UPGRADE_COMMANDS[detectPackageManager(installDir)];
    lines.push(command ? `  ${command}` : '  Update OpenSpec through Nix, the way you installed it.');
  }

  lines.push('  Then run "openspec update" again to pick up new workflows.');
  return lines;
}

/**
 * Prints the upgrade hint. Instruction files are generated by the installed
 * CLI, so "up to date" only ever means "matches this CLI" — without this note
 * a stale install looks like a successful update.
 */
export function displayCliUpdateNote(
  latestVersion: string,
  projectPath: string = '.'
): void {
  const [headline, ...rest] = buildCliUpdateLines(latestVersion, getInstallDir(), projectPath);

  console.log();
  console.log(chalk.yellow(headline));
  for (const line of rest) {
    console.log(chalk.dim(line));
  }
}
