import type { CodeLanguage } from './types';

export interface DiagramTemplate {
  id: string;
  label: string;
  code: string;
}

export const DEFAULT_CODE_STARTERS: Record<CodeLanguage, string> = {
  python: `# Write your Python solution below and press Run (Cmd/Ctrl+Enter)
def summarize(values):
    if not values:
        return 0
    return sum(values) / len(values)

samples = [12.4, 15.1, 14.8, 16.2]
print(f"Mean reading: {summarize(samples):.2f}")
`,
  javascript: `// Write your JavaScript solution below and press Run (Cmd/Ctrl+Enter)
function summarize(values) {
  if (values.length === 0) return 0;
  return values.reduce((acc, n) => acc + n, 0) / values.length;
}

const samples = [12.4, 15.1, 14.8, 16.2];
console.log('Mean reading:', summarize(samples).toFixed(2));
`,
  typescript: `// Write your TypeScript solution below and press Run (Cmd/Ctrl+Enter)
interface Sample {
  label: string;
  value: number;
}

function mean(samples: Sample[]): number {
  if (samples.length === 0) return 0;
  return samples.reduce((sum, s) => sum + s.value, 0) / samples.length;
}

const readings: Sample[] = [
  { label: 'Trial 1', value: 12.4 },
  { label: 'Trial 2', value: 15.1 },
  { label: 'Trial 3', value: 14.8 },
];

console.log('Mean reading:', mean(readings).toFixed(2));
`,
  html: `<main class="card">
  <h1>Lab Observation</h1>
  <p id="status">Click the button to log a measurement.</p>
  <button id="measure-btn" type="button">Record measurement</button>
</main>
`,
};

export const DEFAULT_HTML_CSS = `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #160a33;
  color: #fbf8ff;
  font-family: system-ui, -apple-system, sans-serif;
}

.card {
  max-width: 26rem;
  padding: 1.5rem;
  border-radius: 0.75rem;
  border: 1px solid rgba(251, 248, 255, 0.16);
  background: rgba(255, 255, 255, 0.04);
}

button {
  margin-top: 0.75rem;
  padding: 0.55rem 1rem;
  border: 1px solid #b79cff;
  border-radius: 0.5rem;
  background: rgba(183, 156, 255, 0.16);
  color: #fbf8ff;
  cursor: pointer;
}
`;

export const DEFAULT_HTML_JS = `let count = 0;
const btn = document.getElementById('measure-btn');
const status = document.getElementById('status');

btn?.addEventListener('click', () => {
  count += 1;
  status.textContent = \`Recorded \${count} measurement\${count === 1 ? '' : 's'}.\`;
  console.log('Measurement logged:', count);
});
`;

export const MERMAID_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'research-pipeline',
    label: 'Research pipeline',
    code: `flowchart LR
  A[Research Question] --> B[Literature Review]
  B --> C[Hypothesis & Variables]
  C --> D[Data Collection]
  D --> E[Analysis & Findings]
  E --> F[Peer Review]`,
  },
  {
    id: 'experiment-branch',
    label: 'Experiment decision',
    code: `flowchart TD
  Start([Collect Samples]) --> Check{Noise below threshold?}
  Check -- Yes --> Fit[Fit Model]
  Check -- No --> Clean[Filter & Recalibrate]
  Clean --> Check
  Fit --> Report([Publish Results])`,
  },
  {
    id: 'sequence',
    label: 'System sequence',
    code: `sequenceDiagram
  participant Sensor
  participant Pipeline
  participant Model
  Sensor->>Pipeline: Stream readings
  Pipeline->>Pipeline: Normalize units
  Pipeline->>Model: Feature vector
  Model-->>Pipeline: Predicted class`,
  },
];

export const GEOMETRY_TEMPLATES: DiagramTemplate[] = [
  {
    id: 'parabola-slider',
    label: 'Function with slider',
    code: JSON.stringify(
      {
        title: 'Quadratic curve explorer',
        description: 'Adjust the slider a to see how curvature changes.',
        boundingBox: [-6, 8, 6, -4],
        axis: true,
        grid: true,
        elements: [
          {
            kind: 'slider',
            id: 'a',
            name: 'a',
            point1: [-5, 6.5],
            point2: [-1, 6.5],
            range: [-2, 1, 3],
          },
          {
            kind: 'functiongraph',
            id: 'curve',
            expr: 'a * x^2',
            color: '#5edbe7',
          },
          {
            kind: 'point',
            id: 'vertex',
            name: 'V',
            coords: [0, 0],
            fixed: true,
            color: '#ffcf4a',
          },
        ],
      },
      null,
      2,
    ),
  },
  {
    id: 'triangle',
    label: 'Interactive triangle',
    code: JSON.stringify(
      {
        title: 'Draggable triangle ABC',
        description: 'Drag any vertex to inspect side lengths and angles.',
        boundingBox: [-5, 5, 5, -5],
        axis: true,
        grid: true,
        keepAspectRatio: true,
        elements: [
          { kind: 'point', id: 'A', name: 'A', coords: [-3, -1], color: '#ffcf4a' },
          { kind: 'point', id: 'B', name: 'B', coords: [3, -1], color: '#5edbe7' },
          { kind: 'point', id: 'C', name: 'C', coords: [0, 3], color: '#b79cff' },
          { kind: 'segment', id: 'AB', point1: 'A', point2: 'B', color: '#fbf8ff' },
          { kind: 'segment', id: 'BC', point1: 'B', point2: 'C', color: '#fbf8ff' },
          { kind: 'segment', id: 'CA', point1: 'C', point2: 'A', color: '#fbf8ff' },
        ],
      },
      null,
      2,
    ),
  },
];

export const CODE_LANGUAGE_LABELS: Record<CodeLanguage, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  typescript: 'TypeScript',
  html: 'HTML / CSS / JS',
};
