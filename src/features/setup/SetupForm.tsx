// Game setup form (§8.2). Controls only; the screen supplies persistence and navigation.
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { GameConfig, Mode } from '@/engine/game/types';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { OP_SYMBOL } from '@/ui/game/problemText';
import { Button } from '@/ui/primitives/Button';
import { Chip } from '@/ui/primitives/Chip';
import { Segmented } from '@/ui/primitives/Segmented';
import { Stepper } from '@/ui/primitives/Stepper';
import { Text } from '@/ui/primitives/Text';
import { FocusControl } from './FocusControl';
import {
  COUNTDOWN_MAX,
  COUNTDOWN_MIN,
  CUSTOM_AVG_MAX,
  CUSTOM_AVG_MIN,
  CUSTOM_AVG_STEP,
  CUSTOM_PCT_MAX,
  CUSTOM_PCT_MIN,
  CUSTOM_PCT_STEP,
  DEFAULT_SETUP,
  NPC_CHOICES,
  type NpcChoice,
  describeCustomNpc,
  formatSec,
  slowestSec,
  OPS,
  SPRINT_MAX,
  SPRINT_MIN,
  setupConfigKey,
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
      <Text variant="title" accessibilityRole="header">
        {en.setup.title(nickname)}
      </Text>

      <View style={{ gap: t.spacing.sm }}>
        <Text>{en.setup.mode}</Text>
        <Segmented label={en.setup.mode} options={MODE_OPTIONS} value={s.mode} onChange={(mode) => setS({ ...s, mode })} />
        <Text tone="textMuted">{en.setup.modeLines[s.mode]}</Text>
      </View>

      {s.mode === 'sprint' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text>{en.setup.sprintLength}</Text>
          <Stepper
            label={en.setup.sprintLength}
            value={s.sprintMinutes}
            min={SPRINT_MIN}
            max={SPRINT_MAX}
            onChange={(sprintMinutes) => setS({ ...s, sprintMinutes })}
            valueLabel={en.setup.minutes(s.sprintMinutes)}
            decreaseLabel={en.setup.fewer('minutes')}
            increaseLabel={en.setup.more('minutes')}
          />
        </View>
      ) : null}

      {s.mode === 'countdown' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text>{en.setup.countdownSeconds}</Text>
          <Stepper
            label={en.setup.countdownSeconds}
            value={s.countdownSec}
            min={COUNTDOWN_MIN}
            max={COUNTDOWN_MAX}
            onChange={(countdownSec) => setS({ ...s, countdownSec })}
            valueLabel={en.setup.seconds(s.countdownSec)}
            decreaseLabel={en.setup.fewer('seconds')}
            increaseLabel={en.setup.more('seconds')}
          />
          <Text tone="textMuted">{en.setup.twentyProblems}</Text>
          {screenReaderOn ? <Text tone="textMuted">{en.setup.screenReaderHint}</Text> : null}
        </View>
      ) : null}

      {s.mode === 'versus' ? (
        <View style={{ gap: t.spacing.sm }}>
          <Text>{en.setup.opponent}</Text>
          <Segmented
            label={en.setup.opponent}
            options={NPC_CHOICES.map((p) => ({ value: p, label: en.setup.opponentNames[p] }))}
            value={s.npc}
            onChange={(npc: NpcChoice) => setS({ ...s, npc })}
          />
          {s.npc === 'custom' ? (
            <View style={{ gap: t.spacing.md }}>
              <View style={{ gap: t.spacing.sm }}>
                <Text>{en.customNpc.accuracy}</Text>
                <Stepper
                  label={en.customNpc.accuracy}
                  value={s.customNpc.accuracyPct}
                  min={CUSTOM_PCT_MIN}
                  max={CUSTOM_PCT_MAX}
                  step={CUSTOM_PCT_STEP}
                  onChange={(v) => setS({ ...s, customNpc: { ...s.customNpc, accuracyPct: v } })}
                  valueLabel={en.customNpc.percent(s.customNpc.accuracyPct)}
                  decreaseLabel={en.customNpc.lessOf(en.customNpc.accuracy.toLowerCase())}
                  increaseLabel={en.customNpc.moreOf(en.customNpc.accuracy.toLowerCase())}
                />
              </View>
              <View style={{ gap: t.spacing.sm }}>
                <Text>{en.customNpc.skip}</Text>
                <Stepper
                  label={en.customNpc.skip}
                  value={s.customNpc.skipPct}
                  min={CUSTOM_PCT_MIN}
                  max={CUSTOM_PCT_MAX}
                  step={CUSTOM_PCT_STEP}
                  onChange={(v) => setS({ ...s, customNpc: { ...s.customNpc, skipPct: v } })}
                  valueLabel={en.customNpc.percent(s.customNpc.skipPct)}
                  decreaseLabel={en.customNpc.fewerOf(en.customNpc.skip.toLowerCase())}
                  increaseLabel={en.customNpc.moreOf(en.customNpc.skip.toLowerCase())}
                />
              </View>
              <View style={{ gap: t.spacing.sm }}>
                <Text>{en.customNpc.average}</Text>
                <Stepper
                  label={en.customNpc.average}
                  value={s.customNpc.avgSec}
                  min={CUSTOM_AVG_MIN}
                  max={CUSTOM_AVG_MAX}
                  step={CUSTOM_AVG_STEP}
                  onChange={(v) => setS({ ...s, customNpc: { ...s.customNpc, avgSec: v } })}
                  valueLabel={formatSec(s.customNpc.avgSec)}
                  decreaseLabel={en.customNpc.lessOf('time')}
                  increaseLabel={en.customNpc.moreOf('time')}
                />
                <Text tone="textMuted">{en.customNpc.slowest(formatSec(slowestSec(s.customNpc.avgSec)))}</Text>
              </View>
              <Text tone="textMuted">{describeCustomNpc(s.customNpc)}</Text>
            </View>
          ) : (
            <Text tone="textMuted">{en.setup.opponentLines[s.npc]}</Text>
          )}
        </View>
      ) : null}

      <View style={{ gap: t.spacing.sm }}>
        <Text>{en.setup.operations}</Text>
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
            <Text tone="textMuted">{en.setup.pickAtLeastOne}</Text>
          </View>
        ) : null}
      </View>

      <FocusControl value={s.focus} onChange={(focus) => setS({ ...s, focus })} />

      <View style={{ gap: t.spacing.xs }}>
        <Text>{en.setup.summary}</Text>
        <Text tone="textMuted">{en.setup.bestForSetup(best)}</Text>
      </View>

      <Button testID="setup-start"
        label={en.setup.startNow} variant="primary" onPress={() => onStart(toConfig(s))} />
      <Button testID="setup-save"
        label={en.setup.saveForLater} onPress={() => onSave(toConfig(s))} />
    </View>
  );
}
