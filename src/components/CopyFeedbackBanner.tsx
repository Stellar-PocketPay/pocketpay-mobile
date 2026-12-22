import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { CheckCircle, AlertCircle, X } from 'lucide-react-native';
import { SIZES, RADIUS, ThemeColors } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';

export type CopyFeedbackStatus = 'success' | 'error' | null;

export interface CopyFeedbackBannerProps {
  status: CopyFeedbackStatus;
  successMessage?: string;
  errorMessage?: string;
  onDismiss?: () => void;
  testID?: string;
}

export const CopyFeedbackBanner: React.FC<CopyFeedbackBannerProps> = ({
  status,
  successMessage = 'Copied to clipboard',
  errorMessage = "Couldn't copy to clipboard. Please try again.",
  onDismiss,
  testID = 'copy-feedback',
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  if (!status) return null;

  const isError = status === 'error';
  const tone = isError ? colors.error : colors.success;
  const message = isError ? errorMessage : successMessage;
  const Icon = isError ? AlertCircle : CheckCircle;

  return (
    <View
      style={[styles.banner, { borderColor: tone }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      testID={testID}
    >
      <Icon color={tone} size={16} />
      <Text style={[styles.message, { color: tone }]} testID={`${testID}-message`}>
        {message}
      </Text>
      {onDismiss ? (
        <TouchableOpacity
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss copy feedback"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          testID={`${testID}-dismiss`}
        >
          <X color={colors.textSecondary} size={16} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    banner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: SIZES.sm,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SIZES.sm,
      paddingVertical: SIZES.sm,
      marginTop: SIZES.sm,
    },
    message: {
      flex: 1,
      fontSize: 13,
      fontWeight: '600',
    },
  });
