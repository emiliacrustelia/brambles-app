#!/usr/bin/env node
// EAS Build hook (`eas-build-post-install`, PLAN §6.13 build provenance; client approval
// 2026-12-12). eas.json `env` values are literal, so the git SHA and EAS build ID cannot be passed
// there. This writes them from EAS Build's built-in variables into `.env.local` on the build
// worker, where Expo CLI inlines EXPO_PUBLIC_* values into the bundle. The same variables feed the
// withMathFactsNative config plugin, so the startup self-check can compare JS and native values.
// Outside EAS Build (no EAS_BUILD) it does nothing. Never writes secrets; values are validated.
// Open item: confirm on the first EAS build that the bundle sees them.
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SHA = /^[0-9a-f]{7,40}$/;
const BUILD_ID = /^[0-9A-Za-z-]{1,64}$/;

/** The lines to append, or [] outside EAS Build. */
export function markerLines(env) {
  if (env.EAS_BUILD !== 'true') return [];
  const lines = [];
  const sha = (env.EAS_BUILD_GIT_COMMIT_HASH ?? '').trim();
  const id = (env.EAS_BUILD_ID ?? '').trim();
  if (SHA.test(sha)) lines.push(`EXPO_PUBLIC_GIT_SHA=${sha}`);
  if (BUILD_ID.test(id)) lines.push(`EXPO_PUBLIC_EAS_BUILD_ID=${id}`);
  return lines;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const lines = markerLines(process.env);
  if (lines.length > 0) appendFileSync(resolve('.env.local'), `${lines.join('\n')}\n`);
  process.stdout.write(`build markers: ${lines.length === 0 ? 'none (not an EAS build)' : lines.map((l) => l.split('=')[0]).join(', ')}\n`);
}
