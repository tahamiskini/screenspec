/** CSS imported as text with a `?inline` query, as Vite does. Lets a design system's `components.ts` type-check without Vite's types. */
declare module '*?inline' {
  const css: string;
  export default css;
}
