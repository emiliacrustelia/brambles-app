// Running score (A3). Versus: "You 24 · Computer 21" with an "ahead" chevron beside the leader,
// so the leader is never shown by colour alone (PLAN §2.4, §10.1).
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Leader } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Text } from '@/ui/primitives/Text';
import { formatScore } from './problemText';

export interface ScoreboardProps {
  score: number;
  /** Versus only. */
  npc?: { score: number; leader: Leader } | null;
  opponentName?: string;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    row: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs },
    side: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs },
  });

function Chevron({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" importantForAccessibility="no" testID="leader-chevron">
      <Path d="M2 8l4-4 4 4" stroke={colors.outline} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Scoreboard({ score, npc, opponentName }: ScoreboardProps) {
  const theme = useTheme();
  const s = useThemedStyles(factory);
  const hud = theme.typography.sizes.scoreHud;
  if (!npc) {
    return (
      <View accessible accessibilityLabel={en.play.scoreLabel(formatScore(score))} style={s.row} testID="scoreboard">
        <Text variant="numeral" size="scoreHud" maxFontSizeMultiplier={1.3}>
          {formatScore(score)}
        </Text>
      </View>
    );
  }
  const name = opponentName ?? theme.variants.opponent.name;
  return (
    <View
      accessible
      accessibilityLabel={en.play.versusLabel(formatScore(score), formatScore(npc.score), name, npc.leader)}
      style={s.row}
      testID="scoreboard"
    >
      <View style={s.side}>
        {npc.leader === 'you' ? <Chevron size={hud * 0.7} /> : null}
        <Text variant="numeral" size="scoreHud" maxFontSizeMultiplier={1.3}>
          {`${en.play.you} ${formatScore(score)}`}
        </Text>
      </View>
      <Text variant="numeral" size="scoreHud" tone="textMuted" maxFontSizeMultiplier={1.3}>
        {'·'}
      </Text>
      <View style={s.side}>
        {npc.leader === 'npc' ? <Chevron size={hud * 0.7} /> : null}
        <Text variant="numeral" size="scoreHud" maxFontSizeMultiplier={1.3}>
          {`${name} ${formatScore(npc.score)}`}
        </Text>
      </View>
    </View>
  );
}
