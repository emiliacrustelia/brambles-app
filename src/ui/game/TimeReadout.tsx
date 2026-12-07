import { Text } from '@/ui/primitives/Text';
import { formatClock } from '@/engine/game/display';

/** m:ss from whole seconds (from `usePlayClock`); updates once a second. Hidden from screen
 * readers, which get the Timer's label instead (§10.1: the timer is not announced continuously). */
export function TimeReadout({ seconds }: { seconds: number }) {
  return (
    <Text
      variant="numeral"
      size="scoreHud"
      importantForAccessibility="no"
      accessibilityElementsHidden
      maxFontSizeMultiplier={1.3}
      testID="time-readout"
    >
      {formatClock(seconds * 1000)}
    </Text>
  );
}
