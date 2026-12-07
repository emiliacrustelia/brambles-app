import { useTheme } from '@/theme/useTheme';
import { placeholders } from '../placeholders';
import type { CountdownProgressProps, CountdownProgressRegistry } from '../types';
import { StarPath } from './StarPath';

// Counter (Lantern Hour) and PebblePath (Cairn) arrive in Increment 3.
export const COUNTDOWN_PROGRESS: CountdownProgressRegistry = {
  starPath: StarPath,
  counter: StarPath,
  pebblePath: StarPath,
};
export const COUNTDOWN_PROGRESS_PLACEHOLDERS = placeholders('CountdownProgress', ['counter', 'pebblePath']);

export function CountdownProgress(props: CountdownProgressProps) {
  const Impl = COUNTDOWN_PROGRESS[useTheme().variants.progressStyle];
  return <Impl {...props} />;
}
