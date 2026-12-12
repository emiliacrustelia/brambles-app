import { useTheme } from '@/theme/useTheme';
import type { TimerProps, TimerRegistry } from '../types';
import { BarTimer } from './BarTimer';
import { PebbleTimer } from './PebbleTimer';
import { RingTimer } from './RingTimer';

export const TIMERS: TimerRegistry = {
  bar: BarTimer,
  pebbles: PebbleTimer,
  ring: RingTimer,
};

export function Timer(props: TimerProps) {
  const Impl = TIMERS[useTheme().variants.timerStyle];
  return <Impl {...props} />;
}
