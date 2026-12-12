import { IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { cn } from '../ui/cn.ts';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '../ui/command.tsx';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover.tsx';
import { DesignSystemLabel } from './DesignSystemLabel.tsx';

/** One saved screen in the list: its file name and the design system it uses. */
export interface SavedScreenItem {
  readonly name: string;
  readonly designSystem: { readonly name: string; readonly version: string };
}

/**
 * A searchable list of saved screens in a popover. Choosing one calls `onValueChange` with its name; the
 * control never shows a chosen value, since it opens things rather than selecting one.
 */
export function OpenScreen({
  screens,
  emptyMessage,
  onValueChange,
  onOpenChange,
  className,
}: {
  screens: readonly SavedScreenItem[];
  emptyMessage: string;
  onValueChange: (name: string) => void;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        onOpenChange?.(next);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-label="Open a saved screen"
          className={cn(
            'flex h-[34px] min-w-30 cursor-pointer items-center gap-2 rounded-sm border border-ink bg-background px-2.5 text-left text-[13px] text-muted-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring/30',
            className,
          )}
        >
          <IconSearch size={14} stroke={1.75} className="shrink-0" aria-hidden />
          <span className="truncate">Open a saved screen</span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80">
        <Command>
          <CommandInput aria-label="Search saved screens" placeholder="Search saved screens" />
          <CommandList>
            <CommandEmpty>{emptyMessage}</CommandEmpty>
            {screens.map(({ name, designSystem }) => (
              <CommandItem
                key={name}
                value={name}
                keywords={[designSystem.name, designSystem.version]}
                onSelect={() => {
                  setOpen(false);
                  onValueChange(name);
                }}
              >
                <span className="min-w-0 truncate">{name}</span>
                <DesignSystemLabel
                  name={designSystem.name}
                  version={designSystem.version}
                  className="ml-auto text-xs"
                />
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
