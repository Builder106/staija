import { describe, expect, it } from 'vitest';
import { normalizeMermaidSource } from '../../src/utils/mermaidSource';

describe('normalizeMermaidSource', () => {
  it('quotes flowchart labels that contain quotes and parentheses', () => {
    const src = [
      'graph TD',
      `  A[Source Code<br/>"print('Hello, world!')"] --> B[Lexer<br/>Tokens]`,
      '  B --> C(Parser)',
    ].join('\n');
    expect(normalizeMermaidSource(src)).toBe(
      [
        'graph TD',
        `  A["Source Code<br/>#quot;print('Hello, world!')#quot;"] --> B["Lexer<br/>Tokens"]`,
        '  B --> C("Parser")',
      ].join('\n'),
    );
  });

  it('leaves quoted labels, edge labels and double-bracket shapes alone', () => {
    const src = 'flowchart LR\n  A["Ready"] -->|go| B((Done))\n  B --> C[[Saved]]';
    expect(normalizeMermaidSource(src)).toBe(src);
  });

  it('does not touch other diagram types', () => {
    const src = 'sequenceDiagram\n  Alice->>Bob: Hi (there)';
    expect(normalizeMermaidSource(src)).toBe(src);
  });
});
