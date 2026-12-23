import path from 'node:path';

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}; see demo-video/README.md.`);
  return value;
};

/** The temporary folder everything is recorded into. Nothing is read from or written to the repository. */
export const WORK = need('DEMO_WORK');
export const FRAMES = path.join(WORK, 'frames');
export const SITE = path.join(WORK, 'site');
/** The screens folder of the builder that records scene 3. */
export const SCREENS = path.join(WORK, 'screens');
/** The screens folder of the builder that records the wizard. */
export const WIZARD_SCREENS = path.join(WORK, 'wscreens');

export const BUILDER_URL = 'http://127.0.0.1:5195';
export const WIZARD_URL = 'http://127.0.0.1:5196';
export const SITE_URL = 'http://127.0.0.1:5197';

export const FPS = 30;
/** The picture above the caption bar. The bar is 120 px, so a frame is 1920x1080. */
export const PICTURE = { width: 1920, height: 960 } as const;
export const CAPTION_HEIGHT = 120;

export interface Scene {
  readonly id: string;
  readonly caption: string;
  /** Small print beside the caption: what was sped up, cut or prepared. */
  readonly note?: string;
  /** What the optional voice-over says. */
  readonly voice: string;
}

/** The scenes in the order they play. */
export const SCENES: readonly Scene[] = [
  {
    id: '1-result',
    caption: 'Designed here. Built by an AI agent.',
    voice: 'Designed on the left. Built by an AI agent on the right.',
  },
  {
    id: '2-screenshot',
    caption: 'From a screenshot, agents guess.',
    note: 'Real agent run',
    voice:
      'Give an agent a screenshot, and it guesses. Wrong heading level, wrong component, wrong badge size.',
  },
  {
    id: '3-design',
    caption: 'Your real components, checked as you design.',
    note: 'Error planted for the demo',
    voice:
      'In Screen Builder, you design with your own components. Every choice is checked. If a value does not exist in your design system, you see it, and you fix it before anyone builds it.',
  },
  {
    id: '4-agent',
    caption: 'The agent reads the exact spec over MCP.',
    note: 'Real run, 1.5x. Starts from generated code',
    voice:
      'Then you ask your coding agent for the screen. It reads the exact spec over MCP, starts from the generated code, and writes the page into your app. This is a real run, and this is the real page.',
  },
  {
    id: '5-match',
    caption: 'And it matches.',
    note: 'Real comparison',
    voice:
      'Compare the page with the design. Zero difference. The screenshot version was five percent off.',
  },
  {
    id: '6-library',
    caption: 'Your library. No adapter to write.',
    note: 'Waiting time cut',
    voice:
      'Bring your own library from a folder, git, or npm. Pick the components, check them, save, and design with them.',
  },
  {
    id: '7-end',
    caption: 'Open source. Runs locally.',
    voice: 'Screen Builder. Open source, and it runs on your own computer.',
  },
];
