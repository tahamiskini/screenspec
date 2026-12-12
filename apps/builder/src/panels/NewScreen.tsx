import { IconFilePlus } from '@tabler/icons-react';
import { Button } from '../ui/button.tsx';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu.tsx';
import { DesignSystemLabel } from './DesignSystemLabel.tsx';
import { Tip } from './toolbar-parts.tsx';

/** A design system a new screen can start from. */
export interface NewScreenChoice {
  /** The catalog id, e.g. "acme@1.0.0". */
  readonly id: string;
  /** The design system's name and version, e.g. "acme" and "1.0.0". */
  readonly name: string;
  readonly version: string;
}

/**
 * The New screen button. With one design system it starts a screen at once. With several it asks which
 * one: `choices` lists the last used first, and the menu opens on it, so Enter takes the default.
 */
export function NewScreen({
  choices,
  onCreate,
}: {
  choices: readonly NewScreenChoice[];
  onCreate: (id: string) => void;
}) {
  const [first] = choices;
  const button = (
    <Button
      size="icon"
      aria-label="New screen"
      onClick={choices.length === 1 && first ? () => onCreate(first.id) : undefined}
    >
      <IconFilePlus size={16} stroke={1.75} aria-hidden />
    </Button>
  );
  if (choices.length <= 1) {
    return <Tip label="New screen">{button}</Tip>;
  }
  return (
    <DropdownMenu>
      <Tip label="New screen">
        <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent aria-label="Design system for the new screen">
        {choices.map((choice, index) => (
          <DropdownMenuItem key={choice.id} onSelect={() => onCreate(choice.id)}>
            <DesignSystemLabel name={choice.name} version={choice.version} />
            {index === 0 && (
              <span className="flex-none text-xs text-muted-foreground">(last used)</span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
