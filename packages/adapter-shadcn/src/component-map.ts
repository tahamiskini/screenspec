import type { ComponentMap, ComponentMapEntry, ImportRef } from '@screen-builder/catalog';
import type { ElementType } from 'react';
import { Badge } from '../ui/badge.tsx';
import { Button } from '../ui/button.tsx';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '../ui/card.tsx';
import { Input } from '../ui/input.tsx';
import { Label } from '../ui/label.tsx';
import { ShadcnFrameProvider } from './frame-provider.tsx';
import { INLINE } from './inline.ts';
import { moduleFor } from './module.ts';
import { shadcnStack } from './stack.ts';

/** One export of a component's own module, e.g. `import { CardHeader } from '@/components/ui/card'`. */
const ui = (name: string): ImportRef => ({ from: moduleFor(name), name });

const title = (text: string) => ({ component: 'CardTitle', slots: { children: [text] } });

/** shadcn/ui components for the canvas, live view and TSX export. Safe to load in a browser. */
export const shadcnMap: ComponentMap<ElementType> = {
  designSystem: 'shadcn',
  stack: shadcnStack,
  provider: ShadcnFrameProvider,
  components: {
    Button: {
      render: Button,
      import: ui('Button'),
      preview: { props: { size: 'sm' }, text: 'Button' },
      inline: INLINE.Button,
    },
    Badge: {
      render: Badge,
      import: ui('Badge'),
      preview: { text: 'Badge' },
      inline: INLINE.Badge,
    },
    Input: {
      render: Input,
      import: ui('Input'),
      preview: { props: { placeholder: 'Text' } },
    },
    Label: {
      render: Label,
      import: ui('Label'),
      preview: { text: 'Label' },
    },
    Card: {
      render: Card,
      import: ui('Card'),
      preview: false,
      starter: {
        slots: {
          children: [
            { component: 'CardHeader', slots: { children: [title('Card title')] } },
            { component: 'CardContent', slots: { children: ['Card content'] } },
          ],
        },
      },
    },
    CardHeader: part(CardHeader, 'CardHeader', { slots: { children: [title('Card title')] } }),
    CardTitle: part(CardTitle, 'CardTitle', { slots: { children: ['Card title'] } }),
    CardContent: part(CardContent, 'CardContent', { slots: { children: ['Card content'] } }),
    CardFooter: part(CardFooter, 'CardFooter'),
  },
};

/** A card part: no preview of its own, as it only makes sense inside a card. */
function part(
  render: ElementType,
  name: string,
  starter?: ComponentMapEntry<ElementType>['starter'],
): ComponentMapEntry<ElementType> {
  return { render, import: ui(name), preview: false, ...(starter ? { starter } : {}) };
}
