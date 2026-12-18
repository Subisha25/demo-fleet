import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { THEME } from '@/constants/theme';
import { KEYBOARD_BEHAVIOR, useResponsive } from '@/utils/responsive';

export interface DropdownOption {
  label: string;
  value: string;
  subtitle?: string;
}

interface DropdownSelectProps {
  label: string;
  required?: boolean;
  placeholder?: string;
  value: string;
  options: DropdownOption[];
  onSelect: (option: DropdownOption) => void;
  loading?: boolean;
  emptyText?: string;
  fetchError?: string | null;
  onRetry?: () => void;
  error?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  allowClear?: boolean;
  clearLabel?: string;
  testID?: string;
}

export const DropdownSelect: React.FC<DropdownSelectProps> = ({
  label,
  required = false,
  placeholder = 'Select an option',
  value,
  options,
  onSelect,
  loading = false,
  emptyText = 'No options found',
  fetchError = null,
  onRetry,
  error,
  searchable = false,
  searchPlaceholder = 'Search...',
  allowClear = false,
  clearLabel = 'Clear selection',
  testID,
}) => {
  const { inputHeight, isSmallPhone, pagePad, cardPad, maxContentWidth, scaleFont } =
    useResponsive();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        (opt.subtitle && opt.subtitle.toLowerCase().includes(q))
    );
  }, [options, query]);

  const handleClose = () => {
    setOpen(false);
    setQuery('');
  };

  return (
    <View style={[styles.container, isSmallPhone && styles.containerCompact]}>
      <Text style={[styles.label, { fontSize: scaleFont(11, 10) }]} numberOfLines={2}>
        {label}
        {required ? <Text style={styles.reqStar}> *</Text> : null}
      </Text>

      <TouchableOpacity
        testID={testID}
        activeOpacity={0.8}
        onPress={() => setOpen(true)}
        style={[
          styles.trigger,
          {
            minHeight: inputHeight,
            paddingHorizontal: isSmallPhone ? 12 : 14,
          },
          Boolean(error) && styles.triggerError,
        ]}
      >
        <View style={styles.triggerTextWrap}>
          {loading ? (
            <Text style={styles.placeholderText} numberOfLines={1}>
              Loading...
            </Text>
          ) : selectedOption ? (
            <Text
              style={[styles.valueText, { fontSize: scaleFont(15, 14) }]}
              numberOfLines={1}
            >
              {selectedOption.label}
            </Text>
          ) : value ? (
            <Text
              style={[styles.valueText, { fontSize: scaleFont(15, 14) }]}
              numberOfLines={1}
            >
              {value}
            </Text>
          ) : (
            <Text
              style={[styles.placeholderText, { fontSize: scaleFont(15, 14) }]}
              numberOfLines={1}
            >
              {placeholder}
            </Text>
          )}
        </View>

        {loading ? (
          <ActivityIndicator size="small" color={THEME.colors.purple600} />
        ) : (
          <Ionicons name="chevron-down" size={18} color={THEME.colors.textSecondary} />
        )}
      </TouchableOpacity>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : fetchError ? (
        <View style={styles.inlineFetchRow}>
          <Text style={styles.errorText}>{fetchError}</Text>
          {onRetry ? (
            <TouchableOpacity onPress={onRetry}>
              <Text style={styles.retryLink}>Retry</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={handleClose}>
        <KeyboardAvoidingView style={styles.modalFlex} behavior={KEYBOARD_BEHAVIOR}>
          <View style={[styles.backdrop, { padding: pagePad }]}>
            <TouchableOpacity
              style={StyleSheet.absoluteFill}
              activeOpacity={1}
              onPress={handleClose}
            />
            <View
              style={[
                styles.sheet,
                {
                  padding: cardPad,
                  maxWidth: maxContentWidth,
                  width: '100%',
                  alignSelf: 'center',
                },
              ]}
            >
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle} numberOfLines={1}>
                  {label}
                </Text>
                <TouchableOpacity onPress={handleClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                  <Ionicons name="close" size={22} color={THEME.colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {searchable ? (
                <View style={styles.searchWrap}>
                  <Ionicons name="search" size={16} color={THEME.colors.textMuted} />
                  <TextInput
                    style={styles.searchInput}
                    placeholder={searchPlaceholder}
                    placeholderTextColor={THEME.colors.textMuted}
                    value={query}
                    onChangeText={setQuery}
                    autoCorrect={false}
                  />
                  {query.length > 0 ? (
                    <TouchableOpacity onPress={() => setQuery('')}>
                      <Ionicons name="close-circle" size={16} color={THEME.colors.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              ) : null}

              <ScrollView
                style={styles.listScroll}
                contentContainerStyle={{ paddingBottom: 6 }}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
              >
                {allowClear && value ? (
                  <TouchableOpacity
                    style={styles.clearRow}
                    onPress={() => {
                      onSelect({ label: '', value: '' });
                      handleClose();
                    }}
                  >
                    <Text style={styles.clearText}>{clearLabel}</Text>
                  </TouchableOpacity>
                ) : null}

                {loading ? (
                  <View style={styles.stateBox}>
                    <ActivityIndicator size="small" color={THEME.colors.purple600} />
                    <Text style={styles.stateText}>Loading options...</Text>
                  </View>
                ) : fetchError ? (
                  <View style={styles.stateBox}>
                    <Ionicons name="alert-circle-outline" size={24} color={THEME.colors.danger} />
                    <Text style={styles.stateErrorText}>{fetchError}</Text>
                    {onRetry ? (
                      <TouchableOpacity
                        style={styles.retryBtn}
                        onPress={() => {
                          onRetry();
                        }}
                      >
                        <Text style={styles.retryBtnText}>Retry</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : filteredOptions.length === 0 ? (
                  <View style={styles.stateBox}>
                    <Text style={styles.stateText}>{emptyText}</Text>
                  </View>
                ) : (
                  filteredOptions.map((opt) => {
                    const active = opt.value === value;
                    return (
                      <TouchableOpacity
                        key={`${opt.value}::${opt.label}`}
                        activeOpacity={0.75}
                        style={[styles.optionRow, active && styles.optionRowActive]}
                        onPress={() => {
                          onSelect(opt);
                          handleClose();
                        }}
                      >
                        <View style={{ flex: 1, minWidth: 0, paddingRight: 8 }}>
                          <Text
                            style={[styles.optionLabel, active && styles.optionLabelActive]}
                            numberOfLines={2}
                          >
                            {opt.label}
                          </Text>
                          {opt.subtitle ? (
                            <Text style={styles.optionSub} numberOfLines={1}>
                              {opt.subtitle}
                            </Text>
                          ) : null}
                        </View>
                        {active ? (
                          <Ionicons name="checkmark-circle" size={18} color="#C4B5FD" />
                        ) : null}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 14,
  },
  containerCompact: {
    marginBottom: 11,
  },
  label: {
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    marginBottom: 5,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  reqStar: {
    color: THEME.colors.danger,
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    backgroundColor: THEME.colors.surfaceAlt,
  },
  triggerError: {
    borderColor: THEME.colors.danger,
  },
  triggerTextWrap: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },
  valueText: {
    color: THEME.colors.textPrimary,
    fontWeight: '600',
  },
  placeholderText: {
    color: THEME.colors.textMuted,
  },
  errorText: {
    color: THEME.colors.danger,
    fontSize: THEME.fontSize.xs,
    marginTop: 4,
    fontWeight: '500',
  },
  inlineFetchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  retryLink: {
    color: '#A78BFA',
    fontSize: THEME.fontSize.xs,
    fontWeight: '700',
    marginTop: 4,
  },
  modalFlex: { flex: 1 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
  },
  sheet: {
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.borderRadius.lg,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    maxHeight: '78%',
    ...THEME.shadow.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sheetTitle: {
    flex: 1,
    fontSize: THEME.fontSize.md,
    fontWeight: '800',
    color: THEME.colors.textPrimary,
    paddingRight: 8,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: THEME.colors.surfaceAlt,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    borderRadius: THEME.borderRadius.md,
    paddingHorizontal: 10,
    minHeight: 40,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    color: THEME.colors.textPrimary,
    fontSize: 13,
    paddingVertical: 6,
  },
  listScroll: {
    maxHeight: 340,
  },
  clearRow: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: THEME.borderRadius.sm,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    marginBottom: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  clearText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FCA5A5',
    textAlign: 'center',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: THEME.borderRadius.md,
    borderWidth: 1,
    borderColor: THEME.colors.surfaceBorder,
    backgroundColor: THEME.colors.surfaceAlt,
    marginBottom: 8,
  },
  optionRowActive: {
    borderColor: THEME.colors.purple600,
    backgroundColor: THEME.colors.primaryLight,
  },
  optionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: THEME.colors.textPrimary,
  },
  optionLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  optionSub: {
    fontSize: 11,
    color: THEME.colors.textSecondary,
    marginTop: 2,
  },
  stateBox: {
    alignItems: 'center',
    paddingVertical: 24,
    gap: 8,
  },
  stateText: {
    fontSize: 13,
    color: THEME.colors.textSecondary,
    textAlign: 'center',
  },
  stateErrorText: {
    fontSize: 12,
    color: THEME.colors.danger,
    textAlign: 'center',
  },
  retryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: THEME.borderRadius.sm,
    backgroundColor: THEME.colors.primary,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
