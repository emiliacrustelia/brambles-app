// A tiny signal so the child layout re-reads the profile when the picker saved a new theme, which
// updates the ThemeProvider at once (PLAN §9.4). It carries no data: the database stays the source
// of truth (§6.5).
const listeners = new Set<() => void>();

export function onProfileThemeSaved(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyProfileThemeSaved(): void {
  for (const l of [...listeners]) l();
}
