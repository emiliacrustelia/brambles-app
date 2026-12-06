#!/usr/bin/env node
// PreToolUse hook (Edit|Write) used by the engine-dev, persistence-dev and ui-dev subagents.
// Blocks edits to contract files (docs/CONTRACTS.md) and to the designer's themes.ts.
// Exit 2 = block; the message on stderr goes back to the agent so it can file a change request.
import { readFileSync } from 'node:fs';

const PROTECTED = [
  '/src/engine/game/types.ts',
  '/src/engine/selector.ts',
  '/src/engine/ports.ts',
  '/src/db/migrations/',
  '/src/db/schema.ts',
  '/src/db/types.ts',
  '/src/state/types.ts',
  '/src/ui/variants/types.ts',
  '/src/theme/types.ts',
  '/src/theme/themes.ts',
  '/src/platform/types.ts',
  '/src/errors/codes.ts',
  '/src/features/profiles/nickname.ts',
  '/docs/ROUTES.md',
  '/docs/CONTRACTS.md',
];

let input = {};
try {
  input = JSON.parse(readFileSync(0, 'utf8') || '{}');
} catch {
  process.exit(0); // never break the session because of a parse problem
}

const raw = input?.tool_input?.file_path ?? input?.tool_input?.notebook_path ?? '';
const file = String(raw).replace(/\\/g, '/');
if (!file) process.exit(0);

const hit = PROTECTED.find((p) => (p.endsWith('/') ? file.includes(p) : file.endsWith(p)));
if (hit) {
  process.stderr.write(
    `Blocked: ${hit} is a contract (or the designer's themes.ts). Only the integration-owner agent may change it.\n` +
      'Stop and report a contract change request: the contract, the change, why, and which streams it affects.\n',
  );
  process.exit(2);
}
process.exit(0);
