// Paused overlay (PLAN §8.2): "Paused", the score, Resume, End game with a confirm step, and the
// pause-cap message when a long pause ended the game (§2.5).
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from '@/ui/primitives/Button';
import { Card } from '@/ui/primitives/Card';
import { Text } from '@/ui/primitives/Text';
import { formatScore } from './problemText';

export interface PauseOverlayProps {
  score: number;
  onResume: () => void;
  onEndGame: () => void;
  /** Set when the 10-minute pause cap ended the game. */
  capReached?: boolean;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    fill: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: t.layout.screenPaddingX, backgroundColor: t.colors.background },
    card: { width: '100%', maxWidth: 420, alignItems: 'center', gap: t.spacing.lg, padding: t.spacing.xl },
    actions: { width: '100%', gap: t.spacing.md },
  });

export function PauseOverlay({ score, onResume, onEndGame, capReached }: PauseOverlayProps) {
  const s = useThemedStyles(factory);
  const [confirming, setConfirming] = useState(false);

  return (
    <View style={s.fill} accessibilityViewIsModal testID="pause-overlay">
      <Card style={s.card}>
        {capReached ? (
          <>
            <Text variant="title" accessibilityRole="header">
              {en.play.paused}
            </Text>
            <Text style={{ textAlign: 'center' }}>{en.play.pauseCapMessage}</Text>
            <View style={s.actions}>
              <Button testID="pause-cap-ok" label={en.play.pauseCapOk} variant="primary" onPress={onEndGame} />
            </View>
          </>
        ) : confirming ? (
          <>
            <Text variant="title" accessibilityRole="header">
              {en.play.endConfirmTitle}
            </Text>
            <Text style={{ textAlign: 'center' }}>{en.play.endConfirmBody}</Text>
            <View style={s.actions}>
              <Button testID="pause-keep-playing" label={en.play.keepPlaying} variant="primary" onPress={() => setConfirming(false)} />
              <Button testID="pause-end-confirm" label={en.play.endConfirm} variant="quiet" onPress={onEndGame} />
            </View>
          </>
        ) : (
          <>
            <Text variant="title" accessibilityRole="header">
              {en.play.paused}
            </Text>
            <Text variant="numeral" size="scoreHud" accessibilityLabel={en.play.pausedScore(formatScore(score))}>
              {en.play.pausedScore(formatScore(score))}
            </Text>
            <View style={s.actions}>
              <Button testID="pause-resume" label={en.play.resume} variant="primary" onPress={onResume} />
              <Button testID="pause-end" label={en.play.endGame} variant="quiet" onPress={() => setConfirming(true)} />
            </View>
          </>
        )}
      </Card>
    </View>
  );
}
