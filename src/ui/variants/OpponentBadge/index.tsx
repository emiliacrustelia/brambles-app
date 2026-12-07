import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { OpponentBadgeProps, OpponentIconRegistry } from '../types';
import { RobotBadge } from './RobotBadge';

// The owl (Cairn's and Lantern Hour's opponent) arrives in Increment 3.
export const OPPONENT_ICONS: OpponentIconRegistry = { robot: RobotBadge, owl: RobotBadge };
export const OPPONENT_BADGE_PLACEHOLDERS = placeholders('OpponentBadge', ['owl']);

export function OpponentBadge(props: OpponentBadgeProps) {
  const Impl = OPPONENT_ICONS[useTheme().variants.opponent.icon];
  return <Impl {...props} />;
}
