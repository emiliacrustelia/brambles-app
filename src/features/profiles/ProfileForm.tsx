// Add / edit a child (§8.2): nickname, 8 colours, 8 shapes, haptics, sound (off by default, S20). Validation errors come from
// the repository result (empty, too long, unusable characters, duplicate, limit), after the shared
// nickname validator has run here too so the message shows before saving.
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import type { Profile, ProfileWriteError, ProfileWriteResult } from '@/db/types';
import { en } from '@/i18n/en';
import { useTheme } from '@/theme/useTheme';
import { Button } from '@/ui/primitives/Button';
import { Chip } from '@/ui/primitives/Chip';
import { Text } from '@/ui/primitives/Text';
import { Toggle } from '@/ui/primitives/Toggle';
import { themes } from '@/theme/themes';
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
  soundOn: boolean;
}

export interface ProfileFormProps {
  /** The profile being edited; omit for a new child. */
  initial?: Profile;
  onSubmit: (values: ProfileFormValues) => Promise<ProfileWriteResult>;
  onDone: (profile: Profile) => void;
  onCancel: () => void;
  /** Edit only: opens the theme picker for this child (§8.2). */
  onChangeTheme?: () => void;
}

export function ProfileForm({ initial, onSubmit, onDone, onCancel, onChangeTheme }: ProfileFormProps) {
  const t = useTheme();
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [colour, setColour] = useState(initial?.colour ?? COLOUR_KEYS[0]);
  const [glyph, setGlyph] = useState(initial?.glyph ?? GLYPH_KEYS[0]);
  const [hapticsOn, setHapticsOn] = useState(initial?.hapticsOn ?? true);
  const [soundOn, setSoundOn] = useState(initial?.soundOn ?? false);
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
      const result = await onSubmit({ nickname: check.value, colour, glyph, hapticsOn, soundOn });
      if (result.ok) onDone(result.profile);
      else setError(result.reason);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ gap: t.spacing.lg }}>
      <Text variant="title" accessibilityRole="header">
        {initial ? en.profileForm.titleEdit : en.profileForm.titleNew}
      </Text>

      <View style={{ gap: t.spacing.xs }}>
        <Text>{en.profileForm.nickname}</Text>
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
            fontFamily: t.typography.fonts.body,
            fontSize: t.typography.sizes.body,
          }}
        />
        <Text tone="textMuted">{en.profileForm.nicknameHint}</Text>
        {error ? (
          <View accessibilityRole="alert" accessibilityLiveRegion="polite">
            <Text testID="nickname-error">
              {`⚠ ${en.profileForm.errors[error]}`}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={{ gap: t.spacing.xs }}>
        <Text>{en.profileForm.colour}</Text>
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
        <Text>{en.profileForm.shape}</Text>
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

      {initial && onChangeTheme ? (
        <View style={{ gap: t.spacing.xs }} testID="theme-row">
          <Text>{en.themePicker.profileRowValue(themeLabel(initial))}</Text>
          <Button label={en.themePicker.change} onPress={onChangeTheme} />
        </View>
      ) : null}

      <Toggle label={en.profileForm.haptics} value={hapticsOn} onValueChange={setHapticsOn} />
      <Toggle label={en.profileForm.sound} value={soundOn} onValueChange={setSoundOn} />

      <Button testID="profile-save"
        label={en.profileForm.save} variant="primary" onPress={() => void save()} disabled={saving} />
      <Button label={en.profileForm.cancel} variant="quiet" onPress={onCancel} />
    </View>
  );
}

/** "Automatic" or the fixed theme's name. */
function themeLabel(profile: Profile): string {
  return profile.themePref === 'auto' ? en.themePicker.automatic : themes[profile.themePref].name;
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
