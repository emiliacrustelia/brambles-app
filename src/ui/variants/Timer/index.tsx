import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { TimerProps, TimerRegistry } from '../types';
import { BarTimer } from './BarTimer';

// PebbleTimer (Cairn) and RingTimer (Squared Paper) arrive in Increment 3.
export const TIMERS: TimerRegistry = {
  bar: BarTimer,
  pebbles: BarTimer,
  ring: BarTimer,
};
export const TIMER_PLACEHOLDERS = placeholders('Timer', ['pebbles', 'ring']);

export function Timer(props: TimerProps) {
  const Impl = TIMERS[useTheme().variants.timerStyle];
  return <Impl {...props} />;
}
