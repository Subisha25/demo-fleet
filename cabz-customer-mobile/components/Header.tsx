import React, { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CabzLogo } from '@/components/CabzLogo';
import { THEME } from '@/constants/theme';
import { useResponsive } from '@/utils/responsive';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  showLogo?: boolean;
  rightElement?: ReactNode;
}

export const Header: React.FC<HeaderProps> = ({
  title = 'CABZ',
  subtitle = 'Smart Fleet Mobility',
  showLogo = true,
  rightElement,
}) => {
  const { isSmallPhone, scaleFont } = useResponsive();
  return (
    <View style={[styles.container, isSmallPhone && styles.containerCompact]}>
      <View style={styles.leftBlock}>
        {showLogo ? <CabzLogo size="sm" /> : null}
        <View style={styles.textContainer}>
          <Text
            style={[styles.title, { fontSize: scaleFont(17, 15) }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {title}
          </Text>
          {subtitle ? (
            <Text
              style={[styles.subtitle, { fontSize: scaleFont(11, 11) }]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      {rightElement ? <View style={styles.right}>{rightElement}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginBottom: 4,
    gap: 8,
  },
  containerCompact: {
    paddingVertical: 4,
    marginBottom: 2,
    gap: 6,
  },
  leftBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontWeight: '800',
    color: THEME.colors.textPrimary,
  },
  subtitle: {
    color: THEME.colors.textMuted,
    marginTop: 1,
  },
  right: {
    flexShrink: 0,
  },
});
