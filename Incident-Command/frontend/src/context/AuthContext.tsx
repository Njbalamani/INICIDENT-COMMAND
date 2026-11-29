import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { clearSession, getAccessToken, getOrgSlug, readStoredOrganization, readStoredUser, setSession, apiGet, apiPost } from '../lib/api';
import type { Organization, User } from '../lib/types';

type LoginInput = {
  username: string;
  password: string;
  organization_slug: string;
};

type RegisterInput = LoginInput & {
  email: string;
  first_name: string;
  last_name: string;
  organization_name: string;
};

type AuthContextValue = {
  token: string | null;
  user: User | null;
  organization: Organization | null;
  slug: string | null;
  loading: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [organization, setOrganization] = useState<Organization | null>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const hydrate = useCallback(() => {
    setToken(getAccessToken());
    setSlug(getOrgSlug());
    setUser((readStoredUser() as User | null) || null);
    setOrganization((readStoredOrganization() as Organization | null) || null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const me = await apiGet<User>('/api/auth/me/');
    setSession({ user: me });
    setUser(me);
    try {
      const org = await apiGet<Organization>('/api/organizations/current/');
      setSession({ organization: org });
      setOrganization(org);
    } catch {
      const stored = readStoredOrganization() as Organization | null;
      setOrganization(stored);
    }
  }, []);

  useEffect(() => {
    hydrate();
    const onChanged = () => hydrate();
    window.addEventListener('auth:changed', onChanged);
    if (getAccessToken()) {
      refreshProfile()
        .catch(() => undefined)
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
    return () => window.removeEventListener('auth:changed', onChanged);
  }, [hydrate, refreshProfile]);

  const login = useCallback(async (input: LoginInput) => {
    setSession({ slug: input.organization_slug });
    const tokens = await apiPost<{ access: string; refresh?: string }>('/api/auth/token/', {
      username: input.username,
      password: input.password
    });
    if (!tokens.access) throw new Error('Login response did not include an access token');
    setSession({ access: tokens.access, refresh: tokens.refresh, slug: input.organization_slug });
    setToken(tokens.access);
    setSlug(input.organization_slug);
    setLoading(true);
    try {
      await refreshProfile();
    } catch {
      hydrate();
    } finally {
      setLoading(false);
    }
  }, [hydrate, refreshProfile]);

  const register = useCallback(async (input: RegisterInput) => {
    setSession({ slug: input.organization_slug });
    await apiPost('/api/auth/register/', {
      username: input.username,
      password: input.password,
      email: input.email,
      first_name: input.first_name,
      last_name: input.last_name,
      organization_name: input.organization_name,
      organization_slug: input.organization_slug
    });
    await login({
      username: input.username,
      password: input.password,
      organization_slug: input.organization_slug
    });
  }, [login]);

  const logout = useCallback(() => {
    clearSession();
    setToken(null);
    setUser(null);
    setOrganization(null);
    setSlug(null);
  }, []);

  return (
    <AuthContext.Provider value={{ token, user, organization, slug, loading, login, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
