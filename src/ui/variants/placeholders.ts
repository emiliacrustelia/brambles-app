// Variant values of themes that are not built yet render the Sunny Squares implementation.
// Increment 3 replaces every entry; a test lists them so none is forgotten.
export interface PlaceholderVariant {
  readonly component: string;
  readonly variant: string;
}

export function placeholders(component: string, variants: readonly string[]): readonly PlaceholderVariant[] {
  return variants.map((variant) => ({ component, variant }));
}
