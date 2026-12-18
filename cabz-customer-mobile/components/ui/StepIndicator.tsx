import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface StepIndicatorProps {
  steps: string[];
  currentStep: number; // 1-indexed
}

export const StepIndicator: React.FC<StepIndicatorProps> = ({ steps, currentStep }) => {
  const { isSmallPhone, pagePad } = useResponsive();
  return (
    <View style={[styles.container, { paddingHorizontal: pagePad, paddingVertical: isSmallPhone ? 7 : 9 }]}>
      {steps.map((label, idx) => {
        const stepNum = idx + 1;
        const isActive = stepNum === currentStep;
        const isDone = stepNum < currentStep;

        return (
          <React.Fragment key={label}>
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.circle,
                  isSmallPhone && styles.circleSm,
                  isActive && styles.circleActive,
                  isDone && styles.circleDone,
                ]}
              >
                <Text
                  style={[
                    styles.num,
                    (isActive || isDone) && styles.numActive,
                  ]}
                >
                  {isDone ? '✓' : stepNum}
                </Text>
              </View>
              <Text
                style={[
                  styles.label,
                  isActive && styles.labelActive,
                  isDone && styles.labelDone,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {label}
              </Text>
            </View>
            {idx < steps.length - 1 ? (
              <View style={[styles.line, isDone && styles.lineDone]} />
            ) : null}
          </React.Fragment>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.surfaceBorder,
  },
  stepItem: {
    alignItems: 'center',
    minWidth: 44,
    maxWidth: 64,
    flexShrink: 1,
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleSm: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  circleActive: {
    backgroundColor: THEME.colors.primary,
    borderColor: THEME.colors.purple600,
  },
  circleDone: {
    backgroundColor: THEME.colors.indigo600,
    borderColor: THEME.colors.purple600,
  },
  num: {
    fontSize: 10,
    fontWeight: '800',
    color: THEME.colors.textMuted,
  },
  numActive: {
    color: '#FFFFFF',
  },
  label: {
    marginTop: 3,
    fontSize: 10,
    fontWeight: '600',
    color: THEME.colors.textMuted,
    textAlign: 'center',
  },
  labelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  labelDone: {
    color: '#C4B5FD',
  },
  line: {
    flex: 1,
    height: 2,
    backgroundColor: THEME.colors.surfaceBorder,
    marginBottom: 13,
    marginHorizontal: 3,
  },
  lineDone: {
    backgroundColor: THEME.colors.purple600,
  },
});
