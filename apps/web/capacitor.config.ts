import type { CapacitorConfig } from '@capacitor/cli';

const isDev = process.env.VITE_APP_ENV === 'development';

const config: CapacitorConfig = {
  appId: 'in.sudsflow.app',
  appName: 'SudsFlow',
  webDir: 'dist',
  backgroundColor: '#04101D',
  server: {
    androidScheme: 'https',
    ...(isDev ? { cleartext: true } : {}),
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#04101D',
      showSpinner: false,
      androidScaleType: 'CENTER_CROP',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#061A2E',
    },
  },
  android: {
    allowMixedContent: isDev,
    captureInput: true,
    webContentsDebuggingEnabled: isDev,
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    scrollEnabled: true,
  },
};

export default config;
