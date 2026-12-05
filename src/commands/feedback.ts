import { createRequire } from 'module';
import os from 'os';

const require = createRequire(import.meta.url);
const MAX_TITLE_LENGTH = 72;
const TITLE_PREFIX = 'Feedback: ';

/**
 * Get OpenSpec version from package.json
 */
function getVersion(): string {
  try {
    const { version } = require('../../package.json');
    return version;
  } catch {
    return 'unknown';
  }
}

/**
 * Format the feedback title
 */
function formatTitle(message: string): string {
  const normalizedMessage = message.replace(/\s+/g, ' ').trim();
  const title = `${TITLE_PREFIX}${normalizedMessage}`;

  if (Array.from(title).length <= MAX_TITLE_LENGTH) {
    return title;
  }

  const availableLength = MAX_TITLE_LENGTH - TITLE_PREFIX.length - 1;
  let candidate = '';
  let candidateLength = 0;
  const segments = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(
    normalizedMessage
  );

  for (const { segment } of segments) {
    const segmentLength = Array.from(segment).length;
    if (candidateLength + segmentLength > availableLength) {
      break;
    }
    candidate += segment;
    candidateLength += segmentLength;
  }

  candidate = candidate.trimEnd();
  const lastSpace = candidate.lastIndexOf(' ');
  const summary = lastSpace > 0 ? candidate.slice(0, lastSpace) : candidate;
  return `${TITLE_PREFIX}${summary}…`;
}

/**
 * Generate a pre-filled GitHub issue URL.
 *
 * Opens the bug form itself. The query keys are the form's own field ids, which
 * is how GitHub prefills an issue form; the fields it leaves empty are the
 * required ones only the reporter can answer.
 */
function generateManualSubmissionUrl(title: string, message: string, bodyText?: string): string {
  const params = new URLSearchParams({
    template: 'bug_report.yml',
    title,
    what_happened: bodyText ? `${message}\n\n${bodyText}` : message,
    version: getVersion(),
    environment: `${os.platform()}, Node ${process.version}`,
  });

  return `https://github.com/Fission-AI/OpenSpec/issues/new?${params.toString()}`;
}

/**
 * Feedback command implementation.
 *
 * Printing a URL is a local operation: no subprocess, no auth probe, no
 * network request, and no repository content is read or executed. The user
 * decides whether to open the URL and submit the issue.
 */
export class FeedbackCommand {
  async execute(message: string, options?: { body?: string }): Promise<void> {
    const title = formatTitle(message);
    const url = generateManualSubmissionUrl(title, message, options?.body);

    console.log('\nFile your feedback with this pre-filled GitHub issue:');
    console.log(url);
    console.log('\nNothing was submitted automatically.\n');
  }
}
