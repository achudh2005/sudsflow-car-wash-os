import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { Filesystem, Directory, Encoding } from '@capacitor/filesystem';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Network } from '@capacitor/network';
import { Preferences } from '@capacitor/preferences';
import { PushNotifications } from '@capacitor/push-notifications';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function getNativePlatform(): string {
  return Capacitor.getPlatform();
}

export async function initNativeShell(handlers: {
  onResume?: () => void;
  onDeepLink?: (path: string) => void;
  onNetworkOnline?: () => void;
  onPushToken?: (token: string) => void;
}): Promise<() => void> {
  if (!isNativeApp()) {
    return () => {};
  }

  try {
    await StatusBar.setStyle({ style: Style.Dark });
    if (getNativePlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: '#061A2E' });
    }
    await SplashScreen.hide();
  } catch {
    // ignore on unsupported environments
  }

  const backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack && window.history.length > 1) {
      window.history.back();
    } else {
      void CapApp.minimizeApp();
    }
  });

  const stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) {
      handlers.onResume?.();
    }
  });

  const urlHandle = await CapApp.addListener('appUrlOpen', ({ url }) => {
    try {
      const parsed = new URL(url);
      if (parsed.pathname) {
        handlers.onDeepLink?.(`${parsed.pathname}${parsed.search}`);
      }
    } catch {
      // ignore invalid URL
    }
  });

  const netHandle = await Network.addListener('networkStatusChange', (status) => {
    if (status.connected) {
      handlers.onNetworkOnline?.();
    }
  });

  if (handlers.onPushToken) {
    try {
      const perm = await PushNotifications.checkPermissions();
      if (perm.receive === 'prompt') {
        await PushNotifications.requestPermissions();
      }
      const after = await PushNotifications.checkPermissions();
      if (after.receive === 'granted') {
        await PushNotifications.register();
        await PushNotifications.addListener('registration', (token) => {
          handlers.onPushToken?.(token.value);
        });
      }
    } catch {
      // ignore push registration failures if FCM/APNs not yet configured
    }
  }

  return () => {
    void backHandle.remove();
    void stateHandle.remove();
    void urlHandle.remove();
    void netHandle.remove();
  };
}

export async function triggerHapticImpact(): Promise<void> {
  if (isNativeApp()) {
    try {
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    } catch {
      // fallback
    }
  }
  if (typeof navigator !== 'undefined' && navigator.vibrate) {
    navigator.vibrate(40);
  }
}

export async function captureVehiclePhotoDataUrl(): Promise<string | null> {
  if (!isNativeApp()) return null;
  const photo = await Camera.getPhoto({
    quality: 80,
    width: 1600,
    allowEditing: false,
    resultType: CameraResultType.DataUrl,
    source: CameraSource.Prompt,
  });
  return photo.dataUrl ?? null;
}

export async function shareOrDownloadTextFile(params: {
  filename: string;
  content: string;
  mimeType: string;
  title?: string;
}): Promise<void> {
  if (isNativeApp()) {
    const res = await Filesystem.writeFile({
      path: params.filename,
      data: params.content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({
      title: params.title ?? params.filename,
      url: res.uri,
      dialogTitle: params.title ?? 'Share Report',
    });
    return;
  }

  const blob = new Blob([params.content], { type: params.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = params.filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function saveNativePreference(key: string, value: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await Preferences.set({ key, value });
  } catch {
    // ignore
  }
}

export async function loadNativePreference(key: string): Promise<string | null> {
  if (!isNativeApp()) return null;
  try {
    const { value } = await Preferences.get({ key });
    return value;
  } catch {
    return null;
  }
}
