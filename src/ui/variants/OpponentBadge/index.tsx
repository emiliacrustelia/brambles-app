import { useTheme } from '@/theme/useTheme';
import type { OpponentBadgeProps, OpponentIconRegistry } from '../types';
import { OwlBadge } from './OwlBadge';
import { RobotBadge } from './RobotBadge';

export const OPPONENT_ICONS: OpponentIconRegistry = { robot: RobotBadge, owl: OwlBadge };

export function OpponentBadge(props: OpponentBadgeProps) {
  const Impl = OPPONENT_ICONS[useTheme().variants.opponent.icon];
  return <Impl {...props} />;
}
