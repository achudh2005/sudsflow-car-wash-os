import { create } from 'zustand';
import type { RoleSlug } from '@sudsflow/shared';

export interface AuthUser {
  id: string;
  branchId: string;
  fullName: string;
  email: string | null;
  phone: string;
  roleSlug: RoleSlug;
  mustChangePassword: boolean;
  totpEnabled: boolean;
  permissions: string[];
}

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  initialized: boolean;
  setSession: (accessToken: string, user: AuthUser) => void;
  clearSession: () => void;
  refreshSession: () => Promise<boolean>;
  hasPermission: (perm: string) => boolean;
}

const API_BASE = import.meta.env.VITE_API_URL || '';

export const useAuthStore = create<AuthState>((set, get) => ({
  accessToken: null,
  user: null,
  initialized: false,

  setSession: (accessToken, user) => set({ accessToken, user, initialized: true }),

  clearSession: () => set({ accessToken: null, user: null, initialized: true }),

  refreshSession: async () => {
    try {
      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        set({ accessToken: null, user: null, initialized: true });
        return false;
      }
      const json = await res.json();
      if (json?.success && json.data) {
        set({
          accessToken: json.data.accessToken,
          user: json.data.user,
          initialized: true,
        });
        return true;
      }
      set({ accessToken: null, user: null, initialized: true });
      return false;
    } catch {
      set({ accessToken: null, user: null, initialized: true });
      return false;
    }
  },

  hasPermission: (perm: string) => {
    const u = get().user;
    if (!u) return false;
    if (u.roleSlug === 'owner') return true;
    return u.permissions.includes(perm);
  },
}));
