import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import {
  ChevronLeft,
  Info,
  Globe,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react-native';
import { SIZES, RADIUS, ThemeColors } from '../src/constants/theme';
import { useTheme } from '../src/hooks/useTheme';
import { CURRENT_STELLAR_NETWORK } from '../src/constants/network';

const REPOSITORIES = [
  {
    name: 'PocketPay SDK',
    url: 'https://github.com/Axionvera/pocketpay-sdk',
  },
  {
    name: 'PocketPay Contracts',
    url: 'https://github.com/Axionvera/pocketpay-contracts',
  },
];

export default function AboutScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const appName = Constants.expoConfig?.name || 'Stellar PocketPay';

  const handleOpenLink = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      // Ignore failures opening external links
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ChevronLeft color={colors.textPrimary} size={24} />
        </TouchableOpacity>
        <View style={styles.headerTitleContainer}>
          <Info color={colors.primary} size={24} />
          <Text style={styles.headerTitle}>About</Text>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.appName}>{appName}</Text>
        <Text style={styles.description}>
          PocketPay is a mobile wallet for the Stellar network, designed to make
          sending, receiving, and managing digital assets simple and approachable.
        </Text>
        <Text style={styles.versionText}>Version {appVersion}</Text>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Globe color={colors.primary} size={20} />
          <Text style={styles.sectionTitle}>Network</Text>
        </View>
        <View style={styles.card}>
          <View style={styles.networkRow}>
            <Text style={styles.networkLabel}>Active Network</Text>
            <View style={styles.networkBadge}>
              <Text style={styles.networkBadgeText}>{CURRENT_STELLAR_NETWORK}</Text>
            </View>
          </View>
          <View style={styles.disclaimer}>
            <ShieldAlert color={colors.warning} size={20} />
            <Text style={styles.disclaimerText}>
              PocketPay runs on the Stellar Testnet only. Testnet XLM has no real
              monetary value, and this app is not intended for mainnet or
              production use.
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ExternalLink color={colors.primary} size={20} />
          <Text style={styles.sectionTitle}>Related Repositories</Text>
        </View>
        <View style={styles.card}>
          {REPOSITORIES.map((repo, index) => (
            <TouchableOpacity
              key={repo.name}
              style={[
                styles.repoRow,
                index < REPOSITORIES.length - 1 && styles.repoRowBorder,
              ]}
              onPress={() => handleOpenLink(repo.url)}
              accessibilityRole="link"
              accessibilityLabel={`Open ${repo.name} repository`}
            >
              <View style={styles.repoTextGroup}>
                <Text style={styles.repoName}>{repo.name}</Text>
                <Text style={styles.repoUrl} numberOfLines={1} ellipsizeMode="middle">
                  {repo.url}
                </Text>
              </View>
              <ExternalLink color={colors.textSecondary} size={18} />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          PocketPay is under active development and evolving as the PocketPay
          ecosystem matures.
        </Text>
      </View>
    </ScrollView>
  );
}

const createStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      padding: SIZES.lg,
      paddingBottom: SIZES.xxl * 2,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: SIZES.lg,
    },
    backButton: {
      width: 44,
      height: 44,
      paddingHorizontal: 0,
      marginRight: SIZES.md,
      justifyContent: 'center',
    },
    headerTitleContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      flex: 1,
    },
    headerTitle: {
      fontSize: 24,
      fontWeight: 'bold',
      color: colors.textPrimary,
      marginLeft: SIZES.sm,
    },
    section: {
      marginTop: SIZES.lg,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: SIZES.sm,
    },
    sectionTitle: {
      color: colors.textSecondary,
      fontSize: 14,
      fontWeight: '600',
      marginLeft: SIZES.sm,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      borderColor: colors.border,
      padding: SIZES.lg,
      overflow: 'hidden',
    },
    appName: {
      color: colors.textPrimary,
      fontSize: 20,
      fontWeight: 'bold',
      marginBottom: SIZES.sm,
    },
    description: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      marginBottom: SIZES.md,
    },
    versionText: {
      color: colors.textMuted,
      fontSize: 13,
    },
    networkRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: SIZES.md,
    },
    networkLabel: {
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: '500',
    },
    networkBadge: {
      backgroundColor: colors.warning,
      paddingVertical: SIZES.xs,
      paddingHorizontal: SIZES.md,
      borderRadius: RADIUS.sm,
    },
    networkBadgeText: {
      color: '#000',
      fontSize: 12,
      fontWeight: '700',
      letterSpacing: 0.5,
      textTransform: 'uppercase',
    },
    disclaimer: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      backgroundColor: colors.surfaceLight,
      borderRadius: RADIUS.md,
      padding: SIZES.md,
    },
    disclaimerText: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 19,
      marginLeft: SIZES.sm,
      flex: 1,
    },
    repoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: SIZES.md,
    },
    repoRowBorder: {
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    repoTextGroup: {
      flex: 1,
      marginRight: SIZES.md,
    },
    repoName: {
      color: colors.textPrimary,
      fontSize: 15,
      fontWeight: '500',
      marginBottom: 2,
    },
    repoUrl: {
      color: colors.textMuted,
      fontSize: 12,
    },
    footer: {
      alignItems: 'center',
      marginTop: SIZES.xl,
    },
    footerText: {
      color: colors.textMuted,
      fontSize: 12,
      textAlign: 'center',
      lineHeight: 18,
    },
  });
