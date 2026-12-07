import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { ScreenBackground } from '@/ui/variants';

export interface ScreenProps {
  children: ReactNode;
  /** Parent and picker screens: plain background (§9.4). */
  plain?: boolean;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    safe: { flex: 1 },
    body: { flex: 1, paddingHorizontal: t.layout.screenPaddingX, paddingVertical: t.spacing.md },
  });

export function Screen({ children, plain }: ScreenProps) {
  const s = useThemedStyles(factory);
  return (
    <ScreenBackground forcePlain={plain}>
      <SafeAreaView style={s.safe}>
        <View style={s.body}>{children}</View>
      </SafeAreaView>
    </ScreenBackground>
  );
}
