import { SegmentedControl, Tooltip, VisuallyHidden } from '@mantine/core';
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

const DEVICE_ICONS: Record<DeviceId, ComponentType<{ size: number; stroke: number }>> = {
  fit: IconArrowAutofitWidth,
  phone: IconDeviceMobile,
  tablet: IconDeviceTablet,
  desktop: IconDeviceDesktop,
};

const DEVICE_OPTIONS = DEVICES.map(({ id, label, width }) => {
  const Icon = DEVICE_ICONS[id];
  const name = width === null ? `${label} to the canvas area` : `${label}, ${width}px wide`;
  return {
    value: id,
    label: (
      <Tooltip label={name} openDelay={300}>
        <span className="tb-device">
          <Icon size={16} stroke={1.75} />
          <VisuallyHidden>{name}</VisuallyHidden>
        </span>
      </Tooltip>
    ),
  };
});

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
    <div className="canvas-bar" ref={setBar}>
      <div className="canvas-bar-inner">
        <SegmentedControl
          size="xs"
          aria-label="Canvas width"
          classNames={{
            root: 'tb-seg',
            control: 'tb-seg-control',
            indicator: 'tb-seg-indicator',
            label: 'tb-seg-label tb-seg-label-icon',
          }}
          data={DEVICE_OPTIONS}
          value={device}
          onChange={(next) => setDevice(next as DeviceId)}
        />
        {width !== null && scale < 1 && (
          <span className="canvas-readout">
            {width} px · {Math.round(scale * 100)}%
          </span>
        )}
      </div>
    </div>
  );
}
