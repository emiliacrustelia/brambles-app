// src/theme/themes.ts is the designer's file, copied byte for byte from design/themes.ts
// (PLAN §9.1). It changes only when the designer ships a new file.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('themes.ts', () => {
  it('is byte-identical to design/themes.ts', () => {
    const root = join(__dirname, '..', '..');
    const designer = readFileSync(join(root, 'design', 'themes.ts'));
    const copy = readFileSync(join(root, 'src', 'theme', 'themes.ts'));
    expect(copy.equals(designer)).toBe(true);
  });
});
