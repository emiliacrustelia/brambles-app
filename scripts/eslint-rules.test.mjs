// Lint-rule fixtures (PLAN §6.12, §11.5): the project's hard bans fail lint where they apply,
// and only there. Each case lints a snippet as if it lived at the given path.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ESLint } from 'eslint';

const eslint = new ESLint({ cwd: process.cwd() });
async function ruleIds(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((m) => m.ruleId ?? m.message);
}

const FAILS = [
  ['fetch in src/', 'export async function f() { return fetch("https://x.example"); }', 'src/features/x.ts', 'no-restricted-globals'],
  ['globalThis.fetch in app/', 'export const f = () => globalThis.fetch("/x");', 'app/x.tsx', 'no-restricted-syntax'],
  ['XMLHttpRequest', 'export const x = new XMLHttpRequest();', 'src/x.ts', 'no-restricted-globals'],
  ['WebSocket', 'export const w = new WebSocket("wss://x");', 'src/x.ts', 'no-restricted-globals'],
  ['EventSource', 'export const e = new EventSource("/x");', 'src/x.ts', 'no-restricted-globals'],
  ['console.log in src/', 'export function f() { console.log("hi"); }', 'src/features/x.ts', 'no-console'],
  ['console.error in app/', 'export function f() { console.error("hi"); }', 'app/x.tsx', 'no-console'],
  ['react import in src/engine', "import { useState } from 'react';\nexport const x = useState;", 'src/engine/x.ts', 'no-restricted-imports'],
  ['react-native import in src/engine', "import { Platform } from 'react-native';\nexport const x = Platform;", 'src/engine/x.ts', 'no-restricted-imports'],
  ['expo-* import in src/engine', "import * as Crypto from 'expo-crypto';\nexport const x = Crypto;", 'src/engine/game/x.ts', 'no-restricted-imports'],
  ['expo-updates import', "import * as Updates from 'expo-updates';\nexport const x = Updates;", 'src/x.ts', 'no-restricted-imports'],
  ['WebView import', "import { WebView } from 'react-native-webview';\nexport const x = WebView;", 'app/x.tsx', 'no-restricted-imports'],
  ['analytics import', "import * as Sentry from '@sentry/react-native';\nexport const x = Sentry;", 'src/x.ts', 'no-restricted-imports'],
  ['Linking outside app/parent', "import { Linking } from 'react-native';\nexport const x = Linking;", 'app/child/x.tsx', 'no-restricted-imports'],
  ['expo-linking outside app/parent', "import * as L from 'expo-linking';\nexport const x = L;", 'src/features/x.ts', 'no-restricted-imports'],
  ['setInterval in app/play', 'export const t = setInterval(() => {}, 100);', 'app/play/x.tsx', 'no-restricted-globals'],
  ['setInterval in src/ui/game', 'export const t = setInterval(() => {}, 100);', 'src/ui/game/x.tsx', 'no-restricted-globals'],
  ['setInterval in src/features/play', 'export const t = setInterval(() => {}, 100);', 'src/features/play/x.ts', 'no-restricted-globals'],
  ['remote image uri', 'export const s = { uri: "https://cdn.example/a.png" };', 'src/ui/x.tsx', 'no-restricted-syntax'],
  ['protocol-relative uri', 'export const s = { uri: "//cdn.example/a.png" };', 'src/ui/x.tsx', 'no-restricted-syntax'],
  ['remote font in useFonts', 'declare const useFonts: (m: object) => void;\nexport const f = () => useFonts({ A: "https://fonts.example/a.ttf" });', 'src/theme/x.ts', 'no-restricted-syntax'],
  ['Asset.fromURI', 'declare const Asset: { fromURI(u: string): unknown };\nexport const a = Asset.fromURI("x");', 'src/x.ts', 'no-restricted-syntax'],
  ['file download API', "import { File } from 'expo-file-system';\nexport const d = File.downloadFileAsync;", 'src/x.ts', 'no-restricted-syntax'],
];

const PASSES = [
  ['console in the log wrapper', 'export function f() { console.log("x"); }', 'src/platform/log.ts'],
  ['Linking under app/parent', "import { Linking } from 'react-native';\nexport const x = Linking;", 'app/parent/privacy.tsx'],
  ['setInterval outside play code', 'export const t = setInterval(() => {}, 1000);', 'src/features/data/x.ts'],
  ['react-native in src/ui', "import { View } from 'react-native';\nexport const x = View;", 'src/ui/x.tsx'],
  ['a bundled asset', "export const s = require('../../assets/icon.png');", 'src/ui/x.ts'],
  ['a local file uri', 'export const s = { uri: "file:///data/x.json" };', 'src/x.ts'],
];

describe('ESLint project rules', () => {
  for (const [label, code, path, rule] of FAILS) {
    it(`fails: ${label}`, async () => {
      const ids = await ruleIds(code, path);
      assert.ok(ids.includes(rule), `${path}: expected ${rule}, got ${JSON.stringify(ids)}`);
    });
  }
  for (const [label, code, path] of PASSES) {
    it(`passes: ${label}`, async () => {
      const ids = (await ruleIds(code, path)).filter((id) =>
        ['no-console', 'no-restricted-imports', 'no-restricted-globals', 'no-restricted-syntax'].includes(id),
      );
      assert.deepEqual(ids, [], `${path}: ${JSON.stringify(ids)}`);
    });
  }
});
