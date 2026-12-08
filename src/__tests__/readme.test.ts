import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

// The download links name versioned files, so a version bump must update the guide too.
it('README and CHANGELOG match the version being released', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const readme = readFileSync('README.md', 'utf8');
  expect(readme).toContain(`releases/download/v${version}`);
  expect(readme).toContain(`Open-IELTS-Setup-${version}.exe`);
  expect(readFileSync('CHANGELOG.md', 'utf8')).toContain(`## ${version}`);
});
