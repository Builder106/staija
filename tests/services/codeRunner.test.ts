import { describe, expect, it } from 'vitest';
import { buildHtmlPreviewDocument, transpileTypeScript } from '../../src/services/codeRunner';

describe('transpileTypeScript', () => {
  it('strips interfaces and type annotations into valid JavaScript', () => {
    const ts = `
      interface Reading { value: number }
      function double(r: Reading): number {
        return r.value * 2;
      }
      const out: number = double({ value: 21 });
    `;
    const js = transpileTypeScript(ts);
    expect(js).not.toContain('interface Reading');
    expect(js).not.toContain(': number');
    expect(js).toContain('function double(r)');
    expect(js).toContain('double({ value: 21 })');
  });

  it('throws on invalid TypeScript syntax', () => {
    expect(() => transpileTypeScript('const broken: = ;')).toThrow();
  });
});

describe('buildHtmlPreviewDocument', () => {
  it('wraps HTML fragments with CSS, JS, and a nonce-scoped console bridge', () => {
    const doc = buildHtmlPreviewDocument(
      '<h1>Hello</h1>',
      'h1 { color: purple; }',
      'console.log("hi");',
      'run-123',
    );
    expect(doc).toContain('<!DOCTYPE html>');
    expect(doc).toContain('<h1>Hello</h1>');
    expect(doc).toContain('<style>\nh1 { color: purple; }\n</style>');
    expect(doc).toContain('console.log("hi");');
    expect(doc).toContain('"run-123"');
    expect(doc).toContain('staija-preview-console');
  });

  it('escapes closing script tags in user JS', () => {
    const doc = buildHtmlPreviewDocument('<p>Safe</p>', '', 'const s = "</script>";', 'run-9');
    expect(doc).toContain('<\\/script>');
  });

  it('injects bridge and assets into a full HTML document without double-wrapping', () => {
    const full = '<!DOCTYPE html><html><head><title>Lab</title></head><body><p>Hi</p></body></html>';
    const doc = buildHtmlPreviewDocument(full, 'p { color: red; }', 'console.log(1);', 'run-7');
    expect(doc.match(/<html/gi)?.length).toBe(1);
    expect(doc).toContain('<title>Lab</title>');
    expect(doc).toContain('p { color: red; }');
    expect(doc).toContain('console.log(1);');
  });
});
