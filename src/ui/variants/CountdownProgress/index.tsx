import { useTheme } from '@/theme/useTheme';
import type { CountdownProgressProps, CountdownProgressRegistry } from '../types';
import { Counter } from './Counter';
import { PebblePath } from './PebblePath';
import { StarPath } from './StarPath';

export const COUNTDOWN_PROGRESS: CountdownProgressRegistry = {
  starPath: StarPath,
  counter: Counter,
  pebblePath: PebblePath,
};

export function CountdownProgress(props: CountdownProgressProps) {
  const Impl = COUNTDOWN_PROGRESS[useTheme().variants.progressStyle];
  return <Impl {...props} />;
}
