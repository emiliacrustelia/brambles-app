// Inbound links (A40): in production every inbound path opens the app at its start screen.
// Development builds keep the path so the dev client can open routes directly.
export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return __DEV__ ? path : '/';
}
