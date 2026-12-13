// Child home contents (§8.2): greeting, Play again, the card list with bests, Switch player,
// Grown-ups. Cards start without the gate (A2).
import { Pressable, View } from 'react-native';
import type { GameCard, Profile } from '@/db/types';
import type { Notice } from '@/state/types';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Text } from '@/ui/primitives/Text';
import { cardTitle } from './setupConfig';

export interface CardWithBest {
  readonly card: GameCard;
  readonly best: number | null;
}

export interface ChildHomeProps {
  profile: Profile;
  cards: readonly CardWithBest[];
  canSwitch: boolean;
  onPlay: (card: GameCard) => void;
  onSwitch: () => void;
  onGrownUps: () => void;
  onProgress?: () => void;
  onFactMaps?: () => void;
  onThemes?: () => void;
  /** One-time notices for this child (§8.2); `onCloseNotice` hides one. */
  notices?: readonly Notice[];
  onCloseNotice?: (id: number) => void;
}

export function ChildHome({ profile, cards, canSwitch, onPlay, onSwitch, onGrownUps, onProgress, onFactMaps, onThemes, notices = [], onCloseNotice }: ChildHomeProps) {
  const t = useTheme();
  // Cards arrive recent-first (CardsRepo.listForProfile): the first played one is "Play again".
  const last = cards.find((c) => c.card.lastPlayedAt !== null);

  return (
    <View style={{ gap: t.spacing.lg }}>
      <Text variant="title" accessibilityRole="header" testID="child-title">
        {en.childHome.hi(profile.nickname)}
      </Text>
      {notices.map((n) => (
        <View
          key={n.id}
          accessibilityRole="alert"
          style={{
            gap: t.spacing.sm,
            padding: t.spacing.md,
            borderRadius: t.radii.md,
            borderWidth: t.borderWidths.control,
            borderColor: t.colors.border,
            backgroundColor: t.colors.highlight,
          }}
        >
          <Text testID="notice">{en.notices.gameAbandoned}</Text>
          <Button label={en.notices.dismiss} variant="secondary" onPress={() => onCloseNotice?.(n.id)} />
        </View>
      ))}
      {cards.length === 0 ? (
        <Text>{en.childHome.empty}</Text>
      ) : (
        <>
          {last ? (
            <Pressable
              testID="child-play-again"
              accessibilityRole="button"
              accessibilityLabel={`${en.childHome.playAgain}: ${cardTitle(last.card.config)}`}
              onPress={() => onPlay(last.card)}
              style={{
                minHeight: t.layout.minTapTarget * 2,
                padding: t.spacing.lg,
                borderRadius: t.radii.card,
                borderWidth: t.borderWidths.outline,
                borderColor: t.colors.outline,
                backgroundColor: t.colors.accent,
                justifyContent: 'center',
              }}
            >
              <Text variant="title" tone="textOnAccent">
                {en.childHome.playAgain}
              </Text>
              <Text tone="textOnAccent">{cardTitle(last.card.config)}</Text>
            </Pressable>
          ) : null}
          <Text>{en.childHome.games}</Text>
          {cards.map(({ card, best }) => {
            const text = `${cardTitle(card.config)} · ${en.childHome.best(best)}`;
            return (
              <Pressable
                key={card.id}
                testID={`child-card-${card.id}`}
                accessibilityRole="button"
                accessibilityLabel={text}
                onPress={() => onPlay(card)}
                style={{
                  minHeight: t.layout.minTapTarget,
                  justifyContent: 'center',
                  padding: t.spacing.md,
                  borderRadius: t.radii.md,
                  borderWidth: t.borderWidths.control,
                  borderColor: t.colors.border,
                  backgroundColor: t.colors.surface,
                }}
              >
                <Text>{text}</Text>
              </Pressable>
            );
          })}
        </>
      )}
      {onProgress ? <Button testID="child-progress" label={en.childHome.progress} onPress={onProgress} /> : null}
      {onFactMaps ? <Button testID="child-fact-maps" label={en.factMap.open} onPress={onFactMaps} /> : null}
      {onThemes ? <Button testID="child-themes" label={en.themePicker.open} onPress={onThemes} /> : null}
      {canSwitch ? <Button testID="child-switch" label={en.childHome.switchPlayer} onPress={onSwitch} /> : null}
      <Button testID="child-grownups" label={en.childHome.grownUps} variant="quiet" onPress={onGrownUps} />
    </View>
  );
}
