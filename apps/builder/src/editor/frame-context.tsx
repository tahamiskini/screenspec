import { createContext, type ReactNode, useContext, useState } from 'react';
import { type DeviceId, readDevice, writeDevice } from './device-width.ts';

/** The canvas frame once its document is ready: the iframe element, and the page inside it. */
export interface FrameHandle {
  readonly element: HTMLIFrameElement;
  readonly document: Document;
}

interface FrameContextValue {
  readonly frame: FrameHandle | null;
  readonly setFrame: (frame: FrameHandle | null) => void;
  readonly device: DeviceId;
  readonly setDevice: (device: DeviceId) => void;
}

const FrameContext = createContext<FrameContextValue | null>(null);

/**
 * Holds what the canvas frame shares with the rest of the editor: the frame itself, for drag and drop
 * and shortcuts, and the chosen device width, for the toolbar's switch. Neither belongs in the editor
 * store, which holds only the screen being edited.
 */
export function FrameProvider({ children }: { children: ReactNode }) {
  const [frame, setFrame] = useState<FrameHandle | null>(null);
  // Read once at start; every change goes through setDevice, which also saves it.
  const [device, setDeviceState] = useState<DeviceId>(() => readDevice(browserStorage()));
  const setDevice = (next: DeviceId) => {
    writeDevice(browserStorage(), next);
    setDeviceState(next);
  };
  return (
    <FrameContext.Provider value={{ frame, setFrame, device, setDevice }}>
      {children}
    </FrameContext.Provider>
  );
}

function browserStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function useFrameContext(): FrameContextValue {
  const value = useContext(FrameContext);
  if (!value) {
    throw new Error('The canvas frame must be used inside <FrameProvider>');
  }
  return value;
}

/** The canvas frame, or null before it is ready. */
export function useFrame(): FrameHandle | null {
  return useFrameContext().frame;
}

/** For the frame component to report itself. */
export function useSetFrame(): (frame: FrameHandle | null) => void {
  return useFrameContext().setFrame;
}

/** The chosen device width and a function to change it. */
export function useDevice(): readonly [DeviceId, (device: DeviceId) => void] {
  const { device, setDevice } = useFrameContext();
  return [device, setDevice];
}
