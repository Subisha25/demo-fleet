import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const googleMapsApiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();

  return {
    ...config,
    name: config.name || 'cabz-customer-mobile',
    slug: config.slug || 'cabz-customer-mobile',
    ios: {
      ...config.ios,
      ...(googleMapsApiKey
        ? {
            config: {
              ...config.ios?.config,
              googleMapsApiKey,
            },
          }
        : {}),
    },
    android: {
      ...config.android,
      ...(googleMapsApiKey
        ? {
            config: {
              ...config.android?.config,
              googleMaps: {
                ...config.android?.config?.googleMaps,
                apiKey: googleMapsApiKey,
              },
            },
          }
        : {}),
    },
  };
};
