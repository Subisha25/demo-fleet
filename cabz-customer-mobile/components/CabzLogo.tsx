import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface CabzLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showTagline?: boolean;
}

export const CabzLogo: React.FC<CabzLogoProps> = ({
  size = 'md',
  showTagline = false,
}) => {
  const { isSmallPhone } = useResponsive();
  const dimensions =
    size === 'lg'
      ? isSmallPhone
        ? { width: 104, height: 34 }
        : { width: 116, height: 38 }
      : size === 'sm'
      ? isSmallPhone
        ? { width: 62, height: 22 }
        : { width: 70, height: 24 }
      : { width: 92, height: 30 };

  return (
    <View style={styles.wrapper}>
      <View style={[styles.badgeFrame, size === 'sm' && styles.badgeFrameSm]}>
        <Image
          source={require('@/assets/images/cabz_logo_transparent.png')}
          style={[styles.image, dimensions]}
          resizeMode="contain"
          accessibilityLabel="CABZ Smart Fleet Mobility"
        />
      </View>
      {showTagline ? (
        <Text style={styles.tagline}>Smart Fleet Mobility</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  badgeFrame: {
    backgroundColor: '#F5F3FF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#7C3AED',
  },
  badgeFrameSm: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 9,
  },
  image: {
    borderRadius: 4,
  },
  tagline: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '700',
    color: THEME.colors.textSecondary,
    letterSpacing: 0.5,
  },
});
