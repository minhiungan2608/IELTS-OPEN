import { describe, expect, it } from 'vitest';
import { sanitizeExamHtml, stripHtmlToText } from '../core/sanitizer';

describe('sanitizer', () => {
  it('strips malicious script tags, iframes, and inline event handlers', () => {
    const dirty = `
      <p onclick="alert(1)">Safe paragraph</p>
      <script>window.pwned = true;</script>
      <img src="blob:http://localhost/123" onerror="alert('xss')" alt="Chart" />
      <iframe src="https://evil.invalid"></iframe>
      <a href="javascript:alert(2)">Bad link</a>
    `;
    const clean = sanitizeExamHtml(dirty);
    expect(clean).toContain('Safe paragraph');
    expect(clean).toContain('blob:http://localhost/123');
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('javascript:');
  });

  it('preserves academic tables, formatting, and strips HTML to plain text', () => {
    const html = '<h3>Section 1</h3><table><tr><th>Year</th><td>1995</td></tr></table>';
    const clean = sanitizeExamHtml(html);
    expect(clean).toContain('<table>');
    expect(clean).toContain('<th>Year</th>');
    expect(stripHtmlToText(html)).toBe('Section 1 Year 1995');
  });
});
