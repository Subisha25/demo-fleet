import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { Href, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CabzLogo } from '@/components/CabzLogo';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useCompanyAuth } from '@/hooks/useCompanyAuth';

export default function EntryGate() {
  const { isAuthenticated: isPublicAuth, isLoading: isPublicLoading } = usePublicAuth();
  const { isAuthenticated: isCompanyAuth, isLoading: isCompanyLoading } = useCompanyAuth();

  if (isPublicLoading || isCompanyLoading) {
    return (
      <SafeAreaView style={styles.splash}>
        <CabzLogo size="lg" showTagline />
        <ActivityIndicator size="large" color={THEME.colors.primary} style={styles.loader} />
        <Text style={styles.loadingText}>Restoring your CABZ session...</Text>
      </SafeAreaView>
    );
  }

  if (isCompanyAuth) {
    return <Redirect href={'/company' as Href} />;
  }

  if (isPublicAuth) {
    return <Redirect href={'/public' as Href} />;
  }

  return <Redirect href={'/(auth)/login' as Href} />;
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.colors.background,
    padding: 24,
  },
  loader: {
    marginTop: 28,
  },
  loadingText: {
    marginTop: 12,
    fontSize: THEME.fontSize.sm,
    color: THEME.colors.textMuted,
    fontWeight: '500',
  },
});
