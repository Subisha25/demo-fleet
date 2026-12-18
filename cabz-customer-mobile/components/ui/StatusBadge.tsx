import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME } from '@/constants/theme';

interface StatusBadgeProps {
  status?: string | number | null;
  label?: string;
}

export const resolveStatusPresentation = (status?: string | number | null, customLabel?: string) => {
  const normalized = String(status ?? '').trim().toUpperCase();

  if (normalized === '0' || normalized === 'PENDING' || normalized === 'CONFIRM PENDING') {
    return {
      text: customLabel || 'Confirm Pending',
      bg: THEME.colors.warningBg,
      border: THEME.colors.warningBorder,
      color: THEME.colors.warning,
    };
  }
  if (normalized === '1' || normalized === 'CONFIRMED' || normalized === 'DRIVER_ASSIGNED') {
    return {
      text: customLabel || 'Confirmed',
      bg: THEME.colors.successBg,
      border: THEME.colors.successBorder,
      color: THEME.colors.success,
    };
  }
  if (normalized === '2' || normalized === 'IN_PROGRESS' || normalized === 'ONGOING' || normalized === 'TRIP STARTED') {
    return {
      text: customLabel || 'In Progress',
      bg: THEME.colors.infoBg,
      border: THEME.colors.infoBorder,
      color: THEME.colors.indigo600,
    };
  }
  if (normalized === '3' || normalized === 'PAYMENT PENDING' || normalized === 'PAYMENT_PENDING') {
    return {
      text: customLabel || 'Payment Pending',
      bg: THEME.colors.primaryLight,
      border: 'rgba(124, 58, 237, 0.45)',
      color: '#C4B5FD',
    };
  }
  if (normalized === '4' || normalized === '5' || normalized === 'CLOSED' || normalized === 'COMPLETED') {
    return {
      text: customLabel || 'Completed',
      bg: THEME.colors.infoBg,
      border: THEME.colors.infoBorder,
      color: '#A5B4FC',
    };
  }
  if (normalized === '6' || normalized === 'CANCELLED' || normalized === 'REJECTED') {
    return {
      text: customLabel || 'Cancelled',
      bg: THEME.colors.dangerBg,
      border: THEME.colors.dangerBorder,
      color: THEME.colors.danger,
    };
  }

  return {
    text: customLabel || (normalized || 'Pending'),
    bg: THEME.colors.surfaceAlt,
    border: THEME.colors.surfaceBorder,
    color: THEME.colors.textSecondary,
  };
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label }) => {
  const styleInfo = resolveStatusPresentation(status, label);

  return (
    <View
      style={[
        styles.badge,
        {
          backgroundColor: styleInfo.bg,
          borderColor: styleInfo.border,
        },
      ]}
    >
      <View style={[styles.dot, { backgroundColor: styleInfo.color }]} />
      <Text style={[styles.text, { color: styleInfo.color }]} numberOfLines={1}>
        {styleInfo.text}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: THEME.borderRadius.pill,
    borderWidth: 1,
    alignSelf: 'flex-start',
    flexShrink: 0,
    maxWidth: '100%',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 5,
  },
  text: {
    fontSize: 10,
    fontWeight: '700',
  },
});
