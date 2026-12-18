import Constants from 'expo-constants';
import { Platform } from 'react-native';

const FALLBACK_LAN_HOST = '192.168.1.11';

const resolveDevHostFromExpo = (): string | null => {
  try {
    const expoConfigHost = Constants.expoConfig?.hostUri;
    const manifestDebuggerHost = (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost;
    const rawHostUri = expoConfigHost || manifestDebuggerHost;
    if (!rawHostUri || typeof rawHostUri !== 'string') return null;

    // Strip protocol and port (e.g. "192.168.1.11:8081" or "127.0.0.1:8081")
    const withoutScheme = rawHostUri.replace(/^[a-z]+:\/\//i, '');
    const host = withoutScheme.split(':')[0]?.trim();
    if (!host) return null;
    return host;
  } catch {
    return null;
  }
};

const getBaseUrl = (): string => {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '');
  }

  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:5000`;
    }
    return 'http://localhost:5000';
  }

  const detectedHost = resolveDevHostFromExpo();
  if (detectedHost) {
    return `http://${detectedHost}:5000`;
  }

  return `http://${FALLBACK_LAN_HOST}:5000`;
};

export const API_CONFIG = {
  BASE_URL: getBaseUrl(),
  TIMEOUT_MS: 20000,
  HEADERS: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
};
