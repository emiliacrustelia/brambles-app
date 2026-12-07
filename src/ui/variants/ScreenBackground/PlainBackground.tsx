import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme/useTheme';
import type { ScreenBackgroundProps } from '../types';

/** Parent screens always use this (§9.4). */
export function PlainBackground({ children }: ScreenBackgroundProps) {
  const { colors } = useTheme();
  return <View style={[styles.fill, { backgroundColor: colors.background }]}>{children}</View>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
