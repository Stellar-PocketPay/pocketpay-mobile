import React, { useMemo } from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { SIZES, RADIUS, ThemeColors } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import type { OnboardingStepList } from '../constants/onboarding';

export interface OnboardingProgressProps {
  /** Ordered labels for each step in the current onboarding flow. */
  steps: OnboardingStepList;
  /** Current step, 1-based. Clamped to the range of available steps. */
  currentStep: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Lightweight step indicator for the wallet onboarding flow.
 *
 * Shows the current step label and a segmented progress bar so users know
 * where they are and what remains before reaching the main wallet screen.
 */
export const OnboardingProgress: React.FC<OnboardingProgressProps> = ({
  steps,
  currentStep,
  style,
  testID = 'onboarding-progress',
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const total = steps.length;
  if (total === 0) return null;

  const step = Math.min(Math.max(currentStep, 1), total);
  const label = steps[step - 1];

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${step} of ${total}: ${label}`}
      accessibilityValue={{ min: 1, max: total, now: step }}
    >
      <View style={styles.header}>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        <Text style={styles.count}>
          Step {step} of {total}
        </Text>
      </View>
      <View style={styles.track}>
        {steps.map((item, index) => {
          const position = index + 1;
          const isComplete = position < step;
          const isCurrent = position === step;
          return (
            <View
              key={item}
              style={[
                styles.segment,
                isComplete && styles.segmentComplete,
                isCurrent && styles.segmentCurrent,
              ]}
            />
          );
        })}
      </View>
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      width: '100%',
      marginBottom: SIZES.lg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SIZES.xs,
    },
    label: {
      flex: 1,
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginRight: SIZES.sm,
    },
    count: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textMuted,
      letterSpacing: 0.4,
      textTransform: 'uppercase',
    },
    track: {
      flexDirection: 'row',
      gap: SIZES.xs,
    },
    segment: {
      flex: 1,
      height: 4,
      borderRadius: RADIUS.round,
      backgroundColor: colors.surfaceLight,
    },
    segmentComplete: {
      backgroundColor: colors.primary,
      opacity: 0.45,
    },
    segmentCurrent: {
      backgroundColor: colors.primary,
    },
  });
