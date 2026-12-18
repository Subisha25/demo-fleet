import React from 'react';
import {
  ActivityIndicator,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'outline' | 'soft' | 'danger';
  isLoading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

export const Button: React.FC<ButtonProps> = ({
  title,
  onPress,
  variant = 'primary',
  isLoading = false,
  disabled = false,
  style,
  textStyle,
}) => {
  const { buttonHeight, isSmallPhone, scaleFont } = useResponsive();
  const isOutline = variant === 'outline';
  const isSoft = variant === 'soft';
  const isDanger = variant === 'danger';

  let backgroundColor = THEME.colors.primary;
  let textColor = '#FFFFFF';

  if (variant === 'secondary') {
    backgroundColor = THEME.colors.purple600;
  } else if (isDanger) {
    backgroundColor = '#DC2626';
  } else if (isSoft) {
    backgroundColor = THEME.colors.surfaceAlt;
    textColor = '#E9E5FF';
  } else if (isOutline) {
    backgroundColor = 'transparent';
    textColor = '#C4B5FD';
  }

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={disabled || isLoading}
      style={[
        styles.button,
        {
          minHeight: buttonHeight,
          paddingHorizontal: isSmallPhone ? 12 : 16,
          paddingVertical: isSmallPhone ? 10 : 12,
          backgroundColor,
        },
        isOutline && styles.outlineBorder,
        isSoft && styles.softBorder,
        (disabled || isLoading) && styles.disabled,
        style,
      ]}
    >
      {isLoading ? (
        <ActivityIndicator color={textColor} size="small" />
      ) : (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
          style={[
            styles.text,
            { color: textColor, fontSize: scaleFont(14, 13) },
            textStyle,
          ]}
        >
          {title}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    borderRadius: THEME.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    ...THEME.shadow.sm,
  },
  outlineBorder: {
    borderWidth: 1.5,
    borderColor: THEME.colors.purple600,
  },
  softBorder: {
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
  },
  disabled: {
    opacity: 0.5,
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
});
