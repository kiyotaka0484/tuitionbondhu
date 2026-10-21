import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { api, setTenantSlug, tenantSlug } from "../lib/api";
import type { GuardianProfile, Membership, TutorProfile, User } from "../lib/types";

type AuthState = {
  user: User | null;
  memberships: Membership[];
  tutorProfile: TutorProfile | null;
  guardianProfile: GuardianProfile | null;
  isPlatformAdmin: boolean;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: Record<string, unknown>) => Promise<User>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  activeTenantSlug: string | null;
  setActiveTenant: (slug: string) => void;
};

const AuthContext = createContext<AuthState | null>(null);

/**
 * The session cookie is `HttpOnly`, so the browser cannot read it. The CSRF
 * cookie is written at the same time with the same lifetime and is cleared
 * at the same time, so its absence means there is no session and the session
 * lookup can be skipped. That keeps an anonymous visit free of a failing
 * request and of the warning it would write in the server log.
 */
function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return true;
  return document.cookie.split("; ").some((row) => row.trim().startsWith("tb_csrf="));
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [tutorProfile, setTutorProfile] = useState<TutorProfile | null>(null);
  const [guardianProfile, setGuardianProfile] = useState<GuardianProfile | null>(null);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [activeTenantSlug, setActiveTenantSlug] = useState<string | null>(() => tenantSlug());

  const refresh = useCallback(async () => {
    if (!hasSessionCookie()) {
      setUser(null);
      setMemberships([]);
      setTutorProfile(null);
      setGuardianProfile(null);
      setIsPlatformAdmin(false);
      setLoading(false);
      return;
    }
    try {
      const data = await api.get<{
        user: User;
        memberships: Membership[];
        tutorProfile: TutorProfile | null;
        guardianProfile: GuardianProfile | null;
        isPlatformAdmin: boolean;
      }>("/auth/me");
      setUser(data.user);
      setMemberships(data.memberships ?? []);
      setTutorProfile(data.tutorProfile ?? null);
      setGuardianProfile(data.guardianProfile ?? null);
      setIsPlatformAdmin(Boolean(data.isPlatformAdmin));
      if (!activeTenantSlug && data.memberships?.length) {
        const first = data.memberships[0].tenant.slug;
        setActiveTenantSlug(first);
        setTenantSlug(first);
      }
    } catch {
      setUser(null);
      setMemberships([]);
      setTutorProfile(null);
      setGuardianProfile(null);
      setIsPlatformAdmin(false);
    } finally {
      setLoading(false);
    }
  }, [activeTenantSlug]);

  useEffect(() => {
    void refresh();
    // The session is read once on mount; subsequent changes go through the
    // login and logout actions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await api.post<{ user: User }>("/auth/login", { email, password });
      setUser(result.user);
      await refresh();
      return result.user;
    },
    [refresh],
  );

  const register = useCallback(
    async (payload: Record<string, unknown>) => {
      const result = await api.post<{ user: User }>("/auth/register", payload);
      setUser(result.user);
      await refresh();
      return result.user;
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
      setMemberships([]);
      setTutorProfile(null);
      setGuardianProfile(null);
      setIsPlatformAdmin(false);
    }
  }, []);

  const setActiveTenant = useCallback((slug: string) => {
    setActiveTenantSlug(slug);
    setTenantSlug(slug);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      memberships,
      tutorProfile,
      guardianProfile,
      isPlatformAdmin,
      loading,
      login,
      register,
      logout,
      refresh,
      activeTenantSlug,
      setActiveTenant,
    }),
    [
      user,
      memberships,
      tutorProfile,
      guardianProfile,
      isPlatformAdmin,
      loading,
      login,
      register,
      logout,
      refresh,
      activeTenantSlug,
      setActiveTenant,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside an AuthProvider.");
  return context;
}

/** The membership of the currently selected agency, when the user has one. */
export function useActiveMembership(): Membership | null {
  const { memberships, activeTenantSlug } = useAuth();
  return memberships.find((membership) => membership.tenant.slug === activeTenantSlug) ?? null;
}
