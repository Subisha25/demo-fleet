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
import { Href, Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CabzLogo } from '@/components/CabzLogo';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { THEME } from '@/constants/theme';
import { usePublicAuth } from '@/hooks/usePublicAuth';
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { publicAuthService } from '@/services/publicAuthService';
import { companyAuthService } from '@/services/companyAuthService';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';
import { isValidEmail, isValidIndianPhone, isValidOtp } from '@/utils/validation';

type LoginTab = 'public' | 'company';

export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ tab?: string }>();
  const insets = useSafeAreaInsets();
  const { isSmallPhone, isLargeScreen, pagePad, cardPad, maxContentWidth, scaleFont } =
    useResponsive();
  const {
    isAuthenticated: isPublicAuth,
    isLoading: isPublicLoading,
    signInCustomer,
    logoutPublic,
  } = usePublicAuth();
  const {
    isAuthenticated: isCompanyAuth,
    isLoading: isCompanyLoading,
    signInCompany,
    logoutCompany,
  } = useCompanyAuth();

  const [activeTab, setActiveTab] = useState<LoginTab>(
    params?.tab === 'company' ? 'company' : 'public'
  );

  useEffect(() => {
    if (params?.tab === 'company') {
      setActiveTab('company');
    }
  }, [params?.tab]);

  // Public Customer OTP State
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [publicLoading, setPublicLoading] = useState(false);
  const [publicError, setPublicError] = useState('');

  // Company Login State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [companyLoading, setCompanyLoading] = useState(false);
  const [companyError, setCompanyError] = useState('');
  const publicSubmittingRef = useRef(false);
  const companySubmittingRef = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!isCompanyLoading && isCompanyAuth) {
    return <Redirect href={'/company' as Href} />;
  }
  if (!isPublicLoading && isPublicAuth) {
    return <Redirect href={'/public' as Href} />;
  }

  const handleSendOtp = async () => {
    if (publicSubmittingRef.current || publicLoading) return;
    setPublicError('');
    const cleaned = phone.replace(/\D/g, '');
    if (!isValidIndianPhone(cleaned)) {
      setPublicError('Enter a valid 10-digit Indian mobile number starting with 6-9.');
      return;
    }

    publicSubmittingRef.current = true;
    setPublicLoading(true);
    try {
      const res = await publicAuthService.sendOtp(cleaned);
      if (res.success && res.sessionId) {
        setSessionId(res.sessionId);
        setOtpSent(true);
        setCooldown(30);
        setDevOtpHint(res.mockOtp ? String(res.mockOtp) : null);
      } else {
        setPublicError(res.message || 'Could not send OTP.');
      }
    } catch (err: any) {
      setPublicError(err?.message || 'Unable to connect to CABZ verification service.');
    } finally {
      publicSubmittingRef.current = false;
      setPublicLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (publicSubmittingRef.current || publicLoading) return;
    setPublicError('');
    const cleanedPhone = phone.replace(/\D/g, '');
    const cleanedOtp = otp.trim();
    if (!isValidOtp(cleanedOtp)) {
      setPublicError('Please enter the 6-digit OTP code sent to your mobile.');
      return;
    }

    publicSubmittingRef.current = true;
    setPublicLoading(true);
    try {
      const verifyRes = await publicAuthService.verifyOtp(cleanedPhone, cleanedOtp, sessionId);
      if (!verifyRes.success || !verifyRes.verificationToken) {
        setPublicError(verifyRes.message || 'OTP verification failed.');
        return;
      }

      const sessionRes = await publicAuthService.createSession(
        verifyRes.verificationToken,
        customerName.trim() || undefined
      );

      if (sessionRes.success && sessionRes.token && sessionRes.customer) {
        if (isCompanyAuth) {
          await logoutCompany();
        }
        await signInCustomer(
          sessionRes.customer,
          sessionRes.token,
          verifyRes.verificationToken
        );
        router.replace('/public' as Href);
      } else {
        setPublicError(sessionRes.message || 'Unable to start customer session.');
      }
    } catch (err: any) {
      setPublicError(err?.message || 'Invalid OTP or network error.');
    } finally {
      publicSubmittingRef.current = false;
      setPublicLoading(false);
    }
  };

  const handleCompanyLogin = async () => {
    if (companySubmittingRef.current || companyLoading) return;
    setCompanyError('');
    if (!isValidEmail(email)) {
      setCompanyError('Enter a valid corporate email address.');
      return;
    }
    if (!password || password.length < 4) {
      setCompanyError('Enter your corporate portal password.');
      return;
    }

    companySubmittingRef.current = true;
    setCompanyLoading(true);
    try {
      const res = await companyAuthService.login({ email, password });
      if (res.success && res.accessToken && res.User) {
        if (isPublicAuth) {
          await logoutPublic();
        }
        await signInCompany(
          res.User,
          res.accessToken,
          res.company || null,
          res.fleet || null
        );
        router.replace('/company' as Href);
      } else {
        setCompanyError(res.message || 'Corporate login failed.');
      }
    } catch (err: any) {
      setCompanyError(err?.message || 'Invalid email or password.');
    } finally {
      companySubmittingRef.current = false;
      setCompanyLoading(false);
    }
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
              paddingBottom: Math.max(insets.bottom, 20) + 12,
              alignItems: isLargeScreen ? 'center' : undefined,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.innerWrap, isLargeScreen && { maxWidth: maxContentWidth }]}>
            {/* Dark Hero Header */}
            <View style={[styles.heroCard, { padding: cardPad, marginBottom: isSmallPhone ? 10 : 14 }]}>
              <View style={styles.heroGlow} />
              <View style={styles.heroTopRow}>
                <CabzLogo size={isSmallPhone ? 'sm' : 'md'} showTagline={!isSmallPhone} />
                <View style={styles.verifiedBadge}>
                  <Ionicons name="shield-checkmark" size={12} color="#C4B5FD" />
                  <Text style={styles.verifiedBadgeText}>Verified App</Text>
                </View>
              </View>
              <Text
                style={[
                  styles.heroTitle,
                  {
                    fontSize: scaleFont(19, 17),
                    lineHeight: scaleFont(24, 22),
                    marginTop: isSmallPhone ? 8 : 10,
                  },
                ]}
              >
                Sign in to book verified cabs or corporate rides
              </Text>
              <Text
                style={[
                  styles.heroSubtitle,
                  { fontSize: scaleFont(13, 12), lineHeight: scaleFont(18, 17) },
                ]}
              >
                Choose Public Customer OTP login or sign in with your corporate account.
              </Text>
            </View>

            {/* Dual Portal Switcher */}
            <View style={[styles.tabContainer, { marginBottom: isSmallPhone ? 10 : 14 }]}>
              <TouchableOpacity
                testID="tab-public-login"
                style={[
                  styles.tabButton,
                  isSmallPhone && styles.tabButtonCompact,
                  activeTab === 'public' && styles.tabButtonActive,
                ]}
                onPress={() => {
                  setActiveTab('public');
                  setCompanyError('');
                }}
              >
                <Ionicons
                  name="phone-portrait-outline"
                  size={isSmallPhone ? 15 : 17}
                  color={activeTab === 'public' ? '#FFFFFF' : THEME.colors.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[styles.tabText, activeTab === 'public' && styles.tabTextActive]}
                >
                  Continue with Mobile
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                testID="tab-company-login"
                style={[
                  styles.tabButton,
                  isSmallPhone && styles.tabButtonCompact,
                  activeTab === 'company' && styles.tabButtonActive,
                ]}
                onPress={() => {
                  setActiveTab('company');
                  setPublicError('');
                }}
              >
                <Ionicons
                  name="business-outline"
                  size={isSmallPhone ? 15 : 17}
                  color={activeTab === 'company' ? '#FFFFFF' : THEME.colors.textSecondary}
                />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={[styles.tabText, activeTab === 'company' && styles.tabTextActive]}
                >
                  Company Login
                </Text>
              </TouchableOpacity>
            </View>

          {activeTab === 'public' ? (
            <Card style={styles.authCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.iconCircle}>
                  <Ionicons name="call" size={20} color="#C4B5FD" />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={styles.cardTitle}>Public Customer Login</Text>
                  <Text style={styles.cardDesc}>
                    Verify your mobile with OTP to access your profile, bookings & fleets.
                  </Text>
                </View>
              </View>

              {!otpSent ? (
                <>
                  <Input
                    label="Mobile Number (+91)"
                    placeholder="Enter 10-digit mobile number"
                    keyboardType="number-pad"
                    maxLength={10}
                    value={phone}
                    onChangeText={(val) => {
                      setPhone(val.replace(/\D/g, ''));
                      setPublicError('');
                    }}
                    error={publicError}
                  />
                  <Button
                    title="Send Verification OTP"
                    onPress={handleSendOtp}
                    isLoading={publicLoading}
                  />
                </>
              ) : (
                <>
                  <View style={styles.otpBanner}>
                    <Text style={styles.otpBannerText}>OTP sent to +91 {phone}</Text>
                    <TouchableOpacity
                      onPress={() => {
                        setOtpSent(false);
                        setOtp('');
                        setDevOtpHint(null);
                        setPublicError('');
                      }}
                    >
                      <Text style={styles.changeLink}>Change</Text>
                    </TouchableOpacity>
                  </View>

                  {devOtpHint ? (
                    <View style={styles.devHint}>
                      <Ionicons name="key-outline" size={14} color="#A5B4FC" />
                      <Text style={styles.devHintText}>
                        Verification OTP (Sandbox): {devOtpHint}
                      </Text>
                    </View>
                  ) : null}

                  <Input
                    label="6-Digit OTP"
                    placeholder="Enter OTP"
                    keyboardType="number-pad"
                    maxLength={6}
                    value={otp}
                    onChangeText={(val) => {
                      setOtp(val.replace(/\D/g, ''));
                      setPublicError('');
                    }}
                    error={publicError}
                  />

                  <Input
                    label="Full Name (Optional for first-time login)"
                    placeholder="Your passenger name"
                    value={customerName}
                    onChangeText={setCustomerName}
                  />

                  <Button
                    title="Verify OTP & Sign In"
                    onPress={handleVerifyOtp}
                    isLoading={publicLoading}
                  />

                  <TouchableOpacity
                    disabled={cooldown > 0 || publicLoading}
                    onPress={handleSendOtp}
                    style={styles.resendRow}
                  >
                    <Text
                      style={[
                        styles.resendText,
                        cooldown > 0 && { color: THEME.colors.textMuted },
                      ]}
                    >
                      {cooldown > 0
                        ? `Resend OTP in ${cooldown}s`
                        : 'Did not receive code? Resend OTP'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}
            </Card>
          ) : (
            <Card style={styles.authCard}>
              <View style={styles.cardHeaderRow}>
                <View style={styles.iconCircle}>
                  <Ionicons name="briefcase" size={20} color="#C4B5FD" />
                </View>
                <View style={styles.cardHeaderText}>
                  <Text style={styles.cardTitle}>Company Employee Login</Text>
                  <Text style={styles.cardDesc}>
                    Sign in with corporate email & password. Authorized company fleets apply automatically.
                  </Text>
                </View>
              </View>

              <Input
                label="Corporate Email"
                placeholder="name@company.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  setCompanyError('');
                }}
              />

              <Input
                label="Password"
                placeholder="Enter your password"
                secureTextEntry={!showPassword}
                value={password}
                onChangeText={(val) => {
                  setPassword(val);
                  setCompanyError('');
                }}
                error={companyError}
                rightAccessory={
                  <TouchableOpacity
                    style={styles.eyeToggleBtn}
                    onPress={() => setShowPassword((s) => !s)}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={THEME.colors.textMuted}
                    />
                  </TouchableOpacity>
                }
              />

              <Button
                title="Sign In to Company Portal"
                onPress={handleCompanyLogin}
                isLoading={companyLoading}
              />

              <View style={styles.securityNote}>
                <Ionicons name="lock-closed-outline" size={14} color={THEME.colors.textMuted} />
                <Text style={styles.securityNoteText}>
                  Company & fleet access is validated strictly on the CABZ server.
                </Text>
              </View>
            </Card>
          )}

            <Text style={styles.footerText}>
              CABZ – Smart Fleet Mobility Platform • Authenticated Access Required
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: {
    flex: 1,
    backgroundColor: THEME.colors.background,
  },
  scrollContent: {
    flexGrow: 1,
  },
  innerWrap: {
    width: '100%',
  },
  heroCard: {
    backgroundColor: THEME.colors.heroBg,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    overflow: 'hidden',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroGlow: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(124, 58, 237, 0.22)',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: THEME.borderRadius.pill,
    gap: 4,
  },
  verifiedBadgeText: {
    color: '#DDD6FE',
    fontSize: 11,
    fontWeight: '700',
  },
  heroTitle: {
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  heroSubtitle: {
    color: THEME.colors.textSecondary,
    marginTop: 4,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    gap: 4,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: THEME.borderRadius.md,
    gap: 5,
  },
  tabButtonCompact: {
    paddingVertical: 9,
    paddingHorizontal: 6,
    gap: 4,
  },
  tabButtonActive: {
    backgroundColor: THEME.colors.primary,
  },
  tabText: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  authCard: {},
  eyeToggleBtn: {
    padding: 4,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: THEME.spacing.md,
    gap: 12,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeaderText: {
    flex: 1,
  },
  cardTitle: {
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  cardDesc: {
    fontSize: THEME.fontSize.xs,
    color: THEME.colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  otpBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.primaryLight,
    borderWidth: 1,
    borderColor: 'rgba(124, 58, 237, 0.35)',
    padding: 12,
    borderRadius: THEME.borderRadius.md,
    marginBottom: THEME.spacing.md,
  },
  otpBannerText: {
    fontSize: THEME.fontSize.sm,
    fontWeight: '700',
    color: '#DDD6FE',
  },
  changeLink: {
    fontSize: THEME.fontSize.xs,
    fontWeight: '700',
    color: '#A5B4FC',
    textDecorationLine: 'underline',
  },
  devHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: THEME.colors.infoBg,
    borderWidth: 1,
    borderColor: THEME.colors.infoBorder,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: THEME.borderRadius.sm,
    marginBottom: THEME.spacing.md,
  },
  devHintText: {
    fontSize: THEME.fontSize.xs,
    color: '#C7D2FE',
    fontWeight: '700',
  },
  resendRow: {
    alignItems: 'center',
    marginTop: THEME.spacing.md,
  },
  resendText: {
    fontSize: THEME.fontSize.xs,
    fontWeight: '700',
    color: '#C4B5FD',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: THEME.spacing.md,
    paddingHorizontal: 8,
  },
  securityNoteText: {
    flex: 1,
    fontSize: 11,
    color: THEME.colors.textMuted,
    textAlign: 'center',
  },
  footerText: {
    textAlign: 'center',
    fontSize: 11,
    color: THEME.colors.textMuted,
    marginTop: THEME.spacing.md,
  },
});
