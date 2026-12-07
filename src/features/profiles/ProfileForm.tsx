// Add / edit a child (§8.2): nickname, 8 colours, 8 shapes, haptics. Validation errors come from
// the repository result (empty, too long, unusable characters, duplicate, limit), after the shared
// nickname validator has run here too so the message shows before saving.
import { useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { useTheme } from '@/features/_placeholders/theme';
import { Body, Button, Chip, Heading } from '@/features/_placeholders/ui';
import type { Profile, ProfileWriteError, ProfileWriteResult } from '@/db/types';
import { en } from '@/i18n/en';
import { validateNickname } from './nickname';
import {
  COLOUR_KEYS,
  GLYPH_KEYS,
  colourHex,
  colourName,
  glyphChar,
  glyphName,
} from './palette';

export interface ProfileFormValues {
  nickname: string;
  colour: string;
  glyph: string;
  hapticsOn: boolean;
}

export interface ProfileFormProps {
  /** The profile being edited; omit for a new child. */
  initial?: Profile;
  onSubmit: (values: ProfileFormValues) => Promise<ProfileWriteResult>;
  onDone: (profile: Profile) => void;
  onCancel: () => void;
}

export function ProfileForm({ initial, onSubmit, onDone, onCancel }: ProfileFormProps) {
  const t = useTheme();
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [colour, setColour] = useState(initial?.colour ?? COLOUR_KEYS[0]);
  const [glyph, setGlyph] = useState(initial?.glyph ?? GLYPH_KEYS[0]);
  const [hapticsOn, setHapticsOn] = useState(initial?.hapticsOn ?? true);
  const [error, setError] = useState<ProfileWriteError | null>(null);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving) return;
    const check = validateNickname(nickname);
    if (!check.ok) {
      setError(check.reason);
      return;
    }
    setSaving(true);
    try {
      const result = await onSubmit({ nickname: check.value, colour, glyph, hapticsOn });
      if (result.ok) onDone(result.profile);
      else setError(result.reason);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: t.spacing.lg }}>
      <Heading>{initial ? en.profileForm.titleEdit : en.profileForm.titleNew}</Heading>

      <View style={{ gap: t.spacing.xs }}>
        <Body>{en.profileForm.nickname}</Body>
        <TextInput
          testID="nickname-input"
          accessibilityLabel={en.profileForm.nickname}
          accessibilityHint={en.profileForm.nicknameHint}
          value={nickname}
          onChangeText={(v) => {
            setNickname(v);
            setError(null);
          }}
          autoCorrect={false}
          style={{
            minHeight: t.layout.minTapTarget,
            borderWidth: t.borderWidths.outline,
            borderColor: t.colors.outline,
            borderRadius: t.radii.md,
            paddingHorizontal: t.spacing.md,
            color: t.colors.text,
            backgroundColor: t.colors.surface,
            fontSize: t.typography.sizes.body,
          }}
        />
        <Body muted>{en.profileForm.nicknameHint}</Body>
        {error ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text testID="nickname-error" style={{ color: t.colors.text, fontSize: t.typography.sizes.body }}>
              {`⚠ ${en.profileForm.errors[error]}`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: t.spacing.xs }}>
        <Body>{en.profileForm.colour}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {COLOUR_KEYS.map((key) => (
            <Swatch
              key={key}
              selected={colour === key}
              label={colourName(key)}
              fill={colourHex(key)}
              onPress={() => setColour(key)}
            />
          ))}
        </View>
      </View>

      <View style={{ gap: t.spacing.xs }}>
        <Body>{en.profileForm.shape}</Body>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing.sm }}>
          {GLYPH_KEYS.map((key) => (
            <Chip
              key={key}
              label={glyphChar(key)}
              accessibilityLabel={glyphName(key)}
              selected={glyph === key}
              onPress={() => setGlyph(key)}
            />
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Body>{en.profileForm.haptics}</Body>
        <Switch
          accessibilityLabel={en.profileForm.haptics}
          value={hapticsOn}
          onValueChange={setHapticsOn}
        />
      </View>

      <Button label={en.profileForm.save} onPress={() => void save()} disabled={saving} />
      <Button label={en.profileForm.cancel} secondary onPress={onCancel} />
    </View>
  );
}

function Swatch({
  selected,
  label,
  fill,
  onPress,
}: {
  selected: boolean;
  label: string;
  fill: string;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Button
      label={selected ? '✓' : ''}
      accessibilityLabel={selected ? `${label}, selected` : label}
      onPress={onPress}
      secondary
      style={{
        backgroundColor: fill,
        width: t.layout.minTapTarget,
        paddingHorizontal: 0,
        borderWidth: selected ? t.borderWidths.focus : t.borderWidths.hairline,
        borderColor: t.colors.outline,
      }}
    />
  );
}
