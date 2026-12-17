import { LAYOUTS } from '@screen-builder/spec';
import {
  IconColumns2,
  IconDownload,
  IconExternalLink,
  IconGitCompare,
  IconLayoutDashboard,
  IconLayoutSidebar,
  IconSquare,
} from '@tabler/icons-react';
import type { ComponentPropsWithRef, ComponentType, ReactNode } from 'react';
import { Button } from '../ui/button.tsx';
import { cn } from '../ui/cn.ts';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '../ui/dropdown-menu.tsx';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.tsx';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.tsx';

/** The logo mark and the product name. The name hides on narrow windows. */
export function Brand() {
  return (
    <div className="flex h-8 flex-none items-center gap-2.5 border-r border-ink pr-4 text-[15px] font-semibold whitespace-nowrap max-[1200px]:pr-3">
      <span
        aria-hidden
        className="grid size-6 place-items-center rounded-sm border border-ink bg-primary text-primary-foreground"
      >
        <IconLayoutDashboard size={14} stroke={2} />
      </span>
      <span className="max-[1180px]:hidden">Screen Builder</span>
    </div>
  );
}

/** A vertical rule between toolbar groups. */
export function ToolbarDivider() {
  return <span aria-hidden className="h-6 w-px flex-none bg-ink" />;
}

/** `children` with a tooltip. `disabled` keeps the child and drops the tooltip. */
export function Tip({
  label,
  disabled,
  children,
}: {
  label: ReactNode;
  disabled?: boolean;
  children: ReactNode;
}) {
  if (disabled) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

const LAYOUT_ICONS: Record<string, ComponentType<{ size?: number; stroke?: number }>> = {
  'single-column': IconSquare,
  sidebar: IconLayoutSidebar,
  'two-column': IconColumns2,
};

/**
 * The screen layouts as a segmented control. When `compact` each segment shows an icon (its name stays
 * the accessible name and becomes the tooltip), so the control fits a narrow toolbar.
 */
export function LayoutSwitch({
  value,
  compact,
  onValueChange,
}: {
  value: string;
  compact: boolean;
  onValueChange: (layout: string) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Layout"
      value={value}
      // Clicking the chosen layout again would give '', and a screen always has a layout.
      onValueChange={(next) => next && onValueChange(next)}
      className="shrink-0 gap-0.5 rounded-sm border border-ink bg-desk p-0.5"
    >
      {Object.values(LAYOUTS).map((layout) => {
        const Icon = LAYOUT_ICONS[layout.id] ?? IconSquare;
        return (
          <Tip key={layout.id} label={layout.label} disabled={!compact}>
            <ToggleGroupItem
              value={layout.id}
              aria-label={compact ? layout.label : undefined}
              className="rounded-[1px]"
            >
              {compact ? <Icon size={16} stroke={1.75} /> : layout.label}
            </ToggleGroupItem>
          </Tip>
        );
      })}
    </ToggleGroup>
  );
}

/** The Export menu button; put `DropdownMenuItem`s inside. Its text hides, tooltip on, when `collapsed`. */
export function ExportMenu({ collapsed, children }: { collapsed: boolean; children: ReactNode }) {
  return (
    <DropdownMenu>
      <Tip label="Export" disabled={!collapsed}>
        <DropdownMenuTrigger asChild>
          <Button aria-label="Export" className={cn(collapsed && 'w-[34px] px-0')}>
            <IconDownload size={14} stroke={1.75} aria-hidden />
            {!collapsed && 'Export'}
          </Button>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A link to the screen's live view, styled as an outlined button. */
export function LiveViewLink({
  collapsed,
  href,
  ...props
}: ComponentPropsWithRef<'a'> & { collapsed: boolean; href: string }) {
  return (
    <Tip label="Live view" disabled={!collapsed}>
      <Button asChild className={cn(collapsed && 'w-[34px] px-0')}>
        <a href={href} target="_blank" rel="noreferrer" aria-label="Live view" {...props}>
          {!collapsed && 'Live view'}
          <IconExternalLink size={14} stroke={1.75} aria-hidden />
        </a>
      </Button>
    </Tip>
  );
}

/** A link to the screen's live view with the Compare panel open (ADR 35), as an icon button. */
export function CompareLink({ href, ...props }: ComponentPropsWithRef<'a'> & { href: string }) {
  return (
    <Tip label="Compare with your app">
      <Button asChild size="icon">
        <a
          href={href}
          target="_blank"
          rel="noreferrer"
          aria-label="Compare with your app"
          {...props}
        >
          <IconGitCompare size={16} stroke={1.75} aria-hidden />
        </a>
      </Button>
    </Tip>
  );
}
