import { describe, expect, it, vi } from 'vitest';
import { renderTutorMarkdown } from '../../src/utils/tutorMarkdown';

// DOMPurify drops tags and keeps scripts under happy-dom, so sanitizing is
// checked in a real browser instead. Here it passes the HTML through.
vi.mock('dompurify', () => ({ default: { sanitize: (html: string) => html } }));

describe('renderTutorMarkdown', () => {
  it('renders headings, lists and bold instead of showing the symbols', () => {
    const html = renderTutorMarkdown(
      [
        '## Variables and Types',
        '',
        '### What is a **variable**?',
        '- Think of a variable as a **named container**.',
        '- The name lets you refer to it later.',
        '',
        '1. First',
        '2. Second',
      ].join('\n'),
    );
    expect(html).toContain('<h2>Variables and Types</h2>');
    expect(html).toContain('<h3>What is a <strong>variable</strong>?</h3>');
    expect(html).toContain('<li>Think of a variable as a <strong>named container</strong>.</li>');
    expect(html).toContain('<ol>');
    expect(html).not.toContain('##');
  });

  it('keeps math away from Markdown so underscores are not read as emphasis', () => {
    const html = renderTutorMarkdown('Inline \\(a_1 + a_2\\) and display $$x_i * y_i$$');
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="katex-display"');
    expect(html).not.toContain('<em>');
    expect(html).not.toContain('SKMATHSLOT');
  });
});
