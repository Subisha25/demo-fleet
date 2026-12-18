import React, { ReactNode } from 'react';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  rightAccessory?: ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  rightAccessory,
  style,
  ...rest
}) => {
  const { inputHeight, isSmallPhone, scaleFont } = useResponsive();
  return (
    <View style={[styles.container, isSmallPhone && styles.containerCompact]}>
      {label ? (
        <Text style={[styles.label, { fontSize: scaleFont(11, 10) }]} numberOfLines={2}>
          {label}
        </Text>
      ) : null}
      <View
        style={[
          styles.inputWrap,
          { minHeight: inputHeight },
          !!error && styles.inputError,
        ]}
      >
        <TextInput
          style={[
            styles.input,
            {
              minHeight: inputHeight,
              paddingHorizontal: isSmallPhone ? 12 : 14,
              fontSize: scaleFont(15, 14),
            },
            style,
          ]}
          placeholderTextColor={THEME.colors.textMuted}
          selectionColor={THEME.colors.purple600}
          {...rest}
        />
        {rightAccessory ? <View style={styles.accessory}>{rightAccessory}</View> : null}
      </View>
      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  containerCompact: {
    marginBottom: 11,
  },
  label: {
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    backgroundColor: THEME.colors.surfaceAlt,
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: THEME.colors.textPrimary,
    paddingVertical: 8,
  },
  accessory: {
    paddingRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputError: {
    borderColor: THEME.colors.danger,
    backgroundColor: THEME.colors.dangerBg,
  },
  errorText: {
    color: THEME.colors.danger,
    fontSize: THEME.fontSize.xs,
    marginTop: 4,
    fontWeight: '600',
  },
  helperText: {
    color: THEME.colors.textMuted,
    fontSize: THEME.fontSize.xs,
    marginTop: 4,
  },
});
