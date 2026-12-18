import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '@/components/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useBooking } from '@/hooks/useBooking';
import { publicAuthService } from '@/services/publicAuthService';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';

export default function PublicProfileScreen() {
  const router = useRouter();
  const { customer, token, updateCustomerProfileState, logoutPublic } = usePublicAuth();
  const { resetDraft } = useBooking();
  const { isSmallPhone, isLargeScreen, pagePad, cardPad, maxContentWidth } = useResponsive();

  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState(customer?.name || '');
  const [email, setEmail] = useState(customer?.email || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async () => {
    if (!name.trim() || name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (!token) return;
    setSaving(true);
    setError('');
    try {
      const res = await publicAuthService.updateProfile(
        name.trim(),
        email.trim() || null,
        token
      );
      if (res.success && res.customer) {
        await updateCustomerProfileState(res.customer);
        setShowModal(false);
      } else {
        setError(res.message || 'Unable to update profile.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error updating profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutPublic();
    router.replace('/(auth)/login' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={[
          styles.container,
          { padding: pagePad, paddingBottom: 24, alignItems: isLargeScreen ? 'center' : undefined },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ width: '100%', maxWidth: maxContentWidth }}>
        <Header title="Customer Profile" subtitle="CABZ Public Account" />

        <Card style={[styles.profileCard, { padding: cardPad }]}>
          <View style={[styles.avatar, isSmallPhone && { width: 54, height: 54, borderRadius: 27 }]}>
            <Ionicons name="person" size={isSmallPhone ? 26 : 30} color="#FFFFFF" />
          </View>
          <Text style={styles.name}>{customer?.name || 'CABZ Passenger'}</Text>
          <Text style={styles.phone}>+91 {customer?.phone}</Text>
          {customer?.email ? <Text style={styles.email}>{customer.email}</Text> : null}

          <View style={styles.badge}>
            <Ionicons name="shield-checkmark" size={14} color={THEME.colors.success} />
            <Text style={styles.badgeText}>Verified Mobile Account</Text>
          </View>

          <Button
            title="Edit Profile"
            variant="soft"
            onPress={() => {
              setName(customer?.name || '');
              setEmail(customer?.email || '');
              setError('');
              setShowModal(true);
            }}
            style={styles.editBtn}
          />
        </Card>

        <Card style={styles.navCard}>
          <TouchableOpacity
            style={styles.navItem}
            onPress={() => {
              resetDraft();
              router.push('/public-flow/select-vehicle' as Href);
            }}
          >
            <View style={styles.navLeft}>
              <Ionicons name="car-sport-outline" size={20} color="#A78BFA" />
              <Text style={styles.navLabel}>Book a Cab</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={THEME.colors.textMuted} />
          </TouchableOpacity>
          <View style={styles.divider} />
          <TouchableOpacity
            style={styles.navItem}
            onPress={() => router.push('/public/my-bookings' as Href)}
          >
            <View style={styles.navLeft}>
              <Ionicons name="receipt-outline" size={20} color="#A78BFA" />
              <Text style={styles.navLabel}>My Bookings</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={THEME.colors.textMuted} />
          </TouchableOpacity>
        </Card>

        <Button
          title="Sign Out"
          variant="danger"
          onPress={() => {
            if (Platform.OS === 'web') {
              handleLogout();
            } else {
              Alert.alert('Sign Out', 'End your CABZ customer session?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Out', style: 'destructive', onPress: handleLogout },
              ]);
            }
          }}
          style={styles.logoutBtn}
        />
        </View>
      </ScrollView>

      <Modal visible={showModal} transparent animationType="slide" onRequestClose={() => setShowModal(false)}>
        <KeyboardAvoidingView behavior={KEYBOARD_BEHAVIOR} style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            <Card style={[styles.modalCard, { maxWidth: maxContentWidth }]}>
              <View style={styles.modalTop}>
                <Text style={styles.modalTitle}>Update Profile</Text>
                <TouchableOpacity onPress={() => setShowModal(false)}>
                  <Ionicons name="close" size={22} color={THEME.colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <Input label="Full Name" value={name} onChangeText={setName} error={error} />
              <Input
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <Button title="Save Changes" onPress={handleSave} isLoading={saving} />
            </Card>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  container: { padding: THEME.spacing.md, paddingBottom: 32 },
  profileCard: {
    alignItems: 'center',
    padding: THEME.spacing.lg,
    marginBottom: THEME.spacing.md,
  },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  name: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  phone: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '700',
    color: '#C4B5FD',
    marginTop: 2,
  },
  email: {
    fontSize: THEME.fontSize.xs,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: THEME.colors.successBg,
    borderColor: THEME.colors.successBorder,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: THEME.borderRadius.pill,
    marginTop: 10,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.success,
  },
  editBtn: {
    marginTop: 16,
    width: '100%',
  },
  navCard: {
    marginBottom: THEME.spacing.md,
    paddingVertical: 6,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  navLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  navLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: THEME.colors.textPrimary,
  },
  divider: {
    height: 1,
    backgroundColor: THEME.colors.surfaceBorder,
  },
  logoutBtn: {
    marginTop: 8,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: THEME.spacing.md,
  },
  modalCard: { width: '100%' },
  modalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: THEME.spacing.md,
  },
  modalTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
});
