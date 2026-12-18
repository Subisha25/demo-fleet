import React, { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CabzLogo } from '@/components/CabzLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { THEME } from '@/constants/theme';
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { companyAuthService } from '@/services/companyAuthService';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';
import { isValidEmail } from '@/utils/validation';

type ResetStep = 1 | 2 | 3 | 4;

const STEP_LABELS: Array<{ step: ResetStep; label: string }> = [
  { step: 1, label: 'Email' },
  { step: 2, label: 'OTP' },
  { step: 3, label: 'Password' },
  { step: 4, label: 'Done' },
];

export default function CompanyForgotPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string }>();
  const insets = useSafeAreaInsets();
  const { isSmallPhone, isLargeScreen, pagePad, cardPad, maxContentWidth, scaleFont } =
    useResponsive();
  const { companyUser, company, token, logoutCompany } = useCompanyAuth();

  const registeredEmail = (params?.email || companyUser?.email || '').trim();

  const [step, setStep] = useState<ResetStep>(1);
  const [email, setEmail] = useState(registeredEmail);
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [expiryMinutes, setExpiryMinutes] = useState(5);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const submittingRef = useRef(false);

  useEffect(() => {
    if (!email && registeredEmail) {
      setEmail(registeredEmail);
    }
  }, [registeredEmail, email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const handleSendOtp = async (isResend = false) => {
    if (submittingRef.current || loading) return;
    setErrorMsg('');
    setInfoMsg('');

    const normalizedEmail = email.trim().toLowerCase();
    if (!isValidEmail(normalizedEmail)) {
      setErrorMsg('Please enter a valid registered corporate email address.');
      return;
    }

    if (registeredEmail && normalizedEmail !== registeredEmail.toLowerCase()) {
      setErrorMsg('Please enter the registered email associated with your corporate account.');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await companyAuthService.sendForgotPasswordOtp(normalizedEmail, token);
      if (res.success) {
        setEmail(normalizedEmail);
        setExpiryMinutes(res.expiresInMinutes || 5);
        setCooldown(res.cooldownSeconds || 60);
        setOtp('');
        setStep(2);
        setInfoMsg(
          isResend
            ? 'A fresh 6-digit verification OTP has been sent to your registered email.'
            : 'Verification OTP sent. Please check your corporate email inbox.'
        );
      } else {
        if (res.retryAfterSeconds) {
          setCooldown(res.retryAfterSeconds);
        }
        setErrorMsg(res.message || 'Could not send verification OTP.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to send OTP right now. Please try again.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (submittingRef.current || loading) return;
    setErrorMsg('');
    setInfoMsg('');

    const normalizedEmail = email.trim().toLowerCase();
    const cleanedOtp = otp.replace(/\D/g, '').trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setErrorMsg('Please enter the 6-digit OTP sent to your registered email.');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await companyAuthService.verifyForgotPasswordOtp(
        normalizedEmail,
        cleanedOtp,
        token
      );
      if (res.success && res.resetToken) {
        setResetToken(res.resetToken);
        setStep(3);
        setInfoMsg('OTP verified. Create a strong new password below.');
      } else {
        setErrorMsg(res.message || 'Invalid or expired OTP.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'OTP verification failed. Please check the code and retry.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (submittingRef.current || loading) return;
    setErrorMsg('');
    setInfoMsg('');

    if (!newPassword || newPassword.trim().length < 6 || newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New password and Confirm New Password do not match.');
      return;
    }

    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await companyAuthService.resetForgotPassword(
        {
          email: email.trim().toLowerCase(),
          resetToken,
          newPassword,
          confirmPassword,
        },
        token
      );

      if (res.success) {
        setResetToken('');
        setNewPassword('');
        setConfirmPassword('');
        // Ensure any logged-in corporate session is cleared immediately for fresh login
        await logoutCompany();
        setStep(4);
      } else {
        setErrorMsg(res.message || 'Unable to update password. Please retry.');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update password. Please restart verification.');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const handleReturnToLogin = () => {
    router.replace('/(auth)/login?tab=company' as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={KEYBOARD_BEHAVIOR}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingHorizontal: pagePad,
              paddingTop: isSmallPhone ? 10 : 16,
              paddingBottom: Math.max(insets.bottom, 24) + 12,
              alignItems: isLargeScreen ? 'center' : undefined,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.innerWrap, isLargeScreen && { maxWidth: maxContentWidth }]}>
            <View style={styles.topNavRow}>
              {step < 4 ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.backBtn}
                  onPress={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    if (step > 1) {
                      setStep((prev) => (prev === 3 ? 2 : 1));
                    } else {
                      router.back();
                    }
                  }}
                >
                  <Ionicons name="arrow-back" size={18} color="#E9E5FF" />
                  <Text style={styles.backText}>Back</Text>
                </TouchableOpacity>
              ) : (
                <View />
              )}
              <CabzLogo size="sm" showTagline={false} />
            </View>

            <View style={[styles.headerCard, { padding: cardPad }]}>
              <Text style={[styles.headerTitle, { fontSize: scaleFont(18, 16) }]}>
                Corporate Password Reset
              </Text>
              <Text style={styles.headerSub}>
                {company?.companyName
                  ? `${company.companyName} • Email OTP Verification`
                  : 'CABZ Corporate Account Recovery'}
              </Text>

              <View style={styles.stepRow}>
                {STEP_LABELS.map((item) => {
                  const isActive = step === item.step;
                  const isDone = step > item.step;
                  return (
                    <View key={item.step} style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepDot,
                          isDone && styles.stepDotDone,
                          isActive && styles.stepDotActive,
                        ]}
                      >
                        {isDone ? (
                          <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                        ) : (
                          <Text style={styles.stepNum}>{item.step}</Text>
                        )}
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.stepLabel,
                          (isActive || isDone) && styles.stepLabelActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            <Card style={[styles.formCard, { padding: cardPad }]}>
              {infoMsg ? (
                <View style={styles.infoBanner}>
                  <Ionicons name="checkmark-circle-outline" size={16} color={THEME.colors.success} />
                  <Text style={styles.infoBannerText}>{infoMsg}</Text>
                </View>
              ) : null}

              {errorMsg ? (
                <View style={styles.errorBanner}>
                  <Ionicons name="alert-circle-outline" size={16} color={THEME.colors.danger} />
                  <Text style={styles.errorBannerText}>{errorMsg}</Text>
                </View>
              ) : null}

              {step === 1 && (
                <>
                  <View style={styles.sectionHeader}>
                    <View style={styles.iconCircle}>
                      <Ionicons name="mail-outline" size={19} color="#C4B5FD" />
                    </View>
                    <View style={styles.sectionTitleWrap}>
                      <Text style={styles.sectionTitle}>Verify Corporate Email</Text>
                      <Text style={styles.sectionDesc}>
                        Confirm or enter your registered company email to receive a 6-digit OTP.
                      </Text>
                    </View>
                  </View>

                  {registeredEmail ? (
                    <View style={styles.registeredBox}>
                      <Text style={styles.registeredLabel}>Registered Account Email</Text>
                      <Text style={styles.registeredValue}>{registeredEmail}</Text>
                    </View>
                  ) : null}

                  <Input
                    label="Registered Company Email"
                    placeholder="name@company.com"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={email}
                    onChangeText={(val) => {
                      setEmail(val);
                      setErrorMsg('');
                    }}
                  />

                  <Button
                    title="Send OTP"
                    onPress={() => handleSendOtp(false)}
                    isLoading={loading}
                  />
                </>
              )}

              {step === 2 && (
                <>
                  <View style={styles.sectionHeader}>
                    <View style={styles.iconCircle}>
                      <Ionicons name="shield-checkmark-outline" size={19} color="#C4B5FD" />
                    </View>
                    <View style={styles.sectionTitleWrap}>
                      <Text style={styles.sectionTitle}>Enter Verification OTP</Text>
                      <Text style={styles.sectionDesc}>
                        Sent to <Text style={styles.boldText}>{email.trim().toLowerCase()}</Text>. Valid for {expiryMinutes} minutes.
                      </Text>
                    </View>
                  </View>

                  <Input
                    label="6-Digit Email OTP"
                    placeholder="Enter 6-digit code"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={otp}
                    onChangeText={(val) => {
                      setOtp(val.replace(/\D/g, '').slice(0, 6));
                      setErrorMsg('');
                    }}
                  />

                  <Button
                    title="Verify OTP"
                    onPress={handleVerifyOtp}
                    isLoading={loading}
                  />

                  <View style={styles.otpActionsRow}>
                    <TouchableOpacity
                      disabled={cooldown > 0 || loading}
                      onPress={() => handleSendOtp(true)}
                      style={styles.textActionBtn}
                    >
                      <Text
                        style={[
                          styles.textActionLabel,
                          (cooldown > 0 || loading) && styles.textActionMuted,
                        ]}
                      >
                        {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      disabled={loading}
                      onPress={() => {
                        setOtp('');
                        setErrorMsg('');
                        setInfoMsg('');
                        setStep(1);
                      }}
                      style={styles.textActionBtn}
                    >
                      <Text style={styles.textActionSecondary}>Change Email</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              {step === 3 && (
                <>
                  <View style={styles.sectionHeader}>
                    <View style={styles.iconCircle}>
                      <Ionicons name="lock-closed-outline" size={19} color="#C4B5FD" />
                    </View>
                    <View style={styles.sectionTitleWrap}>
                      <Text style={styles.sectionTitle}>Set New Password</Text>
                      <Text style={styles.sectionDesc}>
                        Choose a new password (minimum 6 characters) for your corporate account.
                      </Text>
                    </View>
                  </View>

                  <Input
                    label="New Password"
                    placeholder="Enter new password"
                    secureTextEntry={!showNewPassword}
                    value={newPassword}
                    onChangeText={(val) => {
                      setNewPassword(val);
                      setErrorMsg('');
                    }}
                    rightAccessory={
                      <TouchableOpacity
                        style={styles.eyeToggleBtn}
                        onPress={() => setShowNewPassword((prev) => !prev)}
                      >
                        <Ionicons
                          name={showNewPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={THEME.colors.textMuted}
                        />
                      </TouchableOpacity>
                    }
                  />

                  <Input
                    label="Confirm New Password"
                    placeholder="Re-enter new password"
                    secureTextEntry={!showConfirmPassword}
                    value={confirmPassword}
                    onChangeText={(val) => {
                      setConfirmPassword(val);
                      setErrorMsg('');
                    }}
                    rightAccessory={
                      <TouchableOpacity
                        style={styles.eyeToggleBtn}
                        onPress={() => setShowConfirmPassword((prev) => !prev)}
                      >
                        <Ionicons
                          name={showConfirmPassword ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          color={THEME.colors.textMuted}
                        />
                      </TouchableOpacity>
                    }
                  />

                  <View style={styles.passwordHintBox}>
                    <Ionicons
                      name="information-circle-outline"
                      size={14}
                      color={THEME.colors.textSecondary}
                    />
                    <Text style={styles.passwordHintText}>
                      Minimum 6 characters. Active sessions will require fresh sign-in.
                    </Text>
                  </View>

                  <Button
                    title="Update Password"
                    onPress={handleUpdatePassword}
                    isLoading={loading}
                  />
                </>
              )}

              {step === 4 && (
                <View style={styles.successWrap}>
                  <View style={styles.successCircle}>
                    <Ionicons name="checkmark-done" size={34} color={THEME.colors.success} />
                  </View>
                  <Text style={styles.successTitle}>Password Updated Successfully</Text>
                  <Text style={styles.successDesc}>
                    Your corporate password has been updated and prior sessions have been signed out for security. Please sign in with your new password.
                  </Text>
                  <Button
                    title="Return to Company Login"
                    onPress={handleReturnToLogin}
                    style={styles.returnBtn}
                  />
                </View>
              )}
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
  },
  innerWrap: {
    width: '100%',
  },
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: THEME.borderRadius.pill,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
  },
  backText: {
    color: '#E9E5FF',
    fontSize: 13,
    fontWeight: '700',
  },
  headerCard: {
    backgroundColor: THEME.colors.heroBg,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    marginBottom: 14,
  },
  headerTitle: {
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  headerSub: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 3,
  },
  stepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.surfaceBorder,
    gap: 6,
  },
  stepItem: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  stepDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDotActive: {
    backgroundColor: THEME.colors.primary,
    borderColor: THEME.colors.purple600,
  },
  stepDotDone: {
    backgroundColor: '#059669',
    borderColor: THEME.colors.success,
  },
  stepNum: {
    color: THEME.colors.textPrimary,
    fontSize: 11,
    fontWeight: '800',
  },
  stepLabel: {
    color: THEME.colors.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  stepLabelActive: {
    color: '#E9E5FF',
    fontWeight: '700',
  },
  formCard: {
    marginBottom: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.colors.purpleSoft,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitleWrap: {
    flex: 1,
    minWidth: 0,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  sectionDesc: {
    fontSize: 12,
    color: THEME.colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  boldText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  registeredBox: {
    padding: 10,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    marginBottom: 12,
  },
  registeredLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  registeredValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#C4B5FD',
    marginTop: 2,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: THEME.colors.successBorder,
    marginBottom: 12,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.success,
    lineHeight: 17,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.dangerBg,
    borderWidth: 1,
    borderColor: THEME.colors.dangerBorder,
    marginBottom: 12,
  },
  errorBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.danger,
    lineHeight: 17,
  },
  otpActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    gap: 10,
  },
  textActionBtn: {
    paddingVertical: 6,
  },
  textActionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#A78BFA',
  },
  textActionMuted: {
    color: THEME.colors.textMuted,
  },
  textActionSecondary: {
    fontSize: 12,
    fontWeight: '600',
    color: THEME.colors.textSecondary,
  },
  eyeToggleBtn: {
    padding: 4,
  },
  passwordHintBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 14,
  },
  passwordHintText: {
    flex: 1,
    fontSize: 12,
    color: THEME.colors.textSecondary,
    lineHeight: 17,
  },
  successWrap: {
    alignItems: 'center',
    paddingVertical: 12,
  },
  successCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1,
    borderColor: THEME.colors.successBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  successTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    textAlign: 'center',
  },
  successDesc: {
    fontSize: 13,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  returnBtn: {
    width: '100%',
  },
});
