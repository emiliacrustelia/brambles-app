// Game setup form (§8.2). Controls only; the screen supplies persistence and navigation.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Chip, Heading, Segmented, Stepper } from '@/features/_placeholders/ui';
import type { GameConfig, Mode, NpcPreset } from '@/engine/game/types';
import { modes, opNames, opSymbols, setup } from '@/i18n/en';
import {
  COUNTDOWN_MAX,
  COUNTDOWN_MIN,
  DEFAULT_SETUP,
  NPC_PRESETS,
  OPS,
  SPRINT_MAX,
  SPRINT_MIN,
  setupConfigKey,
  stepCountdown,
  stepSprint,
  toConfig,
  toggleOp,
  wouldRemoveLastOp,
  type SetupState,
} from './setupConfig';

export interface SetupFormProps {
  nickname: string;
  screenReaderOn: boolean;
  /** The child's best for this exact setup (null when never completed). */
  loadBest: (configKey: string) => Promise<number | null>;
  onStart: (config: GameConfig) => void;
  onSave: (config: GameConfig) => void;
}

const MODE_OPTIONS: readonly { value: Mode; label: string }[] = [
  { value: 'sprint', label: modes.sprint },
  { value: 'countdown', label: modes.countdown },
  { value: 'versus', label: modes.versus },
];

export function SetupForm({ nickname, screenReaderOn, loadBest, onStart, onSave }: SetupFormProps) {
  const t = useTheme();
  const [s, setS] = useState<SetupState>(DEFAULT_SETUP);
  const [best, setBest] = useState<number | null>(null);
  const [lastOpHint, setLastOpHint] = useState(false);
  const key = setupConfigKey(s);

  useEffect(() => {
    let live = true;
    void loadBest(key).then((b) => {
      if (live) setBest(b);
    });
    return () => {
      live = false;
    };
  }, [key, loadBest]);

  return (
    <View style={{ gap: t.spacing.lg }}>
      <Heading>{setup.title(nickname)}</Heading>

      <View style={{ gap: t.spacing.sm }}>
        <Body>{setup.mode}</Body>
        <Segmented options={MODE_OPTIONS} value={s.mode} onChange={(mode) => setS({ ...s, mode })} />
        <Body muted>{setup.modeLines[s.mode]}</Body>
      </View>

      {s.mode === 'sprint' ? (
        <Stepper
          label={setup.sprintLength}
          valueLabel={setup.minutes(s.sprintMinutes)}
          canDecrease={s.sprintMinutes > SPRINT_MIN}
          canIncrease={s.sprintMinutes < SPRINT_MAX}
          onDecrease={() => setS(stepSprint(s, -1))}
          onIncrease={() => setS(stepSprint(s, 1))}
          decreaseLabel={setup.fewer('minutes')}
          increaseLabel={setup.more('minutes')}
        />
      ) : null}

      {s.mode === 'countdown' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Body>{setup.countdownSeconds}</Body>
          <Stepper
            label={setup.countdownSeconds}
            valueLabel={setup.seconds(s.countdownSec)}
            canDecrease={s.countdownSec > COUNTDOWN_MIN}
            canIncrease={s.countdownSec < COUNTDOWN_MAX}
            onDecrease={() => setS(stepCountdown(s, -1))}
            onIncrease={() => setS(stepCountdown(s, 1))}
            decreaseLabel={setup.fewer('seconds')}
            increaseLabel={setup.more('seconds')}
          />
          <Body muted>{setup.twentyProblems}</Body>
          {screenReaderOn ? <Body muted>{setup.screenReaderHint}</Body> : null}
        </View>
      ) : null}

      {s.mode === 'versus' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Body>{setup.opponent}</Body>
          <Segmented
            options={NPC_PRESETS.map((p) => ({ value: p, label: setup.opponentNames[p] }))}
            value={s.npc}
            onChange={(npc: NpcPreset) => setS({ ...s, npc })}
          />
          <Body muted>{setup.opponentLines[s.npc]}</Body>
        </View>
      ) : null}

      <View style={{ gap: t.spacing.sm }}>
        <Body>{setup.operations}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {OPS.map((op) => (
            <Chip
              key={op}
              label={opSymbols[op]}
              accessibilityLabel={opNames[op]}
              selected={s.ops.includes(op)}
              onPress={() => {
                setLastOpHint(wouldRemoveLastOp(s, op));
                setS(toggleOp(s, op));
              }}
            />
          ))}
        </View>
        {lastOpHint ? (
          <View accessibilityLiveRegion="polite">
            <Body muted>{setup.pickAtLeastOne}</Body>
          </View>
        ) : null}
      </View>

      <View style={{ gap: t.spacing.xs }}>
        <Body>{setup.summary}</Body>
        <Body muted>{setup.bestForSetup(best)}</Body>
      </View>

      <Button label={setup.startNow} onPress={() => onStart(toConfig(s))} />
      <Button label={setup.saveForLater} secondary onPress={() => onSave(toConfig(s))} />
    </View>
  );
}
