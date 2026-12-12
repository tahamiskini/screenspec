/** Where the components are imported from in the project that uses them (shadcn's `ui` alias). */
export const MODULE_PREFIX = '@/components/ui';

/** The file (without extension) that exports each component, when it isn't the lower-cased name. */
const FILES: Readonly<Record<string, string>> = {
  CardHeader: 'card',
  CardTitle: 'card',
  CardContent: 'card',
  CardFooter: 'card',
};

/** The module a component is imported from, e.g. "@/components/ui/button" for Button. */
export function moduleFor(component: string): string {
  return `${MODULE_PREFIX}/${FILES[component] ?? component.toLowerCase()}`;
}
