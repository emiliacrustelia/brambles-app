// C11 v4 (PLAN §6.13): the root layout and every route file export an expo-router ErrorBoundary.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const APP = join(__dirname, '..');

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === '__tests__' ? [] : routeFiles(p);
    return /\.tsx$/.test(name) && !name.startsWith('+') ? [p] : [];
  });
}

describe('route error boundaries', () => {
  const files = routeFiles(APP).map((f) => f.slice(APP.length + 1));

  it('finds the route files', () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it.each(files)('%s exports ErrorBoundary', (file) => {
    const src = readFileSync(join(APP, file), 'utf8');
    expect(src).toMatch(/^export \{ RouteErrorBoundary as ErrorBoundary \} from '@\/diagnostics\/RouteErrorBoundary';$/m);
  });
});
