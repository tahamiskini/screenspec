import { useId } from 'react';
import type { CompareWidth } from '../compare-api.ts';
import { Alert, AlertDescription, AlertTitle } from '../ui/alert.tsx';
import { Button } from '../ui/button.tsx';
import { Field, FieldDescription, FieldLabel } from '../ui/field.tsx';
import { Input } from '../ui/input.tsx';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select.tsx';
import { CompareResult } from './CompareResult.tsx';
import { useCompare, WIDTH_CHOICES } from './use-compare.ts';

/**
 * Compares a saved screen with the page of the running app (ADR 35): the user gives a URL and a width, and
 * sees where the two pictures differ. Give it a `key` of the screen name.
 */
export function ComparePanel({ name }: { name: string }) {
  const { url, setUrl, width, setWidth, run, mutation } = useCompare(name);
  const urlId = useId();
  const widthId = useId();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 border-b border-ink bg-background p-4 text-ink"
    >
      <h2 id={headingId} className="m-0 text-[15px] font-semibold">
        Compare with your app
      </h2>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          run();
        }}
      >
        <Field className="min-w-72 flex-1">
          <FieldLabel htmlFor={urlId}>URL of your app</FieldLabel>
          <Input
            id={urlId}
            type="url"
            required
            placeholder="http://localhost:5173/login"
            value={url}
            onChange={(event) => setUrl(event.currentTarget.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={widthId}>Page width</FieldLabel>
          <Select
            value={String(width)}
            onValueChange={(next) => setWidth(Number(next) as CompareWidth)}
          >
            <SelectTrigger id={widthId} className="w-28">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WIDTH_CHOICES.map((choice) => (
                <SelectItem key={choice.value} value={choice.value}>
                  {choice.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Button type="submit" variant="highlight" disabled={mutation.isPending}>
          Compare
        </Button>
      </form>
      <FieldDescription className="m-0">
        Takes a picture of this screen and of your page in headless Chromium. The page must show the
        screen without signing in.
      </FieldDescription>
      {mutation.isPending && (
        <p role="status" className="m-0 text-[13px] text-muted-foreground">
          Comparing…
        </p>
      )}
      {mutation.isError && (
        <Alert variant="destructive">
          <AlertTitle>Can’t compare</AlertTitle>
          <AlertDescription>{mutation.error.message}</AlertDescription>
        </Alert>
      )}
      {mutation.data && !mutation.isPending && <CompareResult result={mutation.data} />}
    </section>
  );
}
