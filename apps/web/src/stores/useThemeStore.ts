import { create } from 'zustand';

export type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeState {
  mode: ThemeMode;
  outdoorMode: boolean;
  leftHandMode: boolean;
  setMode: (mode: ThemeMode) => void;
  setOutdoorMode: (enabled: boolean) => void;
  setLeftHandMode: (enabled: boolean) => void;
  applyToDom: () => void;
}

function readStoredMode(): ThemeMode {
  try {
    const val = localStorage.getItem('sudsflow-theme');
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore
  }
  return 'system';
}

function readStoredBool(key: string): boolean {
  try {
    return localStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  mode: readStoredMode(),
  outdoorMode: readStoredBool('sudsflow-outdoor'),
  leftHandMode: readStoredBool('sudsflow-lefthand'),

  setMode: (mode) => {
    try {
      localStorage.setItem('sudsflow-theme', mode);
    } catch {
      // ignore
    }
    set({ mode });
    get().applyToDom();
  },

  setOutdoorMode: (outdoorMode) => {
    try {
      localStorage.setItem('sudsflow-outdoor', String(outdoorMode));
    } catch {
      // ignore
    }
    set({ outdoorMode });
    get().applyToDom();
  },

  setLeftHandMode: (leftHandMode) => {
    try {
      localStorage.setItem('sudsflow-lefthand', String(leftHandMode));
    } catch {
      // ignore
    }
    set({ leftHandMode });
  },

  applyToDom: () => {
    const { mode, outdoorMode } = get();
    const root = document.documentElement;
    if (outdoorMode) {
      root.setAttribute('data-theme', 'outdoor');
      root.classList.remove('dark');
      return;
    }
    const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = mode === 'dark' || (mode === 'system' && systemDark);
    root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    root.classList.toggle('dark', isDark);
  },
}));
