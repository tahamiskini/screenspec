import { type ComponentPropsWithRef, type ReactNode, useId, useState } from 'react';
import type { CompareRegion, CompareResponse, CompareSize } from '../compare-api.ts';
import { Badge } from '../ui/badge.tsx';
import { cn } from '../ui/cn.ts';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../ui/tabs.tsx';

const percent = (share: number) => `${(share * 100).toFixed(2)}%`;
const regionKey = (region: CompareRegion) =>
  `${region.x},${region.y},${region.width},${region.height}`;
const regionLabel = (region: CompareRegion) =>
  `x ${region.x}, y ${region.y}, ${region.width} by ${region.height} px`;
const dataUrl = (png: string) => `data:image/png;base64,${png}`;

/** The region boxes, positioned by percent of the compared size so they scale with the picture. */
function RegionBoxes({
  regions,
  size,
  active,
}: {
  regions: readonly CompareRegion[];
  size: CompareSize;
  active: string | undefined;
}) {
  return regions.map((region) => (
    <div
      key={regionKey(region)}
      aria-hidden
      data-active={regionKey(region) === active || undefined}
      className="pointer-events-none absolute border-2 border-danger data-[active]:border-4 data-[active]:bg-danger/15"
      style={{
        left: `${(region.x / size.width) * 100}%`,
        top: `${(region.y / size.height) * 100}%`,
        width: `${(region.width / size.width) * 100}%`,
        height: `${(region.height / size.height) * 100}%`,
      }}
    />
  ));
}

/**
 * One picture on a stage the size of the compared area: the picture sits at the top left at its own size
 * (a shorter one leaves empty space, which counts as a difference), and `children` draw over it.
 */
function Stage({
  png,
  alt,
  imageSize,
  size,
  className,
  imageStyle,
  children,
}: {
  png: string;
  alt: string;
  imageSize: CompareSize;
  size: CompareSize;
  className?: string;
  imageStyle?: ComponentPropsWithRef<'img'>['style'];
  children?: ReactNode;
}) {
  return (
    <div
      className={cn('relative w-full overflow-hidden border border-ink bg-desk', className)}
      style={{ aspectRatio: `${size.width} / ${size.height}` }}
    >
      <img
        src={dataUrl(png)}
        alt={alt}
        className="absolute top-0 left-0 block"
        style={{ width: `${(imageSize.width / size.width) * 100}%`, ...imageStyle }}
      />
      {children}
    </div>
  );
}

/** The overlay: your app over the design, with a range input that decides how much of it shows. */
function Overlay({ result, active }: { result: CompareResponse; active: string | undefined }) {
  const [shown, setShown] = useState(50);
  const { size } = result;
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-[13px]">
        Your app shows up to
        <input
          type="range"
          min={0}
          max={100}
          value={shown}
          aria-valuetext={`${shown}% of the width`}
          onChange={(event) => setShown(Number(event.currentTarget.value))}
          className="w-64"
        />
        <span className="tabular-nums">{shown}%</span>
      </label>
      <Stage png={result.design} alt="Design" imageSize={result.designSize} size={size}>
        <img
          src={dataUrl(result.built)}
          alt="Your app over the design"
          className="absolute top-0 left-0 block"
          style={{
            width: `${(result.builtSize.width / size.width) * 100}%`,
            clipPath: `inset(0 ${100 - shown}% 0 0)`,
          }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 w-px bg-ink"
          style={{ left: `${shown}%` }}
        />
        <RegionBoxes regions={result.regions} size={size} active={active} />
      </Stage>
    </div>
  );
}

/**
 * The answer of a comparison: the verdict, the pictures in three views (side by side, overlay, difference)
 * with the differing regions outlined, and the regions as a list. Choosing a region marks it in the views.
 */
export function CompareResult({ result }: { result: CompareResponse }) {
  const [active, setActive] = useState<string>();
  const regionsId = useId();
  const { size, designSize, builtSize } = result;
  const sizesDiffer =
    designSize.width !== builtSize.width || designSize.height !== builtSize.height;

  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex flex-wrap items-center gap-2 text-[13px]">
        <Badge variant={result.pass ? 'default' : 'destructive'}>
          {result.pass ? 'Pass' : 'Fail'}
        </Badge>
        <span>
          {percent(result.share)} of pixels differ (limit {percent(result.threshold)}) at{' '}
          {result.width} px
        </span>
      </p>
      {sizesDiffer && (
        <p className="m-0 text-xs text-muted-foreground">
          The pictures differ in size: design {designSize.width}x{designSize.height}, your app{' '}
          {builtSize.width}x{builtSize.height}. The area only one covers counts as different.
        </p>
      )}
      <Tabs defaultValue="side-by-side">
        <TabsList aria-label="View">
          <TabsTrigger value="side-by-side">Side by side</TabsTrigger>
          <TabsTrigger value="overlay">Overlay</TabsTrigger>
          <TabsTrigger value="diff">Difference</TabsTrigger>
        </TabsList>
        <TabsContent value="side-by-side">
          <div className="grid grid-cols-2 gap-3">
            <figure className="m-0 flex flex-col gap-1">
              <figcaption className="text-xs font-semibold">Design</figcaption>
              <Stage png={result.design} alt="Design" imageSize={designSize} size={size}>
                <RegionBoxes regions={result.regions} size={size} active={active} />
              </Stage>
            </figure>
            <figure className="m-0 flex flex-col gap-1">
              <figcaption className="text-xs font-semibold">Your app</figcaption>
              <Stage png={result.built} alt="Your app" imageSize={builtSize} size={size}>
                <RegionBoxes regions={result.regions} size={size} active={active} />
              </Stage>
            </figure>
          </div>
        </TabsContent>
        <TabsContent value="overlay">
          <Overlay result={result} active={active} />
        </TabsContent>
        <TabsContent value="diff">
          <Stage png={result.diff} alt="Difference" imageSize={size} size={size} />
        </TabsContent>
      </Tabs>
      {result.regions.length > 0 && (
        <section aria-labelledby={regionsId} className="flex flex-col gap-1">
          <h3 id={regionsId} className="m-0 text-[13px] font-semibold">
            Regions that differ ({result.regions.length})
          </h3>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {result.regions.map((region, index) => (
              <li key={regionKey(region)}>
                <button
                  type="button"
                  aria-pressed={regionKey(region) === active}
                  onClick={() =>
                    setActive((current) =>
                      current === regionKey(region) ? undefined : regionKey(region),
                    )
                  }
                  className="cursor-pointer rounded-sm border border-ink bg-panel px-2 py-0.5 text-xs tabular-nums outline-none hover:bg-desk focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-highlight"
                >
                  {index + 1}. {regionLabel(region)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
