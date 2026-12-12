import {
  IconArrowAutofitWidth,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTablet,
} from '@tabler/icons-react';
import { type ComponentType, useState } from 'react';
import { DEVICES, type DeviceId, deviceById, frameLayout } from '../editor/device-width.ts';
import { useDevice } from '../editor/frame-context.tsx';
import { useWellSize } from '../editor/use-well-size.ts';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group.tsx';
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip.tsx';

const DEVICE_ICONS: Record<DeviceId, ComponentType<{ size: number; stroke: number }>> = {
  fit: IconArrowAutofitWidth,
  phone: IconDeviceMobile,
  tablet: IconDeviceTablet,
  desktop: IconDeviceDesktop,
};

/**
 * The bar above the canvas well: the device width switch, and the frame's width and scale when a wide
 * device is scaled down to fit.
 */
export function CanvasBar() {
  const [device, setDevice] = useDevice();
  const [bar, setBar] = useState<HTMLDivElement | null>(null);
  const well = useWellSize(bar);
  const { width, scale } = frameLayout(deviceById(device), well.width);

  return (
    <div className="flex flex-none justify-center px-7 pt-2.5" ref={setBar}>
      <div className="relative">
        <ToggleGroup
          type="single"
          aria-label="Canvas width"
          value={device}
          // Clicking the chosen width again would give '', and a width is always chosen.
          onValueChange={(next) => next && setDevice(next as DeviceId)}
          className="gap-0.5 rounded-sm border border-ink bg-desk p-0.5"
        >
          {DEVICES.map(({ id, label, width: deviceWidth }) => {
            const Icon = DEVICE_ICONS[id];
            const name =
              deviceWidth === null
                ? `${label} to the canvas area`
                : `${label}, ${deviceWidth}px wide`;
            return (
              <Tooltip key={id}>
                <TooltipTrigger asChild>
                  <ToggleGroupItem value={id} aria-label={name} className="gap-1.5 rounded-[1px]">
                    <Icon size={16} stroke={1.75} aria-hidden />
                    {label}
                  </ToggleGroupItem>
                </TooltipTrigger>
                <TooltipContent>{name}</TooltipContent>
              </Tooltip>
            );
          })}
        </ToggleGroup>
        {width !== null && scale < 1 && (
          <span className="absolute top-1/2 left-[calc(100%+12px)] -translate-y-1/2 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
            {width} px · {Math.round(scale * 100)}%
          </span>
        )}
      </div>
    </div>
  );
}
