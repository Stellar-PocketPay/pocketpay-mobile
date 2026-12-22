import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { SIZES, RADIUS, ThemeColors } from '../constants/theme';
import { useTheme } from '../hooks/useTheme';
import { RecentRecipientItem } from '../utils/recentRecipients';

interface RecentRecipientsProps {
  recipients: RecentRecipientItem[];
  onSelect: (address: string) => void;
  selectedAddress?: string;
}

export const RecentRecipients: React.FC<RecentRecipientsProps> = ({
  recipients,
  onSelect,
  selectedAddress,
}) => {
  const { colors } = useTheme();
  const styles = createStyles(colors);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Recent Recipients</Text>
      {recipients.length === 0 ? (
        <Text style={styles.emptyText}>No recent recipients yet.</Text>
      ) : (
        <View style={styles.list}>
          {recipients.map((item) => {
            const isSelected =
              selectedAddress?.trim().toUpperCase() === item.address.toUpperCase();
            return (
              <TouchableOpacity
                key={item.address}
                style={[styles.item, isSelected && styles.itemSelected]}
                onPress={() => onSelect(item.address)}
                accessibilityRole="button"
                accessibilityLabel={`Select recent recipient ${item.name ?? item.address}`}
              >
                <Text style={styles.itemLabel} numberOfLines={1}>
                  {item.name ?? item.address}
                </Text>
                {item.name ? (
                  <Text style={styles.itemAddress} numberOfLines={1}>
                    {item.address}
                  </Text>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>
      )}
    </View>
  );
};

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      marginBottom: SIZES.md,
    },
    title: {
      color: colors.textSecondary,
      fontSize: 12,
      fontWeight: '600',
      textTransform: 'uppercase',
      marginBottom: SIZES.xs,
    },
    emptyText: {
      color: colors.textSecondary,
      fontSize: 13,
    },
    list: {
      gap: SIZES.xs,
    },
    item: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: RADIUS.md,
      paddingHorizontal: SIZES.md,
      paddingVertical: SIZES.sm,
    },
    itemSelected: {
      borderColor: colors.primary,
    },
    itemLabel: {
      color: colors.textPrimary,
      fontSize: 14,
      fontWeight: '600',
    },
    itemAddress: {
      color: colors.textSecondary,
      fontSize: 12,
      marginTop: 2,
    },
  });
