import { describe, expect, it } from 'vitest';
import {
  DEVICE_STORAGE_KEY,
  DEVICES,
  deviceById,
  frameLayout,
  readDevice,
  writeDevice,
} from './device-width.ts';

const device = (id: string) => deviceById(id);

describe('frameLayout', () => {
  it.each([
    { name: 'fit follows the well', id: 'fit', available: 900, layout: { width: null, scale: 1 } },
    { name: 'phone fits as is', id: 'phone', available: 900, layout: { width: 375, scale: 1 } },
    { name: 'tablet fits as is', id: 'tablet', available: 768, layout: { width: 768, scale: 1 } },
    {
      name: 'desktop is scaled down',
      id: 'desktop',
      available: 640,
      layout: { width: 1280, scale: 0.5 },
    },
    {
      name: 'phone in a narrow well',
      id: 'phone',
      available: 300,
      layout: { width: 375, scale: 0.8 },
    },
    {
      name: 'nothing is scaled before measuring',
      id: 'desktop',
      available: 0,
      layout: { width: 1280, scale: 1 },
    },
  ])('$name', ({ id, available, layout }) => {
    expect(frameLayout(device(id), available)).toEqual(layout);
  });
});

describe('the saved choice', () => {
  const storageWith = (value: string | null | Error) => ({
    getItem: (key: string) => {
      if (value instanceof Error) throw value;
      return key === DEVICE_STORAGE_KEY ? value : null;
    },
  });

  it.each([
    { name: 'nothing saved', stored: null, id: 'fit' },
    { name: 'a saved option', stored: 'tablet', id: 'tablet' },
    { name: 'something that is not an option', stored: 'watch', id: 'fit' },
    { name: 'storage that throws', stored: new Error('blocked'), id: 'fit' },
  ])('reads $name', ({ stored, id }) => {
    expect(readDevice(storageWith(stored))).toBe(id);
  });

  it('reads Fit without storage', () => {
    expect(readDevice(undefined)).toBe('fit');
  });

  it('writes under one key, and survives storage that throws', () => {
    const written = new Map<string, string>();
    writeDevice({ setItem: (key, value) => void written.set(key, value) }, 'phone');
    expect([...written]).toEqual([[DEVICE_STORAGE_KEY, 'phone']]);
    expect(() =>
      writeDevice(
        {
          setItem: () => {
            throw new Error('full');
          },
        },
        'phone',
      ),
    ).not.toThrow();
  });

  it('offers the four options, with fit first', () => {
    expect(DEVICES.map((option) => option.id)).toEqual(['fit', 'phone', 'tablet', 'desktop']);
  });
});
