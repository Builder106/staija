// Turns a tutor answer (Markdown with LaTeX) into safe HTML for v-html.
// Math is cut out before Markdown runs, so `_` and `*` inside formulas are
// not read as emphasis, and put back after the HTML is sanitized.

import DOMPurify from 'dompurify';
import katex from 'katex';
import { Marked } from 'marked';

const markdown = new Marked({ gfm: true, breaks: true });

const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
const SLOT = /SKMATHSLOT(\d+)X/g;

export function renderTutorMarkdown(text: string): string {
  if (!text) return '';

  const formulas: string[] = [];
  const withSlots = text.replace(MATH, (_, display, bracket, inline) => {
    const source = (display ?? bracket ?? inline).trim();
    formulas.push(
      katex.renderToString(source, { displayMode: inline === undefined, throwOnError: false }),
    );
    return `SKMATHSLOT${formulas.length - 1}X`;
  });

  const html = DOMPurify.sanitize(markdown.parse(withSlots, { async: false }), {
    FORBID_TAGS: ['img', 'style'],
  });
  return html.replace(SLOT, (_, index) => formulas[Number(index)] ?? '');
}
