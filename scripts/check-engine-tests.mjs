#!/usr/bin/env node
// Engine test guard (CLAUDE.md rule 7, .claude/rules/engine.md): every module under src/engine
// that has runtime code has a sibling `<name>.test.ts`. Modules that only declare types
// (type aliases, interfaces, type-only imports and exports) are exempt.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export function isTypeOnlyModule(source, fileName = 'm.ts') {
  const sf = ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, false, ts.ScriptKind.TS);
  return sf.statements.every((s) => {
    if (ts.isTypeAliasDeclaration(s) || ts.isInterfaceDeclaration(s)) return true;
    if (ts.isImportDeclaration(s)) return Boolean(s.importClause?.isTypeOnly) || !s.importClause;
    if (ts.isExportDeclaration(s)) return s.isTypeOnly;
    if (ts.isModuleDeclaration(s)) return Boolean(s.modifiers?.some((m) => m.kind === ts.SyntaxKind.DeclareKeyword));
    return false;
  });
}

export function findUntested(engineDir) {
  const missing = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) {
        walk(p);
        continue;
      }
      if (!/\.ts$/.test(e.name) || /\.(test|d)\.ts$/.test(e.name)) continue;
      const test = join(dir, `${basename(e.name, '.ts')}.test.ts`);
      if (existsSync(test)) continue;
      if (isTypeOnlyModule(readFileSync(p, 'utf8'), p)) continue;
      missing.push(p);
    }
  };
  if (existsSync(engineDir)) walk(engineDir);
  return missing.sort();
}

function main() {
  const dir = resolve(process.argv[2] ?? 'src/engine');
  const missing = findUntested(dir);
  if (missing.length) {
    console.error(`check-engine-tests FAILED: engine modules without a sibling *.test.ts:\n- ${missing.map((m) => relative(process.cwd(), m)).join('\n- ')}`);
    process.exit(1);
  }
  console.log('check-engine-tests OK.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
