import mermaid, { type MermaidConfig } from 'mermaid';

export type MermaidPalette = 'lms' | 'sankore';

// Mermaid needs literal colors. 'lms' mirrors src/field/lms.css; 'sankore'
// mirrors the --sk-* tokens of the tutor drawer.
const PALETTES: Record<MermaidPalette, MermaidConfig['themeVariables']> = {
  lms: {
    darkMode: true,
    background: '#160a33',
    primaryColor: '#1e1042',
    primaryTextColor: '#fbf8ff',
    primaryBorderColor: '#cbbff2',
    secondaryColor: '#1e1042',
    tertiaryColor: '#160a33',
    lineColor: '#cbbff2',
    textColor: '#ede7fb',
    edgeLabelBackground: '#160a33',
    clusterBkg: '#1e1042',
    clusterBorder: '#cbbff2',
  },
  sankore: {
    darkMode: true,
    background: '#1d0f0b',
    primaryColor: '#2a1611',
    primaryTextColor: '#f7ede7',
    primaryBorderColor: '#c2a596',
    secondaryColor: '#2a1611',
    tertiaryColor: '#1d0f0b',
    lineColor: '#c2a596',
    textColor: '#eadcd3',
    // Matches the grained leather, which reads lighter than the flat ground.
    edgeLabelBackground: '#2a1611',
    clusterBkg: '#2a1611',
    clusterBorder: '#c2a596',
  },
};

// Mermaid's config is global, so renders run one at a time, each with its own palette.
let renderQueue: Promise<void> = Promise.resolve();

export function renderWithPalette(id: string, code: string, palette: MermaidPalette) {
  const job = renderQueue.then(() => {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'base',
      securityLevel: 'strict',
      fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
      themeVariables: PALETTES[palette],
    });
    return mermaid.render(id, code);
  });
  renderQueue = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}
