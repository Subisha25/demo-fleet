import { useMemo } from 'react';
import { Dimensions, PixelRatio, Platform, useWindowDimensions } from 'react-native';

export interface ResponsiveMetrics {
  width: number;
  height: number;
  isSmallPhone: boolean;
  isNarrowPhone: boolean;
  isCompactHeight: boolean;
  isLargeScreen: boolean;
  pagePad: number;
  cardPad: number;
  gap: number;
  inputHeight: number;
  buttonHeight: number;
  maxContentWidth: number;
  scaleFont: (baseSize: number, minSize?: number) => number;
  twoColShouldStack: boolean;
}

export function computeResponsiveMetrics(width: number, height: number): ResponsiveMetrics {
  const isNarrowPhone = width < 345;
  const isSmallPhone = width <= 370; // Covers Itel P40 (~360dp) and compact 320-370dp Android screens
  const isCompactHeight = height <= 720;
  const isLargeScreen = width >= 600;

  const pagePad = isNarrowPhone ? 10 : isSmallPhone ? 12 : isLargeScreen ? 22 : 16;
  const cardPad = isNarrowPhone ? 11 : isSmallPhone ? 13 : 16;
  const gap = isSmallPhone ? 8 : 10;
  const inputHeight = isSmallPhone ? 44 : 46;
  const buttonHeight = isSmallPhone ? 44 : 46;
  const maxContentWidth = isLargeScreen ? 560 : width;

  const factor = isNarrowPhone ? 0.9 : isSmallPhone ? 0.94 : isLargeScreen ? 1.04 : 1;
  const scaleFont = (baseSize: number, minSize = 11) => {
    const scaled = Math.round(PixelRatio.roundToNearestPixel(baseSize * factor));
    return Math.max(minSize, scaled);
  };

  return {
    width,
    height,
    isSmallPhone,
    isNarrowPhone,
    isCompactHeight,
    isLargeScreen,
    pagePad,
    cardPad,
    gap,
    inputHeight,
    buttonHeight,
    maxContentWidth,
    scaleFont,
    twoColShouldStack: width < 350,
  };
}

export function useResponsive(): ResponsiveMetrics {
  const { width, height } = useWindowDimensions();
  return useMemo(() => computeResponsiveMetrics(width, height), [width, height]);
}

export function getInitialCompactMetrics(): ResponsiveMetrics {
  const { width, height } = Dimensions.get('window');
  return computeResponsiveMetrics(width, height);
}

export const KEYBOARD_BEHAVIOR: 'padding' | 'height' =
  Platform.OS === 'ios' ? 'padding' : 'height';
