import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { en } from '@/i18n/en';
import type { Theme } from '@/theme/themes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Button } from './Button';
import { Text } from './Text';

export interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
}

const factory = (t: Theme) =>
  StyleSheet.create({
    scrim: { flex: 1, justifyContent: 'flex-end', backgroundColor: `${t.colors.outline}4D` },
    sheet: {
      backgroundColor: t.colors.surface,
      borderTopLeftRadius: t.radii.card,
      borderTopRightRadius: t.radii.card,
      borderWidth: t.borderWidths.control,
      borderColor: t.colors.border,
      padding: t.spacing.lg,
      gap: t.spacing.md,
    },
  });

/** Bottom sheet over a dim scrim; no animation, so nothing moves. */
export function Sheet({ visible, title, onClose, children }: SheetProps) {
  const s = useThemedStyles(factory);
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable style={s.scrim} onPress={onClose} accessibilityRole="button" accessibilityLabel={en.ui.close}>
        <View style={s.sheet} onStartShouldSetResponder={() => true}>
          <Text variant="title" accessibilityRole="header">
            {title}
          </Text>
          {children}
          <Button label={en.ui.close} onPress={onClose} variant="quiet" />
        </View>
      </Pressable>
    </Modal>
  );
}
