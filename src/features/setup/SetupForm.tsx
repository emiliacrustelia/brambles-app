// Game setup form (§8.2). Controls only; the screen supplies persistence and navigation.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Chip, Heading, Segmented, Stepper } from '@/features/_placeholders/ui';
import type { GameConfig, Mode, NpcPreset } from '@/engine/game/types';
import { OP_SYMBOL } from '@/ui/game/problemText';
import { en } from '@/i18n/en';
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
  { value: 'sprint', label: en.modes.sprint },
  { value: 'countdown', label: en.modes.countdown },
  { value: 'versus', label: en.modes.versus },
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
      <Heading>{en.setup.title(nickname)}</Heading>

      <View style={{ gap: t.spacing.sm }}>
        <Body>{en.setup.mode}</Body>
        <Segmented options={MODE_OPTIONS} value={s.mode} onChange={(mode) => setS({ ...s, mode })} />
        <Body muted>{en.setup.modeLines[s.mode]}</Body>
      </View>

      {s.mode === 'sprint' ? (
        <Stepper
          label={en.setup.sprintLength}
          valueLabel={en.setup.minutes(s.sprintMinutes)}
          canDecrease={s.sprintMinutes > SPRINT_MIN}
          canIncrease={s.sprintMinutes < SPRINT_MAX}
          onDecrease={() => setS(stepSprint(s, -1))}
          onIncrease={() => setS(stepSprint(s, 1))}
          decreaseLabel={en.setup.fewer('minutes')}
          increaseLabel={en.setup.more('minutes')}
        />
      ) : null}

      {s.mode === 'countdown' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Body>{en.setup.countdownSeconds}</Body>
          <Stepper
            label={en.setup.countdownSeconds}
            valueLabel={en.setup.seconds(s.countdownSec)}
            canDecrease={s.countdownSec > COUNTDOWN_MIN}
            canIncrease={s.countdownSec < COUNTDOWN_MAX}
            onDecrease={() => setS(stepCountdown(s, -1))}
            onIncrease={() => setS(stepCountdown(s, 1))}
            decreaseLabel={en.setup.fewer('seconds')}
            increaseLabel={en.setup.more('seconds')}
          />
          <Body muted>{en.setup.twentyProblems}</Body>
          {screenReaderOn ? <Body muted>{en.setup.screenReaderHint}</Body> : null}
        </View>
      ) : null}

      {s.mode === 'versus' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Body>{en.setup.opponent}</Body>
          <Segmented
            options={NPC_PRESETS.map((p) => ({ value: p, label: en.setup.opponentNames[p] }))}
            value={s.npc}
            onChange={(npc: NpcPreset) => setS({ ...s, npc })}
          />
          <Body muted>{en.setup.opponentLines[s.npc]}</Body>
        </View>
      ) : null}

      <View style={{ gap: t.spacing.sm }}>
        <Body>{en.setup.operations}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {OPS.map((op) => (
            <Chip
              key={op}
              label={OP_SYMBOL[op]}
              accessibilityLabel={en.opNames[op]}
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
            <Body muted>{en.setup.pickAtLeastOne}</Body>
          </View>
        ) : null}
      </View>

      <View style={{ gap: t.spacing.xs }}>
        <Body>{en.setup.summary}</Body>
        <Body muted>{en.setup.bestForSetup(best)}</Body>
      </View>

      <Button label={en.setup.startNow} onPress={() => onStart(toConfig(s))} />
      <Button label={en.setup.saveForLater} secondary onPress={() => onSave(toConfig(s))} />
    </View>
  );
}
