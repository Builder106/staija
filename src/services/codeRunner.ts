import { transform } from 'sucrase';
import type { CheckExecutionResult, CodeCheckCase, CodeLanguage } from './types';

export type RunnerPhase = 'idle' | 'booting' | 'running';

export interface CodeRunResult {
  stdout: string;
  stderr: string;
  durationMs: number;
  checkResults: CheckExecutionResult[];
  timedOut?: boolean;
}

export interface RunCodeOptions {
  timeoutMs?: number;
  onStatus?: (phase: RunnerPhase) => void;
}

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';

/**
 * Strips TypeScript annotations to plain JavaScript synchronously using Sucrase.
 * Throws a clean Error with line/column info on syntax errors.
 */
export function transpileTypeScript(code: string): string {
  const result = transform(code, {
    transforms: ['typescript'],
    disableESTransforms: true,
  });
  return result.code;
}

/**
 * Builds a sandboxed HTML document combining HTML, CSS, and JS with a
 * nonce-scoped postMessage bridge so console output & runtime errors surface
 * in the workbench console without granting same-origin access.
 */
export function buildHtmlPreviewDocument(
  html: string,
  css: string,
  js: string,
  runId: string,
): string {
  const safeRunId = JSON.stringify(runId);
  const safeJs = js.replace(/<\/script/gi, '<\\/script');
  const bridge = `<script>
(function () {
  var runId = ${safeRunId};
  function fmt(args) {
    return Array.prototype.slice.call(args).map(function (a) {
      if (typeof a === 'string') return a;
      try { return JSON.stringify(a); } catch (e) { return String(a); }
    }).join(' ');
  }
  ['log', 'info', 'warn', 'error'].forEach(function (level) {
    var orig = console[level];
    console[level] = function () {
      try {
        window.parent.postMessage({ type: 'staija-preview-console', runId: runId, level: level, text: fmt(arguments) }, '*');
      } catch (e) {}
      if (orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function (ev) {
    try {
      window.parent.postMessage({ type: 'staija-preview-console', runId: runId, level: 'error', text: ev.message || 'Script error' }, '*');
    } catch (e) {}
  });
})();
</script>`;

  const styleTag = css.trim() ? `<style>\n${css}\n</style>` : '';
  const scriptTag = safeJs.trim() ? `<script>\n${safeJs}\n</script>` : '';

  if (/<html[\s>]/i.test(html)) {
    let doc = html;
    if (/<\/head>/i.test(doc)) {
      doc = doc.replace(/<\/head>/i, `${bridge}\n${styleTag}\n</head>`);
    } else {
      doc = `${bridge}\n${styleTag}\n${doc}`;
    }
    if (scriptTag) {
      doc = /<\/body>/i.test(doc)
        ? doc.replace(/<\/body>/i, `${scriptTag}\n</body>`)
        : `${doc}\n${scriptTag}`;
    }
    return doc;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
${bridge}
${styleTag}
</head>
<body>
${html}
${scriptTag}
</body>
</html>`;
}

// --- JavaScript / TypeScript Worker Runner ------------------------------

const JS_WORKER_SOURCE = `
self.onmessage = async function (event) {
  const { code, checks } = event.data;
  const stdout = [];
  const stderr = [];
  const formatArg = (arg) => {
    if (typeof arg === 'string') return arg;
    if (arg instanceof Error) return arg.stack || arg.message;
    try { return JSON.stringify(arg, null, 2); } catch { return String(arg); }
  };
  const customConsole = {
    log: (...args) => stdout.push(args.map(formatArg).join(' ')),
    info: (...args) => stdout.push(args.map(formatArg).join(' ')),
    warn: (...args) => stderr.push('[warn] ' + args.map(formatArg).join(' ')),
    error: (...args) => stderr.push(args.map(formatArg).join(' ')),
  };

  const checkResults = [];
  const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

  try {
    // Run the student code first. If checks are provided, run them in the same
    // lexical scope via a single wrapper so functions/const bindings are visible.
    if (!checks || checks.length === 0) {
      const fn = new AsyncFunction('console', code);
      const ret = await fn(customConsole);
      if (ret !== undefined) {
        stdout.push(formatArg(ret));
      }
    } else {
      const checkRunner = new AsyncFunction(
        'console',
        '__record',
        code + '\\n' + checks.map((c, idx) =>
          'try {\\n' + c.testCode + '\\n__record(' + idx + ', true, "");\\n} catch (__err) {\\n__record(' + idx + ', false, __err && __err.message ? __err.message : String(__err));\\n}'
        ).join('\\n')
      );
      const record = (idx, passed, message) => {
        checkResults[idx] = {
          id: checks[idx].id,
          label: checks[idx].label,
          passed,
          ...(message ? { message } : {}),
        };
      };
      await checkRunner(customConsole, record);
    }
  } catch (err) {
    stderr.push(err instanceof Error ? (err.stack || err.message) : String(err));
    if (checks && checks.length > 0 && checkResults.length === 0) {
      for (const c of checks) {
        checkResults.push({
          id: c.id,
          label: c.label,
          passed: false,
          message: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  self.postMessage({
    stdout: stdout.join('\\n'),
    stderr: stderr.join('\\n'),
    checkResults: checkResults.filter(Boolean),
  });
};
`;

export async function runJavaScript(
  code: string,
  checks: CodeCheckCase[] = [],
  options: RunCodeOptions & { isTypeScript?: boolean } = {},
): Promise<CodeRunResult> {
  const start = performance.now();
  const timeoutMs = options.timeoutMs ?? 5000;
  options.onStatus?.('running');

  let compiledCode = code;
  const compiledChecks: CodeCheckCase[] = [];
  if (options.isTypeScript) {
    try {
      compiledCode = transpileTypeScript(code);
      for (const c of checks) {
        compiledChecks.push({ ...c, testCode: transpileTypeScript(c.testCode) });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return {
        stdout: '',
        stderr: `TypeScript syntax error: ${message}`,
        durationMs: Math.round(performance.now() - start),
        checkResults: checks.map((c) => ({
          id: c.id,
          label: c.label,
          passed: false,
          message: 'Fix TypeScript syntax error first.',
        })),
      };
    }
  } else {
    compiledChecks.push(...checks);
  }

  return new Promise<CodeRunResult>((resolve) => {
    const blob = new Blob([JS_WORKER_SOURCE], { type: 'application/javascript' });
    const url = URL.createObjectURL(blob);
    const worker = new Worker(url);
    let settled = false;

    const cleanup = () => {
      URL.revokeObjectURL(url);
      worker.terminate();
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        stdout: '',
        stderr: `Execution timed out after ${timeoutMs / 1000}s (check for an infinite loop).`,
        durationMs: Math.round(performance.now() - start),
        checkResults: compiledChecks.map((c) => ({
          id: c.id,
          label: c.label,
          passed: false,
          message: 'Timed out',
        })),
        timedOut: true,
      });
    }, timeoutMs);

    worker.onmessage = (
      event: MessageEvent<{
        stdout: string;
        stderr: string;
        checkResults: CheckExecutionResult[];
      }>,
    ) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({
        stdout: event.data.stdout ?? '',
        stderr: event.data.stderr ?? '',
        durationMs: Math.round(performance.now() - start),
        checkResults: event.data.checkResults ?? [],
      });
    };

    worker.onerror = (event: ErrorEvent) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({
        stdout: '',
        stderr: event.message || 'Worker execution error.',
        durationMs: Math.round(performance.now() - start),
        checkResults: [],
      });
    };

    worker.postMessage({ code: compiledCode, checks: compiledChecks });
  });
}

// --- Python (Pyodide) Persistent Worker Runner --------------------------

const PYTHON_WORKER_SOURCE = `
let pyodideReady = null;

async function ensurePyodide() {
  if (!pyodideReady) {
    self.postMessage({ type: 'status', phase: 'booting' });
    importScripts('${PYODIDE_INDEX_URL}pyodide.js');
    pyodideReady = loadPyodide({ indexURL: '${PYODIDE_INDEX_URL}' });
  }
  return pyodideReady;
}

self.onmessage = async function (event) {
  const { runId, code, checks } = event.data;
  try {
    const pyodide = await ensurePyodide();
    self.postMessage({ type: 'status', phase: 'running', runId });

    pyodide.globals.set('__staija_code', code);
    pyodide.globals.set('__staija_checks', pyodide.toPy(checks || []));

    const rawJson = await pyodide.runPythonAsync(\`
import io, json, contextlib, traceback

__out = io.StringIO()
__err = io.StringIO()
__ns = {'__name__': '__main__'}
__results = []
__failed_main = False

with contextlib.redirect_stdout(__out), contextlib.redirect_stderr(__err):
    try:
        exec(compile(__staija_code, '<main.py>', 'exec'), __ns)
    except Exception:
        __failed_main = True
        traceback.print_exc(file=__err)

for __chk in __staija_checks:
    __cid = __chk.get('id', '')
    __label = __chk.get('label', '')
    __tcode = __chk.get('testCode', '')
    if __failed_main:
        __results.append({'id': __cid, 'label': __label, 'passed': False, 'message': 'Main script raised an error.'})
        continue
    try:
        with contextlib.redirect_stdout(__out), contextlib.redirect_stderr(__err):
            exec(compile(__tcode, '<check>', 'exec'), __ns)
        __results.append({'id': __cid, 'label': __label, 'passed': True})
    except AssertionError as __ae:
        __msg = str(__ae) or 'Assertion failed'
        __results.append({'id': __cid, 'label': __label, 'passed': False, 'message': __msg})
    except Exception as __ex:
        __results.append({'id': __cid, 'label': __label, 'passed': False, 'message': f'{type(__ex).__name__}: {__ex}'})

json.dumps({
    'stdout': __out.getvalue(),
    'stderr': __err.getvalue(),
    'checkResults': __results,
})
\`);

    const parsed = JSON.parse(rawJson);
    self.postMessage({ type: 'result', runId, ...parsed });
  } catch (err) {
    self.postMessage({
      type: 'result',
      runId,
      stdout: '',
      stderr: err instanceof Error ? err.message : String(err),
      checkResults: [],
    });
  }
};
`;

let pythonWorker: Worker | null = null;
let pythonWorkerUrl: string | null = null;
let pythonRunCounter = 0;

function resetPythonWorker() {
  if (pythonWorker) {
    pythonWorker.terminate();
    pythonWorker = null;
  }
  if (pythonWorkerUrl) {
    URL.revokeObjectURL(pythonWorkerUrl);
    pythonWorkerUrl = null;
  }
}

function getPythonWorker(): Worker {
  if (!pythonWorker) {
    const blob = new Blob([PYTHON_WORKER_SOURCE], { type: 'application/javascript' });
    pythonWorkerUrl = URL.createObjectURL(blob);
    pythonWorker = new Worker(pythonWorkerUrl);
  }
  return pythonWorker;
}

export async function runPython(
  code: string,
  checks: CodeCheckCase[] = [],
  options: RunCodeOptions = {},
): Promise<CodeRunResult> {
  const start = performance.now();
  const timeoutMs = options.timeoutMs ?? 20000;
  const runId = ++pythonRunCounter;
  const worker = getPythonWorker();

  return new Promise<CodeRunResult>((resolve) => {
    let settled = false;

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resetPythonWorker();
      resolve({
        stdout: '',
        stderr: `Python execution timed out after ${timeoutMs / 1000}s (check for an infinite loop or slow network on first boot).`,
        durationMs: Math.round(performance.now() - start),
        checkResults: checks.map((c) => ({
          id: c.id,
          label: c.label,
          passed: false,
          message: 'Timed out',
        })),
        timedOut: true,
      });
    }, timeoutMs);

    const handleMessage = (
      event: MessageEvent<{
        type: 'status' | 'result';
        phase?: RunnerPhase;
        runId?: number;
        stdout?: string;
        stderr?: string;
        checkResults?: CheckExecutionResult[];
      }>,
    ) => {
      const data = event.data;
      if (data.type === 'status' && data.phase) {
        options.onStatus?.(data.phase);
        return;
      }
      if (data.type === 'result' && data.runId === runId && !settled) {
        settled = true;
        window.clearTimeout(timer);
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        resolve({
          stdout: data.stdout ?? '',
          stderr: data.stderr ?? '',
          durationMs: Math.round(performance.now() - start),
          checkResults: data.checkResults ?? [],
        });
      }
    };

    const handleError = (event: ErrorEvent) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resetPythonWorker();
      resolve({
        stdout: '',
        stderr: event.message || 'Python runtime failed to start.',
        durationMs: Math.round(performance.now() - start),
        checkResults: [],
      });
    };

    worker.addEventListener('message', handleMessage);
    worker.addEventListener('error', handleError);
    worker.postMessage({ runId, code, checks });
  });
}

export async function runCode(
  language: Exclude<CodeLanguage, 'html'>,
  code: string,
  checks: CodeCheckCase[] = [],
  options: RunCodeOptions = {},
): Promise<CodeRunResult> {
  if (language === 'python') {
    return runPython(code, checks, options);
  }
  return runJavaScript(code, checks, {
    ...options,
    isTypeScript: language === 'typescript',
  });
}
