import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Href, useRouter } from 'expo-router';
import { Header } from '@/components/Header';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { DropdownOption, DropdownSelect } from '@/components/ui/DropdownSelect';
import { THEME } from '@/constants/theme';
import { useCompanyAuth } from '@/hooks/useCompanyAuth';
import { companyBookingService } from '@/services/companyBookingService';
import {
  CompanyCityOption,
  CompanyVehicleTypeOption,
} from '@/types/booking';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';

// Strictly aligned with Website UserInvoice.tsx: only Local City Use & Outstation
const TRAVEL_PACKAGES: DropdownOption[] = [
  { label: 'Local City Use', value: 'Local city use' },
  { label: 'Outstation', value: 'Outstation' },
];

// Exact Notes dropdown options from Website UserInvoice.tsx
const NOTES_OPTIONS: DropdownOption[] = [
  { label: 'Client Visit', value: 'Client Visit' },
  { label: 'Team Outing', value: 'Team Outing' },
  { label: 'Official Work', value: 'Official Work' },
  { label: 'Sales / Marketing', value: 'Sales / Marketing' },
  { label: 'Personal', value: 'Personal' },
  { label: 'Others', value: 'Others' },
];

const getFutureTimeDefaults = () => {
  const future = new Date(Date.now() + 2 * 60 * 60 * 1000);
  const year = future.getFullYear();
  const month = String(future.getMonth() + 1).padStart(2, '0');
  const day = String(future.getDate()).padStart(2, '0');
  const dateStr = `${year}-${month}-${day}`;
  const timeStr = `${String(future.getHours()).padStart(2, '0')}:${String(
    future.getMinutes()
  ).padStart(2, '0')}`;
  return { dateStr, timeStr };
};

interface CompanyColleague {
  userId: string;
  username: string;
  email?: string;
  mobile?: string;
  danfossuserId?: string;
}

