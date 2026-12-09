// Running score (A3). Versus: "You 24 · Computer 21": the leader carries the theme accent and an
// "ahead" chevron, so the lead is never shown by colour alone, and each score cross-fades when it
// changes (PLAN §2.4, §10.1). With reduce motion set to 'none' the change is instant.
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import type { Leader } from '@/engine/game/types';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useTheme } from '@/theme/useTheme';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { useReduceMotion } from '@/ui/motion/useReduceMotion';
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
    side: { flexDirection: 'row', alignItems: 'center', gap: t.spacing.xxs, paddingHorizontal: t.spacing.xs, borderRadius: t.radii.md },
    // The leader's side: accent fill with the theme's on-accent text (a designed contrast pair).
    // Both sides are rendered with collapsable={false}: a side without fill is layout-only, and
    // Android's view flattening could rebuild it without its unchanged borderRadius once it led
    // (square leader pill on the Pixel, step 07).
    leading: { backgroundColor: t.colors.accent },
  });

function Chevron({ size }: { size: number }) {
  const { colors } = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 12 12" importantForAccessibility="no" testID="leader-chevron">
      <Path d="M2 8l4-4 4 4" stroke={colors.textOnAccent} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** One score that fades in whenever its value changes (keyed by the parent on the value). */
function FadingScore({ text, leading, testID }: { text: string; leading: boolean; testID: string }) {
  const theme = useTheme();
  const reduce = useReduceMotion();
  const instant = reduce && theme.motion.reducedMotion === 'none';
  const opacity = useSharedValue(instant ? 1 : 0);
  useEffect(() => {
    if (instant) return;
    opacity.set(withTiming(1, { duration: theme.motion.durations.transition, easing: Easing.bezier(...theme.motion.easing.standard) }));
    // Runs once per value: the parent keys this component by the score.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return (
    <Animated.View style={style} testID={testID}>
      <Text variant="numeral" size="scoreHud" maxFontSizeMultiplier={1.3} tone={leading ? 'textOnAccent' : 'text'}>
        {text}
      </Text>
    </Animated.View>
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
      <View collapsable={false} style={[s.side, npc.leader === 'you' && s.leading]} testID={npc.leader === 'you' ? 'leader-you' : 'side-you'}>
        {npc.leader === 'you' ? <Chevron size={hud * 0.7} /> : null}
        <FadingScore key={`you-${score}`} text={`${en.play.you} ${formatScore(score)}`} leading={npc.leader === 'you'} testID="score-you" />
      </View>
      <Text variant="numeral" size="scoreHud" tone="textMuted" maxFontSizeMultiplier={1.3}>
        {'·'}
      </Text>
      <View collapsable={false} style={[s.side, npc.leader === 'npc' && s.leading]} testID={npc.leader === 'npc' ? 'leader-npc' : 'side-npc'}>
        {npc.leader === 'npc' ? <Chevron size={hud * 0.7} /> : null}
        <FadingScore key={`npc-${npc.score}`} text={`${name} ${formatScore(npc.score)}`} leading={npc.leader === 'npc'} testID="score-npc" />
      </View>
    </View>
  );
}
