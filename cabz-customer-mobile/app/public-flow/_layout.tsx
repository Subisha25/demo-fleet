import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Redirect, Stack } from 'expo-router';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';

export default function PublicFlowLayout() {
  const { isAuthenticated, isLoading } = usePublicAuth();

  if (isLoading) {
    return (
      <View style={styles.loader}>
        <ActivityIndicator size="large" color={THEME.colors.purple600} />
      </View>
    );
  }

  if (!isAuthenticated) {
    return <Redirect href={'/(auth)/login' as Href} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: THEME.colors.background },
      }}
    >
      <Stack.Screen name="select-vehicle" />
      <Stack.Screen name="booking-details" />
      <Stack.Screen name="confirm" />
      <Stack.Screen name="track" />
    </Stack>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: THEME.colors.background,
  },
});
