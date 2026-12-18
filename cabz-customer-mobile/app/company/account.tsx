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
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { companyAuthService } from '@/services/companyAuthService';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';

export default function CompanyAccountScreen() {
  const router = useRouter();
  const { pagePad, cardPad, maxContentWidth } = useResponsive();
  const { companyUser, company, fleet, token, updateCompanyUserState, logoutCompany } =
    useCompanyAuth();

  const [showEdit, setShowEdit] = useState(false);
  const [username, setUsername] = useState(companyUser?.username || '');
  const [mobile, setMobile] = useState(companyUser?.mobile || '');
  const [city, setCity] = useState(companyUser?.city || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const tenantId = company?.tenantId || companyUser?.tenantId;

  const handleSave = async () => {
    if (!username.trim() || !token || !companyUser?.userId) return;
    setSaving(true);
    setError('');
    try {
      const res = await companyAuthService.updateProfile(
        companyUser.userId,
        {
          username: username.trim(),
          mobile: mobile.trim(),
          city: city.trim(),
        },
        token,
        tenantId
      );
      if (res.success && res.data) {
        await updateCompanyUserState(res.data);
        setShowEdit(false);
      } else {
        setError(res.message || 'Unable to update corporate profile.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error updating corporate profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await logoutCompany();
    router.replace('/(auth)/login' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={[styles.container, { padding: pagePad }]}>
        <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
        <Header
          title="Corporate Account"
          subtitle={company?.companyName || 'Employee Profile'}
        />

        <Card style={[styles.profileCard, { padding: cardPad }]}>
          <View style={styles.avatar}>
            <Ionicons name="business" size={30} color="#FFFFFF" />
          </View>
          <Text style={styles.name}>{companyUser?.username || 'Employee'}</Text>
          <Text style={styles.email}>{companyUser?.email}</Text>
          {companyUser?.mobile ? (
            <Text style={styles.phone}>+91 {companyUser.mobile}</Text>
          ) : null}

          <View style={styles.infoGrid}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Company</Text>
              <Text style={styles.infoValue}>
                {company?.companyName || 'Assigned Company'}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Fleet Operator</Text>
              <Text style={styles.infoValue}>{fleet?.fleetName || 'CABZ Fleet'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Portal Role</Text>
              <Text style={styles.infoValue}>
                {(companyUser?.role || 'user').toUpperCase()}
              </Text>
            </View>
            {companyUser?.city ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Base City</Text>
                <Text style={styles.infoValue}>{companyUser.city}</Text>
              </View>
            ) : null}
          </View>

          <Button
            title="Edit Employee Details"
            variant="soft"
            onPress={() => {
              setUsername(companyUser?.username || '');
              setMobile(companyUser?.mobile || '');
              setCity(companyUser?.city || '');
              setError('');
              setShowEdit(true);
            }}
            style={styles.editBtn}
          />
        </Card>

        <Button
          title="Sign Out of Corporate Portal"
          variant="danger"
          onPress={() => {
            if (Platform.OS === 'web') {
              handleLogout();
            } else {
              Alert.alert('Sign Out', 'End your corporate CABZ session?', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Sign Out', style: 'destructive', onPress: handleLogout },
              ]);
            }
          }}
        />

        <TouchableOpacity
          activeOpacity={0.78}
          style={styles.forgotPasswordBtn}
          onPress={() =>
            router.push({
              pathname: '/(auth)/company-forgot-password',
              params: { email: companyUser?.email || '' },
            } as Href)
          }
        >
          <Ionicons name="key-outline" size={16} color="#C4B5FD" />
          <Text style={styles.forgotPasswordText}>Forgot Password?</Text>
        </TouchableOpacity>
        </View>
      </ScrollView>

      <Modal
        visible={showEdit}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEdit(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdropWrap}
          behavior={KEYBOARD_BEHAVIOR}
        >
          <View style={[styles.modalBackdrop, { padding: pagePad }]}>
            <Card style={[styles.modalCard, { padding: cardPad, maxWidth: maxContentWidth, width: '100%', alignSelf: 'center' }]}>
              <View style={styles.modalTop}>
                <Text style={styles.modalTitle}>Update Employee Profile</Text>
                <TouchableOpacity onPress={() => setShowEdit(false)}>
                  <Ionicons name="close" size={22} color={THEME.colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                <Input
                  label="Employee Name"
                  value={username}
                  onChangeText={setUsername}
                  error={error}
                />
                <Input
                  label="Mobile Number"
                  value={mobile}
                  onChangeText={(v) => setMobile(v.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={10}
                />
                <Input label="Base City" value={city} onChangeText={setCity} />
                <Button title="Save Changes" onPress={handleSave} isLoading={saving} />
              </ScrollView>
            </Card>
          </View>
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
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  name: {
    fontSize: THEME.fontSize.lg,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  email: {
    fontSize: THEME.fontSize.xs,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  phone: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '700',
    color: '#C4B5FD',
    marginTop: 2,
  },
  infoGrid: {
    width: '100%',
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.textSecondary,
  },
  infoValue: {
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
    fontSize: 12,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  editBtn: {
    marginTop: 16,
    width: '100%',
  },
  forgotPasswordBtn: {
    marginTop: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: THEME.borderRadius.md,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    backgroundColor: THEME.colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  forgotPasswordText: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '700',
    color: '#C4B5FD',
  },
  modalBackdropWrap: { flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    padding: THEME.spacing.lg,
  },
  modalCard: { padding: THEME.spacing.lg, maxHeight: '88%' },
  modalTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
});
