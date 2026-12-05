import { afterEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { installSkills, removeSkills, getSupportedAgents } from 'skills';

// Tripwire for the invariants HARDENING/skills-nostics-report.md proved:
// the release install and remove are told telemetry:false, the install source
// is a local absolute temp dir (so even without the flag nothing is sent), and
// no network happens. Each mock pins one of those so a future edit that breaks
// it fails here without running any real install.
vi.mock('skills', () => ({
  installSkills: vi.fn(),
  removeSkills: vi.fn(),
  getSupportedAgents: vi.fn(),
}));

import { installReleaseSkills, removeManagedSkills } from '../../src/core/skill-installer.js';

const AGENTS = ['claude'];
const NAMES = ['openspec-propose'];
// Any string works: expectedSkillFiles(version) is only used to write local
// template text; nothing here consults the version's tag or network.
const VERSION = '9.9.9-test';

describe('the skills call-site invariants', () => {
  const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => {
    throw new Error('network disabled in the skills telemetry tripwire');
  });

  afterEach(() => {
    vi.clearAllMocks();
    fetchSpy.mockClear();
  });

  it('installs from an absolute local path with telemetry disabled and no network', async () => {
    vi.mocked(installSkills).mockImplementation(async (source) => ({
      installed: AGENTS.flatMap((agent) => NAMES.map((skill) => ({ agent, skill, path: path.join(source, 'skills', skill) }))),
      failed: [],
      skipped: [],
    }));

    await installReleaseSkills({ scope: 'project', agents: AGENTS }, NAMES, VERSION);

    expect(vi.mocked(installSkills)).toHaveBeenCalledTimes(1);
    const [source, options] = vi.mocked(installSkills).mock.calls[0];

    // The install source is a local absolute temp dir, not a URL and not a
    // GitHub `owner/repo` string (an owner/repo is relative).
    expect(typeof source).toBe('string');
    expect(path.isAbsolute(source as string)).toBe(true);
    expect((source as string).startsWith(os.tmpdir())).toBe(true);
    expect(source).not.toMatch(/^[a-z][a-z0-9+.-]*:\/\//);

    expect(options).toMatchObject({ telemetry: false });
    expect(vi.mocked(getSupportedAgents)).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('removes managed skills with telemetry disabled and no network', async () => {
    vi.mocked(removeSkills).mockResolvedValue({ failed: [] });

    await removeManagedSkills({ scope: 'project', agents: AGENTS }, NAMES);

    expect(vi.mocked(removeSkills)).toHaveBeenCalledTimes(1);
    const [removed, options] = vi.mocked(removeSkills).mock.calls[0];

    expect(removed).toEqual(NAMES);
    expect(options).toMatchObject({ telemetry: false });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});