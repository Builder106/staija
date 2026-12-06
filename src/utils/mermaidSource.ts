// The tutor model often writes flowchart labels like A[Run "print('hi')"],
// which Mermaid cannot parse. Quoting the label makes Mermaid read it as text.

const OPEN_TO_CLOSE: Record<string, string> = { '[': ']', '(': ')', '{': '}' };

function quoteLabel(text: string): string {
  return `"${text.replace(/"/g, '#quot;')}"`;
}

function quoteLine(line: string): string {
  let out = '';
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    const close = OPEN_TO_CLOSE[ch];
    const prev = line[i - 1] ?? '';
    const next = line[i + 1] ?? '';
    // A shape opener right after a node id, with an unquoted, single-bracket label.
    if (close && /[\w-]/.test(prev) && next !== '"' && !OPEN_TO_CLOSE[next]) {
      let depth = 1;
      let j = i + 1;
      for (; j < line.length; j++) {
        if (line[j] === ch) depth++;
        else if (line[j] === close && --depth === 0) break;
      }
      if (j < line.length) {
        out += ch + quoteLabel(line.slice(i + 1, j)) + close;
        i = j + 1;
        continue;
      }
    }
    out += ch;
    i++;
  }
  return out;
}

export function normalizeMermaidSource(code: string): string {
  const source = code.trim();
  if (!/^(graph|flowchart)\b/.test(source)) return source;
  return source
    .split('\n')
    .map((line, index) => (index === 0 ? line : quoteLine(line)))
    .join('\n');
}