export default function CompanyBookingFormScreen() {
  const router = useRouter();
  const { pagePad, cardPad, maxContentWidth, twoColShouldStack } = useResponsive();
  const submittingRef = useRef(false);
  const { companyUser, company, fleet, token } = useCompanyAuth();
  const defaults = getFutureTimeDefaults();

  // 1. Pickup Date
  const [bookingDate, setBookingDate] = useState(defaults.dateStr);
  const [bookingTime, setBookingTime] = useState(defaults.timeStr);

  // 2. Booking For – Self / On behalf of
  const [bookingFor, setBookingFor] = useState<'Self' | 'On behalf of'>('Self');
  const [behalfOfName, setBehalfOfName] = useState('');
  const [behalfOfPhone, setBehalfOfPhone] = useState('');
  const [companyUsers, setCompanyUsers] = useState<CompanyColleague[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);

  // 3. Notes (Optional) – Dropdown + conditional custom input for "Others"
  const [selectedNote, setSelectedNote] = useState('');
  const [customNote, setCustomNote] = useState('');

  // 4. Travel Package – Local City Use / Outstation
  const [travelPackage, setTravelPackage] = useState<'Local city use' | 'Outstation'>(
    'Local city use'
  );

  // 5. Pickup City – Dropdown
  const [cities, setCities] = useState<CompanyCityOption[]>([]);
  const [loadingCities, setLoadingCities] = useState(true);
  const [citiesError, setCitiesError] = useState<string | null>(null);
  const [pickupCity, setPickupCity] = useState('');

  // 6 & 7. Conditional fields
  // Local City Use: Pickup Point (pickupArea), Drop Point (dropArea)
  // Outstation: Area (pickupArea), Destination City Dropdown (dropArea)
  const [pickupArea, setPickupArea] = useState('');
  const [dropArea, setDropArea] = useState('');

  // 8. Car Type – Dropdown (MUST BE LAST FIELD)
  const [vehicleTypes, setVehicleTypes] = useState<CompanyVehicleTypeOption[]>([]);
  const [loadingCarTypes, setLoadingCarTypes] = useState(true);
  const [carTypesError, setCarTypesError] = useState<string | null>(null);
  const [carType, setCarType] = useState('');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  const tenantId = company?.tenantId || companyUser?.tenantId;

  const isDanfossCompany = useMemo(() => {
    const name = String(company?.companyName || '').toLowerCase();
    const seoUrl = String(company?.seoUrl || '').toLowerCase();
    return name.includes('danfoss') || seoUrl.includes('danfoss');
  }, [company?.companyName, company?.seoUrl]);

  const fetchCities = useCallback(async () => {
    if (!token) {
      setLoadingCities(false);
      return;
    }
    setLoadingCities(true);
    setCitiesError(null);
    try {
      const cityRes = await companyBookingService.getActiveCities(token, tenantId);
      const list = cityRes?.data || cityRes?.cities || [];
      setCities(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setCities([]);
      setCitiesError(err?.message || 'Failed to load cities');
    } finally {
      setLoadingCities(false);
    }
  }, [token, tenantId]);

  const fetchCarTypes = useCallback(async () => {
    if (!token) {
      setLoadingCarTypes(false);
      return;
    }
    setLoadingCarTypes(true);
    setCarTypesError(null);
    try {
      const vtRes = await companyBookingService.getAllVehicleTypes(token, tenantId);
      const list = vtRes?.data || [];
      setVehicleTypes(Array.isArray(list) ? list : []);
    } catch (err: any) {
      setVehicleTypes([]);
      setCarTypesError(err?.message || 'Failed to load car types');
    } finally {
      setLoadingCarTypes(false);
    }
  }, [token, tenantId]);

  const fetchCompanyColleagues = useCallback(async () => {
    if (!token || !companyUser?.companyId) return;
    setLoadingUsers(true);
    try {
      const res = await companyBookingService.getCompanyUsers(
        companyUser.companyId,
        token,
        tenantId
      );
      setCompanyUsers(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setCompanyUsers([]);
    } finally {
      setLoadingUsers(false);
    }
  }, [token, companyUser?.companyId, tenantId]);

  useEffect(() => {
    fetchCities();
    fetchCarTypes();
    fetchCompanyColleagues();
  }, [fetchCities, fetchCarTypes, fetchCompanyColleagues]);

  useEffect(() => {
    if (isDanfossCompany && !pickupCity) {
      setPickupCity('Chennai');
    }
  }, [isDanfossCompany]);

  // Match UserInvoice.tsx: selecting Car Type loads fleet vehicles silently so optional vehicleId matches website if needed
  useEffect(() => {
    let active = true;
    const syncVehiclesForCarType = async () => {
      if (!token || !carType) {
        setSelectedVehicleId(null);
        return;
      }
      const matched = vehicleTypes.find((v) => v.vehicleType === carType);
      if (!matched) {
        setSelectedVehicleId(null);
        return;
      }
      try {
        const res = await companyBookingService.getVehiclesByType(
          matched.vehicleTypeId,
          token,
          tenantId
        );
        if (!active) return;
        const list = res?.vehicles || res?.data || [];
        const available = Array.isArray(list)
          ? list.filter((v) => v.availableStatus !== false)
          : [];
        setSelectedVehicleId(available[0]?.vehicleId ? String(available[0].vehicleId) : null);
      } catch {
        if (active) setSelectedVehicleId(null);
      }
    };
    syncVehiclesForCarType();
    return () => {
      active = false;
    };
  }, [carType, vehicleTypes, token, tenantId]);

  const cityOptions: DropdownOption[] = useMemo(() => {
    const seen = new Set<string>();
    const list: DropdownOption[] = [];
    for (const c of cities) {
      const name = String(c.pickupCity || c.cityName || '').trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      seen.add(name.toLowerCase());
      list.push({ label: name, value: name });
    }
    return list;
  }, [cities]);

  const carTypeOptions: DropdownOption[] = useMemo(
    () =>
      vehicleTypes
        .filter((vt) => Boolean(vt.vehicleType))
        .map((vt) => ({
          label: vt.vehicleType,
          value: vt.vehicleType,
        })),
    [vehicleTypes]
  );

  const colleagueOptions: DropdownOption[] = useMemo(
    () =>
      companyUsers
        .filter((u) => Boolean(u.username))
        .map((u) => ({
          label: u.danfossuserId ? `${u.username} (${u.danfossuserId})` : u.username,
          value: u.username,
          subtitle: u.email || u.mobile || undefined,
        })),
    [companyUsers]
  );

  const handleBookingForChange = (mode: 'Self' | 'On behalf of') => {
    setBookingFor(mode);
    if (mode === 'Self') {
      setBehalfOfName('');
      setBehalfOfPhone('');
      setFieldErrors((prev) => ({
        ...prev,
        behalfOfName: '',
        behalfOfPhone: '',
      }));
    }
  };

  const handleTravelPackageChange = (nextPkg: 'Local city use' | 'Outstation') => {
    if (nextPkg === travelPackage) return;
    setTravelPackage(nextPkg);
    // Clear stale conditional values belonging to previous booking type while keeping common fields
    setPickupArea('');
    setDropArea('');
    setFieldErrors((prev) => ({
      ...prev,
      pickupArea: '',
      dropArea: '',
    }));
    setError('');
  };

  const handleSubmit = async () => {
    if (submittingRef.current || submitting) return;
    setError('');

    if (!token || !companyUser?.userId) {
      setError('Corporate session missing. Please log in again.');
      return;
    }

    const nextErrors: Record<string, string> = {};
    const dateVal = bookingDate.trim();
    const timeVal = bookingTime.trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateVal)) {
      nextErrors.bookingDate = 'Enter pickup date in YYYY-MM-DD format.';
    }
    if (!/^\d{2}:\d{2}$/.test(timeVal)) {
      nextErrors.bookingTime = 'Enter pickup time in HH:mm format.';
    }

    if (bookingFor === 'On behalf of') {
      if (!behalfOfName.trim()) {
        nextErrors.behalfOfName = 'Please enter or select booking on behalf person name.';
      }
      if (behalfOfPhone.trim() && !/^[0-9]{10}$/.test(behalfOfPhone.trim())) {
        nextErrors.behalfOfPhone = 'Phone number must be 10 digits (optional).';
      }
    }

    if (!pickupCity.trim()) {
      nextErrors.pickupCity = 'Please select a pickup city.';
    }

    if (travelPackage === 'Local city use') {
      if (!pickupArea.trim()) {
        nextErrors.pickupArea = 'Pickup point with landmark is required.';
      }
      if (!dropArea.trim()) {
        nextErrors.dropArea = 'Drop point with landmark is required.';
      }
    } else if (travelPackage === 'Outstation') {
      if (!pickupArea.trim()) {
        nextErrors.pickupArea = 'Pickup area with landmark is required.';
      }
    }

    const selectedCar = vehicleTypes.find((vt) => vt.vehicleType === carType);
    if (!carType.trim() || !selectedCar?.vehicleTypeId) {
      nextErrors.carType = 'Please select a valid car type.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setError('Please complete all required fields highlighted below.');
      return;
    }

    setFieldErrors({});
    const isoBookingDateTime = `${dateVal}T${timeVal}:00+05:30`;
    const finalNotes =
      selectedNote === 'Others' ? customNote.trim() : selectedNote.trim();

    submittingRef.current = true;
    setSubmitting(true);
    try {
      // Exact payload structure matching Website UserInvoice.tsx -> POST /api/emp/createBookingForWeb
      const payload = {
        bookingDate: isoBookingDateTime,
        bookingTime: `${timeVal}:00`,
        pickupPoint: travelPackage,
        pickupCity: pickupCity.trim(),
        pickupArea: pickupArea.trim(),
        predefinedArea: '',
        dropPoint: dropArea.trim() || null,
        preferredType: selectedCar!.vehicleType,
        vehicleTypeId: selectedCar!.vehicleTypeId,
        vehicleId: selectedVehicleId || null,
        roundTrip: 'No',
        pickupAirport: null,
        pickupStation: null,
        flightNo: null,
        trainNo: null,
        travellersCount: 1,
        maleCount: 1,
        femaleCount: 0,
        purpose: '',
        remarks: '',
        notes: finalNotes || null,
        userId: companyUser.userId,
        bookingCreatedBy: companyUser.userId,
        behalfOfName: bookingFor === 'On behalf of' ? behalfOfName.trim() : null,
        behalfOfPhone:
          bookingFor === 'On behalf of' && behalfOfPhone.trim()
            ? behalfOfPhone.trim()
            : null,
        costCenter: null,
        managerEmail: null,
      };

      const res = await companyBookingService.createBooking(payload, token, tenantId);
      if (res.success || res.data || res.booking) {
        const code = res.booking?.bookingCode || res.data?.bookingCode || '';
        if (Platform.OS === 'web') {
          router.replace('/company/history' as Href);
        } else {
          Alert.alert(
            'Booking Created',
            `${code ? `Reference #${code} has been ` : 'Your booking has been '}placed in Confirm Pending for ${fleet?.fleetName || 'Fleet Admin'} approval.`,
            [{ text: 'View Orders', onPress: () => router.replace('/company/history' as Href) }]
          );
        }
      } else {
        setError(res.message || 'Unable to submit booking.');
      }
    } catch (err: any) {
      setError(err?.message || 'Error creating booking.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_BEHAVIOR}>
        <ScrollView
          contentContainerStyle={[styles.container, { padding: pagePad }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={{ width: '100%', maxWidth: maxContentWidth, alignSelf: 'center' }}>
            <Header
              title="Book a Cab"
              subtitle={`${company?.companyName || 'Company'} • ${fleet?.fleetName || 'Fleet'}`}
            />

            <Card style={[styles.card, { padding: cardPad }]}>
              {/* 1. Pickup Date */}
              <View style={[styles.rowTwo, twoColShouldStack && styles.rowTwoStack]}>
                <View style={styles.halfCol}>
                  <Input
                    label="Pickup Date *"
                    placeholder="YYYY-MM-DD"
                    value={bookingDate}
                    onChangeText={(v) => {
                      setBookingDate(v);
                      setFieldErrors((e) => ({ ...e, bookingDate: '' }));
                    }}
                    error={fieldErrors.bookingDate}
                  />
                </View>
                <View style={styles.halfCol}>
                  <Input
                    label="Pickup Time *"
                    placeholder="HH:mm"
                    value={bookingTime}
                    onChangeText={(v) => {
                      setBookingTime(v);
                      setFieldErrors((e) => ({ ...e, bookingTime: '' }));
                    }}
                    error={fieldErrors.bookingTime}
                  />
                </View>
              </View>

              {/* 2. Booking For – Self / On behalf of */}
              <Text style={styles.fieldLabel}>BOOKING FOR</Text>
              <View style={styles.toggleRow}>
                <TouchableOpacity
                  style={[styles.toggleBtn, bookingFor === 'Self' && styles.toggleActive]}
                  onPress={() => handleBookingForChange('Self')}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      bookingFor === 'Self' && styles.toggleTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    Self
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.toggleBtn,
                    bookingFor === 'On behalf of' && styles.toggleActive,
                  ]}
                  onPress={() => handleBookingForChange('On behalf of')}
                >
                  <Text
                    style={[
                      styles.toggleText,
                      bookingFor === 'On behalf of' && styles.toggleTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    On behalf of
                  </Text>
                </TouchableOpacity>
              </View>

              {bookingFor === 'On behalf of' ? (
                <View style={styles.behalfBox}>
                  {colleagueOptions.length > 0 ? (
                    <DropdownSelect
                      label="Select Employee (Optional Quick Pick)"
                      placeholder={
                        loadingUsers ? 'Loading users...' : 'Choose colleague or enter manually'
                      }
                      value={behalfOfName}
                      options={colleagueOptions}
                      loading={loadingUsers}
                      searchable
                      allowClear
                      clearLabel="Clear employee selection"
                      emptyText="No users found"
                      onSelect={(opt) => {
                        setBehalfOfName(opt.value);
                        const match = companyUsers.find((u) => u.username === opt.value);
                        if (match?.mobile) {
                          setBehalfOfPhone(String(match.mobile).replace(/\D/g, '').slice(0, 10));
                        }
                        setFieldErrors((e) => ({ ...e, behalfOfName: '' }));
                      }}
                    />
                  ) : null}

                  <Input
                    label="Booking On Behalf Of *"
                    placeholder="Enter passenger name"
                    value={behalfOfName}
                    onChangeText={(v) => {
                      setBehalfOfName(v);
                      setFieldErrors((e) => ({ ...e, behalfOfName: '' }));
                    }}
                    error={fieldErrors.behalfOfName}
                  />

                  <Input
                    label="Guest Phone Number"
                    placeholder="Enter phone number"
                    keyboardType="number-pad"
                    maxLength={10}
                    value={behalfOfPhone}
                    onChangeText={(v) => {
                      setBehalfOfPhone(v.replace(/\D/g, '').slice(0, 10));
                      setFieldErrors((e) => ({ ...e, behalfOfPhone: '' }));
                    }}
                    error={fieldErrors.behalfOfPhone}
                  />
                </View>
              ) : null}

              {/* 3. Notes (Optional) – Dropdown + conditional textbox when Others */}
              <DropdownSelect
                label="Notes (Optional)"
                placeholder="Select Notes"
                value={selectedNote}
                options={NOTES_OPTIONS}
                allowClear
                clearLabel="Clear notes"
                onSelect={(opt) => {
                  setSelectedNote(opt.value);
                  if (opt.value !== 'Others') {
                    setCustomNote('');
                  }
                }}
              />

              {selectedNote === 'Others' ? (
                <Input
                  label="Custom Note"
                  placeholder="Please specify..."
                  value={customNote}
                  onChangeText={setCustomNote}
                />
              ) : null}

              {/* 4. Travel Package – ONLY Local City Use / Outstation */}
              <DropdownSelect
                testID="travel-package-dropdown"
                label="Travel Package"
                required
                placeholder="Select Travel Package"
                value={travelPackage}
                options={TRAVEL_PACKAGES}
                onSelect={(opt) => {
                  if (opt.value === 'Local city use' || opt.value === 'Outstation') {
                    handleTravelPackageChange(opt.value);
                  }
                }}
              />

              {/* 5. Pickup City – Dropdown */}
              <DropdownSelect
                testID="pickup-city-dropdown"
                label="Pickup City"
                required
                placeholder="Select City"
                value={pickupCity}
                options={cityOptions}
                loading={loadingCities}
                fetchError={citiesError}
                onRetry={fetchCities}
                emptyText="No cities found"
                searchable
                searchPlaceholder="Search city..."
                error={fieldErrors.pickupCity}
                onSelect={(opt) => {
                  setPickupCity(opt.value);
                  setFieldErrors((e) => ({ ...e, pickupCity: '' }));
                }}
              />

              {/* 6 & 7. Conditional Fields by Travel Package */}
              {travelPackage === 'Local city use' ? (
                <>
                  <Input
                    label="Pickup Point *"
                    placeholder="Enter pickup area with landmark"
                    multiline
                    numberOfLines={3}
                    style={styles.textArea}
                    value={pickupArea}
                    onChangeText={(v) => {
                      setPickupArea(v);
                      setFieldErrors((e) => ({ ...e, pickupArea: '' }));
                    }}
                    error={fieldErrors.pickupArea}
                  />

                  <Input
                    label="Drop Point *"
                    placeholder="Enter drop area with landmark"
                    multiline
                    numberOfLines={3}
                    style={styles.textArea}
                    value={dropArea}
                    onChangeText={(v) => {
                      setDropArea(v);
                      setFieldErrors((e) => ({ ...e, dropArea: '' }));
                    }}
                    error={fieldErrors.dropArea}
                  />
                </>
              ) : (
                <>
                  <Input
                    label="Area *"
                    placeholder="Please enter pick up area with landmark"
                    multiline
                    numberOfLines={3}
                    style={styles.textArea}
                    value={pickupArea}
                    onChangeText={(v) => {
                      setPickupArea(v);
                      setFieldErrors((e) => ({ ...e, pickupArea: '' }));
                    }}
                    error={fieldErrors.pickupArea}
                  />

                  <DropdownSelect
                    testID="destination-city-dropdown"
                    label="Destination City"
                    placeholder="Select Destination City"
                    value={dropArea}
                    options={cityOptions}
                    loading={loadingCities}
                    fetchError={citiesError}
                    onRetry={fetchCities}
                    emptyText="No cities found"
                    searchable
                    allowClear
                    clearLabel="Clear destination city"
                    searchPlaceholder="Search destination city..."
                    onSelect={(opt) => {
                      setDropArea(opt.value);
                      setFieldErrors((e) => ({ ...e, dropArea: '' }));
                    }}
                  />
                </>
              )}

              {/* 8. Car Type – Dropdown (MUST BE LAST FIELD) */}
              <DropdownSelect
                testID="car-type-dropdown"
                label="Car Type"
                required
                placeholder="Select Car Type"
                value={carType}
                options={carTypeOptions}
                loading={loadingCarTypes}
                fetchError={carTypesError}
                onRetry={fetchCarTypes}
                emptyText="No cars found"
                searchable
                searchPlaceholder="Search car type..."
                error={fieldErrors.carType}
                onSelect={(opt) => {
                  setCarType(opt.value);
                  setFieldErrors((e) => ({ ...e, carType: '' }));
                }}
              />

              {error ? <Text style={styles.errorBanner}>{error}</Text> : null}

              <Button
                title={submitting ? 'Booking...' : 'Book a Cab'}
                onPress={handleSubmit}
                isLoading={submitting}
              />
            </Card>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safeArea: { flex: 1, backgroundColor: THEME.colors.background },
  container: { paddingBottom: 36 },
  card: { marginBottom: THEME.spacing.md },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    marginBottom: 6,
    letterSpacing: 0.4,
  },
  rowTwo: { flexDirection: 'row', gap: 10 },
  rowTwoStack: { flexDirection: 'column', gap: 0 },
  halfCol: { flex: 1, minWidth: 0 },
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  toggleBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: THEME.borderRadius.md,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    alignItems: 'center',
    backgroundColor: THEME.colors.surfaceAlt,
  },
  toggleActive: {
    backgroundColor: THEME.colors.primary,
    borderColor: THEME.colors.purple600,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
  },
  toggleTextActive: { color: '#FFFFFF' },
  behalfBox: {
    paddingTop: 2,
    paddingBottom: 2,
  },
  textArea: {
    minHeight: 72,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  errorBanner: {
    color: THEME.colors.danger,
    fontSize: THEME.fontSize.xs,
    fontWeight: '600',
    marginBottom: 12,
  },
});
