import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
import { FeedbackCommand } from '../../src/commands/feedback.js';
import { execFileSync } from 'child_process';
import { readFileSync } from 'fs';

// The command must not spawn anything. The module no longer imports
// child_process; this mock is the tripwire that fails if that changes.
vi.mock('child_process', () => ({
  execFileSync: vi.fn(),
}));

describe('FeedbackCommand', () => {
  let feedbackCommand: FeedbackCommand;
  let consoleLogSpy: MockInstance<typeof console.log>;
  let consoleErrorSpy: MockInstance<typeof console.error>;
  let processExitSpy: MockInstance<typeof process.exit>;
  const mockExecFileSync = vi.mocked(execFileSync);

  beforeEach(() => {
    feedbackCommand = new FeedbackCommand();
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    processExitSpy = vi.spyOn(process, 'exit').mockImplementation((code?: string | number | null) => {
      throw new Error(`process.exit(${code})`);
    });
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.OPENSPEC_OFFLINE;
  });

  /** Runs the command and returns the prefilled issue URL it printed. */
  async function runAndParse(message: string, options?: { body?: string }): Promise<URL> {
    // Each call gets its own output: tests that parse twice must not read the
    // first run's URL out of the accumulating spy.
    consoleLogSpy.mockClear();
    await feedbackCommand.execute(message, options);

    const line = consoleLogSpy.mock.calls
      .map((call) => String(call[0] ?? ''))
      .find((entry) => entry.includes('/issues/new?'));

    expect(line).toBeDefined();
    return new URL(/https?:\/\/\S+/.exec(line!)![0]);
  }

  it('prints a prefilled GitHub issue URL and runs no subprocess', async () => {
    const parsed = await runAndParse('Great tool!');

    expect(parsed.origin).toBe('https://github.com');
    expect(parsed.pathname).toBe('/Fission-AI/OpenSpec/issues/new');
    expect(mockExecFileSync).not.toHaveBeenCalled();
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it('opens the bug form with the fields the CLI knows prefilled', async () => {
    const parsed = await runAndParse('Test');

    expect(parsed.searchParams.get('template')).toBe('bug_report.yml');
    expect(parsed.searchParams.get('title')).toBe('Feedback: Test');
    expect(parsed.searchParams.get('what_happened')).toBe('Test');
    expect(parsed.searchParams.get('version')).toBeTruthy();
    expect(parsed.searchParams.get('environment')).toContain('Node ');
    // The form asks these; only the reporter can answer them.
    expect(parsed.searchParams.get('repro')).toBeNull();
    expect(parsed.searchParams.get('body')).toBeNull();
  });

  it('prefills only ids the bug form actually defines', async () => {
    const parsed = await runAndParse('Test');

    // GitHub prefills an issue form by field id, so a renamed or mistyped id
    // silently drops the value. Check the URL against the form itself.
    const form = readFileSync('.github/ISSUE_TEMPLATE/bug_report.yml', 'utf-8');
    const fieldIds = [...form.matchAll(/^\s*id:\s*(\S+)$/gm)].map((match) => match[1]);

    const prefilled = [...parsed.searchParams.keys()].filter(
      (key) => key !== 'template' && key !== 'title'
    );
    expect(prefilled.length).toBeGreaterThan(0);
    for (const key of prefilled) {
      expect(fieldIds).toContain(key);
    }
  });

  it('preserves message and body whitespace in the form', async () => {
    const message = '  Title here  ';
    const details = '    const x = 1;  ';
    const parsed = await runAndParse(message, { body: details });

    expect(parsed.searchParams.get('what_happened')).toBe(`${message}\n\n${details}`);
  });

  it('preserves the full message in the form and shortens a long title', async () => {
    const message =
      'Generated workflows declare too few allowed tools,\nso headless runs cannot write files and silently fail.';
    const parsed = await runAndParse(message);

    expect(parsed.searchParams.get('title')).toBe(
      'Feedback: Generated workflows declare too few allowed tools, so…'
    );
    expect(parsed.searchParams.get('title')!.length).toBeLessThanOrEqual(72);
    expect(parsed.searchParams.get('title')).not.toMatch(/[\r\n]/);
    expect(parsed.searchParams.get('what_happened')).toBe(message);
  });

  it('does not split Unicode grapheme clusters when shortening a title', async () => {
    const family = '👨‍👩‍👧‍👦';
    const parsed = await runAndParse(family.repeat(20));

    const title = parsed.searchParams.get('title')!;
    const summary = title.slice('Feedback: '.length, -1);

    expect(Array.from(title).length).toBeLessThanOrEqual(72);
    expect(title.endsWith('…')).toBe(true);
    expect(summary).toMatch(/^(?:👨‍👩‍👧‍👦)+$/u);
  });

  it('enforces the title limit at the exact boundary', async () => {
    const exact = await runAndParse('x'.repeat(62));
    const shortened = await runAndParse('x'.repeat(63));

    const exactTitle = exact.searchParams.get('title')!;
    const shortenedTitle = shortened.searchParams.get('title')!;

    expect(exactTitle).toBe(`Feedback: ${'x'.repeat(62)}`);
    expect(Array.from(exactTitle)).toHaveLength(72);
    expect(shortenedTitle).toBe(`Feedback: ${'x'.repeat(61)}…`);
    expect(Array.from(shortenedTitle)).toHaveLength(72);
  });

  it('formats the title with the "Feedback:" prefix', async () => {
    const parsed = await runAndParse('Test message');
    expect(parsed.searchParams.get('title')).toBe('Feedback: Test message');
  });

  it('keeps quotes as text rather than shell syntax', async () => {
    const parsed = await runAndParse('Test with "quotes"', {
      body: 'Body with "quotes"',
    });

    expect(parsed.searchParams.get('title')).toBe('Feedback: Test with "quotes"');
    expect(parsed.searchParams.get('what_happened')).toContain('Body with "quotes"');
    expect(mockExecFileSync).not.toHaveBeenCalled();
  });

  it('still prints the URL when OPENSPEC_OFFLINE is set', async () => {
    // Printing a link is local: the offline switch must not suppress it.
    process.env.OPENSPEC_OFFLINE = '1';

    const parsed = await runAndParse('Offline feedback');

    expect(parsed.searchParams.get('what_happened')).toBe('Offline feedback');
    expect(mockExecFileSync).not.toHaveBeenCalled();
    expect(processExitSpy).not.toHaveBeenCalled();
  });

  it('writes nothing to stderr', async () => {
    await runAndParse('Test');
    expect(consoleErrorSpy).not.toHaveBeenCalled();
  });
});
