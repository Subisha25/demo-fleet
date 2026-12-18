import React, { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface CardProps {
  children: ReactNode;
  selected?: boolean;
  style?: StyleProp<ViewStyle>;
}

export const Card: React.FC<CardProps> = ({ children, selected = false, style }) => {
  const { cardPad } = useResponsive();
  return (
    <View
      style={[
        styles.card,
        { padding: cardPad },
        selected && styles.selectedCard,
        style,
      ]}
    >
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    ...THEME.shadow.sm,
  },
  selectedCard: {
    borderColor: THEME.colors.selectedBorder,
    borderWidth: 2,
    backgroundColor: '#221F38',
    ...THEME.shadow.md,
  },
});
