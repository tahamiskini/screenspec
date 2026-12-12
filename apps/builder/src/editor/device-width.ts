/** The canvas widths the width switch offers. */
export type DeviceId = 'fit' | 'phone' | 'tablet' | 'desktop';

/** One width setting: `width` is the frame's width in pixels, or null to follow the canvas well. */
export interface Device {
  readonly id: DeviceId;
  readonly label: string;
  readonly width: number | null;
}

/** The width switch's options, in the order they are shown. */
export const DEVICES: readonly Device[] = [
  { id: 'fit', label: 'Fit', width: null },
  { id: 'phone', label: 'Phone', width: 375 },
  { id: 'tablet', label: 'Tablet', width: 768 },
  { id: 'desktop', label: 'Desktop', width: 1280 },
];

/** Where the choice is kept. It is a view setting of this browser, not part of a saved screen. */
export const DEVICE_STORAGE_KEY = 'screen-builder:device';

/** The frame's width in pixels (null: follow the well) and the scale that fits it into `available` pixels. */
export interface FrameLayout {
  readonly width: number | null;
  readonly scale: number;
}

/**
 * How the frame is laid out in a well `available` pixels wide: a fixed width wider than the well is
 * scaled down to fit it; narrower ones keep their size. Nothing is scaled before the well is measured.
 */
export function frameLayout(device: Device, available: number): FrameLayout {
  const { width } = device;
  if (width === null) return { width: null, scale: 1 };
  return { width, scale: available > 0 && width > available ? available / width : 1 };
}

/** The device with this id, or Fit. */
export function deviceById(id: unknown): Device {
  return DEVICES.find((device) => device.id === id) ?? (DEVICES[0] as Device);
}

/** The saved choice, or Fit when there is none, it is not one of the options, or storage is unavailable. */
export function readDevice(storage: Pick<Storage, 'getItem'> | undefined): DeviceId {
  try {
    return deviceById(storage?.getItem(DEVICE_STORAGE_KEY)).id;
  } catch {
    return 'fit';
  }
}

/** Keeps the choice. A browser that refuses storage just forgets it at the next start. */
export function writeDevice(storage: Pick<Storage, 'setItem'> | undefined, id: DeviceId): void {
  try {
    storage?.setItem(DEVICE_STORAGE_KEY, id);
  } catch {
    // Storage is full or blocked: the choice only lasts for this session.
  }
}
