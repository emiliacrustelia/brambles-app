// Child home contents (§8.2): greeting, Play again, the card list with bests, Switch player,
// Grown-ups. Cards start without the gate (A2).
import { Pressable, Text, View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Heading } from '@/features/_placeholders/ui';
import type { GameCard, Profile } from '@/db/types';
import { childHome } from '@/i18n/en';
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
}

export function ChildHome({ profile, cards, canSwitch, onPlay, onSwitch, onGrownUps }: ChildHomeProps) {
  const t = useTheme();
  // Cards arrive recent-first (CardsRepo.listForProfile): the first played one is "Play again".
  const last = cards.find((c) => c.card.lastPlayedAt !== null);

  return (
    <View style={{ gap: t.spacing.lg }}>
      <Heading>{childHome.hi(profile.nickname)}</Heading>
      {cards.length === 0 ? (
        <Body>{childHome.empty}</Body>
      ) : (
        <>
          {last ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${childHome.playAgain}: ${cardTitle(last.card.config)}`}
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
              <Text style={{ fontSize: t.typography.sizes.title, color: t.colors.textOnAccent }}>
                {childHome.playAgain}
              </Text>
              <Text style={{ fontSize: t.typography.sizes.body, color: t.colors.textOnAccent }}>
                {cardTitle(last.card.config)}
              </Text>
            </Pressable>
          ) : null}
          <Body>{childHome.games}</Body>
          {cards.map(({ card, best }) => {
            const text = `${cardTitle(card.config)} · ${childHome.best(best)}`;
            return (
              <Pressable
                key={card.id}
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
                <Text style={{ fontSize: t.typography.sizes.body, color: t.colors.text }}>{text}</Text>
              </Pressable>
            );
          })}
        </>
      )}
      {canSwitch ? <Button label={childHome.switchPlayer} secondary onPress={onSwitch} /> : null}
      <Button label={childHome.grownUps} secondary onPress={onGrownUps} />
    </View>
  );
}
