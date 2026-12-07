// The challenge panel shared by the gate (4 digits) and the step-up (6 digits): number in words,
// digit entry on the app keypad, fresh challenge after a wrong entry, persisted cooldown (A39).
import { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { useStore } from 'zustand';
import { Body, Button, Heading, NumberPad } from '@/features/_placeholders/ui';
import { useTheme } from '@/features/_placeholders/theme';
import { en } from '@/i18n/en';
import type { AppStoreApi } from '@/state/appStore';
import { freshChallenge, isCorrect, type Challenge, type ChallengeKind } from './challenge';

export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export interface GateChallengeProps {
  kind: ChallengeKind;
  store: AppStoreApi;
  /** Called after a correct entry (the store has already been updated by the caller's choice). */
  onSuccess: () => void | Promise<void>;
  onCancel: () => void;
  random?: () => number;
}

export function GateChallenge({ kind, store, onSuccess, onCancel, random }: GateChallengeProps) {
  const t = useTheme();
  const cooldown = useStore(store, (s) => s.cooldown);
  const [challenge, setChallenge] = useState<Challenge>(() => freshChallenge(kind, null, random));
  const [entry, setEntry] = useState('');
  const [wrong, setWrong] = useState(false);
  const [tick, setTick] = useState(0);
  // Wall-clock read at render; `cooldown` and `tick` re-render this when it changes.
  const remaining = cooldown.lockedUntil === null ? 0 : store.getState().cooldownRemainingMs();
  const busy = useRef(false);

  // Read the persisted cooldown on mount (survives a restart).
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let live = true;
    void store
      .getState()
      .loadCooldown()
      .then(() => {
        if (live) setLoaded(true);
      });
    return () => {
      live = false;
    };
  }, [store]);

  // Visible countdown: one timeout per second, never an interval.
  useEffect(() => {
    if (remaining <= 0) return;
    const id = setTimeout(() => setTick((n) => n + 1), Math.min(1000, remaining));
    return () => clearTimeout(id);
  }, [remaining, tick]);

  const locked = remaining > 0;
  const keypadOff = locked || !loaded;
  const maxLen = String(challenge.value).length;

  const submit = useCallback(async () => {
    if (busy.current || keypadOff || entry.length === 0) return;
    busy.current = true;
    try {
      if (isCorrect(challenge, entry)) {
        await onSuccess();
      } else {
        await store.getState().recordGateFailure();
        setEntry('');
        setWrong(true);
        setChallenge((prev) => freshChallenge(kind, prev, random));
      }
    } finally {
      busy.current = false;
    }
  }, [challenge, entry, kind, keypadOff, onSuccess, random, store]);

  const time = formatCountdown(remaining);
  return (
    <View style={{ gap: t.spacing.lg }}>
      <Heading>{kind === 'gate' ? en.gate.prompt : en.gate.stepUpPrompt}</Heading>
      <Text
        testID="challenge-words"
        accessibilityLabel={challenge.words}
        style={{ color: t.colors.text, fontSize: t.typography.sizes.title }}
      >
        {challenge.words}
      </Text>
      <View
        accessible
        accessibilityLabel={en.gate.entryLabel}
        accessibilityValue={{ text: entry === '' ? en.gate.entryEmpty : entry }}
        style={{
          minHeight: t.layout.minTapTarget,
          borderWidth: t.borderWidths.outline,
          borderColor: t.colors.outline,
          borderRadius: t.radii.md,
          backgroundColor: t.colors.sunken,
          justifyContent: 'center',
          paddingHorizontal: t.spacing.md,
        }}
      >
        <Text testID="gate-entry" style={{ color: t.colors.text, fontSize: t.typography.sizes.key }}>
          {entry}
        </Text>
      </View>
      {locked ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Body testID="gate-cooldown">{en.gate.cooldown(time)}</Body>
        </View>
      ) : !loaded ? (
        <View accessibilityLiveRegion="polite">
          <Body muted testID="gate-loading">
            {en.gate.loading}
          </Body>
        </View>
      ) : wrong ? (
        <View accessibilityLiveRegion="polite">
          <Body muted>{en.gate.wrong}</Body>
        </View>
      ) : null}
      <NumberPad
        disabled={keypadOff}
        canSubmit={entry.length > 0}
        onDigit={(d) => {
          setWrong(false);
          setEntry((e) => (e.length < maxLen ? e + d : e));
        }}
        onDelete={() => setEntry((e) => e.slice(0, -1))}
        onSubmit={() => void submit()}
      />
      <Button label={en.gate.cancel} secondary onPress={onCancel} />
    </View>
  );
}
