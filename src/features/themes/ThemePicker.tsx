// Theme picker (PLAN §8.2, §9.4): four preview tiles drawn with each theme's own tokens, an
// Automatic tile that shows which theme is active now, and (while Automatic is selected) a
// "Light look" row. Choosing applies at once; scores are not touched. The tiles are previews
// only: the real Key and Timer render inside a nested theme context and are hidden from screen
// readers, so each tile reads as one labelled radio button.
import { useMemo } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { en } from "@/i18n/en";
import { BUILT_THEMES, resolveTheme } from "@/theme/resolveTheme";
import { ThemeContext, type ThemeContextValue } from "@/theme/ThemeProvider";
import { themeOrder, themes, type Theme, type ThemeId } from "@/theme/themes";
import type { ColorSchemeName, LightThemeId, ThemePref } from "@/theme/types";
import { useTheme } from "@/theme/useTheme";
import { useThemedStyles } from "@/theme/useThemedStyles";
import { Button } from "@/ui/primitives/Button";
import { Segmented } from "@/ui/primitives/Segmented";
import { Text } from "@/ui/primitives/Text";
import { Key, Timer } from "@/ui/variants";

export interface ThemePickerProps {
  pref: ThemePref;
  lightTheme: LightThemeId;
  /** Device appearance, to show which theme Automatic uses right now. */
  colorScheme: ColorSchemeName;
  onPick: (pref: ThemePref) => void;
  onPickLight: (light: LightThemeId) => void;
  /** True while a choice is being saved: the tiles are disabled so saves never overlap. */
  busy?: boolean;
  onBack: () => void;
}

/** Daytime looks, in the order the row shows them. */
export const LIGHT_LOOKS: readonly LightThemeId[] = [
  "sunnySquares",
  "squaredPaper",
  "cairn",
];

const factory = (t: Theme) =>
  StyleSheet.create({
    stack: { gap: t.spacing.md },
    tile: {
      borderRadius: t.radii.card,
      borderWidth: t.borderWidths.control || t.borderWidths.hairline,
      borderColor: t.colors.border,
      backgroundColor: t.colors.surface,
      overflow: "hidden",
    },
    tileSelected: {
      borderWidth: t.borderWidths.outline + 2,
      borderColor: t.colors.outline,
    },
    auto: {
      padding: t.spacing.lg,
      gap: t.spacing.xs,
      minHeight: t.layout.minTapTarget,
    },
    head: { flexDirection: "row", alignItems: "center", gap: t.spacing.sm },
  });

const previewFactory = (t: Theme) =>
  StyleSheet.create({
    body: {
      padding: t.spacing.lg,
      gap: t.spacing.sm,
      backgroundColor: t.colors.background,
    },
    row: { flexDirection: "row", alignItems: "center", gap: t.spacing.md },
    key: {
      width: Math.max(t.layout.keyHeight, t.layout.minTapTarget) + t.spacing.md,
    },
    timer: { flex: 1 },
  });

function PreviewBody({ theme }: { theme: Theme }) {
  const s = useThemedStyles(previewFactory);
  const progress = useSharedValue(0.6);
  return (
    <View style={s.body}>
      <Text variant="title">{theme.name}</Text>
      <Text tone="textMuted">{theme.description}</Text>
      <View style={s.row}>
        <View style={s.key}>
          <Key
            kind="digit"
            digit={7}
            index={6}
            onPress={() => undefined}
            accessibilityLabel="7"
          />
        </View>
        <View style={s.timer}>
          <Timer
            totalMs={5000}
            remainingMs={3000}
            running={false}
            progress={progress}
            accessibilityLabel=""
          />
        </View>
      </View>
    </View>
  );
}

/** Draws `theme`'s tokens by nesting its context; nothing in it reacts to touch. */
export function ThemePreview({ theme }: { theme: Theme }) {
  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      parentChrome: true,
      locked: true,
      lockTheme: () => undefined,
      unlockTheme: () => undefined,
    }),
    [theme],
  );
  return (
    <ThemeContext.Provider value={value}>
      <View
        pointerEvents="none"
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        testID={`preview-${theme.id}`}
      >
        <PreviewBody theme={theme} />
      </View>
    </ThemeContext.Provider>
  );
}

export function ThemePicker({
  pref,
  lightTheme,
  colorScheme,
  onPick,
  onPickLight,
  busy = false,
  onBack,
}: ThemePickerProps) {
  const t = useTheme();
  const s = useThemedStyles(factory);
  const activeNow =
    themes[resolveTheme(pref, lightTheme, colorScheme, BUILT_THEMES)];

  return (
    <View style={s.stack}>
      <Text variant="title" accessibilityRole="header">
        {en.themePicker.title}
      </Text>

      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={en.themePicker.title}
        style={s.stack}
        testID="theme-group"
      >
        <Pressable
          accessibilityRole="radio"
          disabled={busy}
          accessibilityLabel={en.themePicker.automaticLabel(activeNow.name)}
          accessibilityHint={en.themePicker.automaticLine}
          accessibilityState={{
            checked: pref === "auto",
            selected: pref === "auto",
            disabled: busy,
          }}
          onPress={() => onPick("auto")}
          style={[s.tile, pref === "auto" && s.tileSelected]}
          testID="theme-auto"
        >
          <View style={s.auto}>
            <View style={s.head}>
              {pref === "auto" ? <Text variant="strong">✓</Text> : null}
              <Text variant="title">{en.themePicker.automatic}</Text>
            </View>
            <Text tone="textMuted">{en.themePicker.automaticLine}</Text>
            <Text variant="strong" testID="theme-active-now">
              {en.themePicker.activeNow(activeNow.name)}
            </Text>
          </View>
        </Pressable>

        {pref === "auto" ? (
          <Segmented
            label={en.themePicker.lightLook}
            options={LIGHT_LOOKS.map((id) => ({
              value: id,
              label: themes[id].name,
            }))}
            value={lightTheme}
            onChange={onPickLight}
          />
        ) : null}

        {themeOrder.map((id: ThemeId) => {
          const theme = themes[id];
          const selected = pref === id;
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              disabled={busy}
              accessibilityLabel={en.themePicker.tileLabel(
                theme.name,
                theme.description,
              )}
              accessibilityState={{
                checked: selected,
                selected,
                disabled: busy,
              }}
              onPress={() => onPick(id)}
              style={[s.tile, selected && s.tileSelected]}
              testID={`theme-${id}`}
            >
              {selected ? (
                <Text variant="strong" style={{ padding: t.spacing.sm }}>
                  {`✓ ${en.themePicker.selected}`}
                </Text>
              ) : null}
              <ThemePreview theme={theme} />
            </Pressable>
          );
        })}
      </View>

      <Text tone="textMuted" testID="theme-note">
        {en.themePicker.note}
      </Text>
      <Button label={en.themePicker.back} variant="quiet" onPress={onBack} />
    </View>
  );
}
