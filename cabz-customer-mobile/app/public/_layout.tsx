import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Redirect, Tabs, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { useResponsive } from '@/utils/responsive';

export default function PublicTabsLayout() {
  const router = useRouter();
  const { isAuthenticated, isLoading } = usePublicAuth();
  const { resetDraft } = useBooking();
  const insets = useSafeAreaInsets();
  const { isSmallPhone } = useResponsive();
  const bottomPad = Math.max(insets.bottom, 6);
  const tabHeight = (isSmallPhone ? 52 : 56) + bottomPad;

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
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#A78BFA',
        tabBarInactiveTintColor: THEME.colors.textMuted,
        tabBarStyle: {
          backgroundColor: THEME.colors.surface,
          borderTopColor: THEME.colors.surfaceBorder,
          borderTopWidth: 1,
          height: tabHeight,
          paddingBottom: bottomPad,
          paddingTop: 5,
        },
        tabBarItemStyle: {
          minWidth: 0,
          paddingHorizontal: 2,
        },
        tabBarLabelStyle: {
          fontSize: isSmallPhone ? 10 : 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={isSmallPhone ? 20 : size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="book"
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            resetDraft();
            router.push('/public-flow/select-vehicle' as Href);
          },
        }}
        options={{
          title: 'Book Cab',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="car-sport-outline" size={isSmallPhone ? 20 : size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="my-bookings"
        options={{
          title: 'Bookings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="receipt-outline" size={isSmallPhone ? 20 : size} color={String(color)} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={isSmallPhone ? 20 : size} color={String(color)} />
          ),
        }}
      />
    </Tabs>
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
