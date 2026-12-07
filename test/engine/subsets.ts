// Engine test helper: all 15 non-empty operation subsets (S8, §14.2 Generator).
import { OPS_ORDER } from '@/engine/facts';
import type { Op } from '@/engine/game/types';

export const ALL_SUBSETS: readonly (readonly Op[])[] = Array.from({ length: 15 }, (_, i) =>
  OPS_ORDER.filter((_, b) => ((i + 1) >> b) & 1),
);
