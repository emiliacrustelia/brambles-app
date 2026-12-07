import Constants from 'expo-constants';

export function appVersion(): string {
  return Constants.expoConfig?.version ?? '0.0.0';
}
