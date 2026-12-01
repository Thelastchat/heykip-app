import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

import { startPurchases, stopPurchases } from './purchases';
import { loadCustom } from './customCats';
import { avatarSrc } from '@/lib/photos';
import { clearAllChats } from '@/lib/kipChat';
import { clearPhoneReminders } from '@/lib/reminders';
import { supabase } from './supabase';

import type { BankTransfer } from '@/lib/bankTransfer';

export type Profile = {
  id: string;
  display_name: string | null;
  avatar_url: string | null;
  onboarded: boolean;
  plan: Plan;
  split_when_paid: boolean; // Plus: Kip moves the saving on payday
  safety_saved: number; // what's in the safety net pot
  ai_consent_at: string | null; // when they tapped Allow on "Before Kip reads for you"
  ai_off: boolean; // Privacy & data → Kip's AI turned off
  trial_ends_at?: string | null; // when the free trial ends (already loaded with the profile)
  /** The payday transfer they set up in their own bank (see lib/bankTransfer.ts). */
  bank_transfer?: BankTransfer | null;
};

type AuthState = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      loadCustom(undefined);
      return;
    }
    // Their own categories first, so no screen ever meets a category it can't name.
    await loadCustom(s.user.id);
    // The profiles row is created by a database trigger on sign-up (see the migration).
    const { data } = await supabase
      .from('profiles')
      .select('id, display_name, avatar_url, onboarded, plan, trial_ends_at, plan_until, split_when_paid, ai_consent_at, ai_off, safety_saved, bank_transfer')
      .eq('id', s.user.id)
      .maybeSingle();
    // The photo is private: what the app shows is a short-lived signed link, never the stored address.
    const avatar = data?.avatar_url ? await avatarSrc(data.avatar_url) : null;
    setProfile(data ? ({ ...data, avatar_url: avatar, plan: planNow(data.plan, data.trial_ends_at, data.plan_until) } as Profile) : null);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      let s = data.session;
      // A session saved on the phone can belong to an account that was deleted: check it with the server.
      if (s) {
        const { error } = await supabase.auth.getUser();
        if (error && error.status && error.status >= 400 && error.status < 500) {
          await supabase.auth.signOut({ scope: 'local' });
          s = null;
        }
      }
      setSession(s);
      if (s) startPurchases(s.user.id);
      await loadProfile(s);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      // Purchases follow the HeyKip account, so a Plus bought here is this person's on every phone.
      if (s) startPurchases(s.user.id);
      // Signed out or account deleted: no chat with Kip, and no reminder with their bills, stays on the phone.
      else (stopPurchases(), clearAllChats(), clearPhoneReminders());
      loadProfile(s);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadProfile]);

  const value: AuthState = {
    session,
    profile,
    loading,
    refreshProfile: () => loadProfile(session),
    signOut: async () => {
      await clearAllChats();
      await supabase.auth.signOut();
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export type Plan = 'free' | 'trial' | 'yearly' | 'monthly' | 'student';

/** The plan as it is right now: a trial whose week is over is Free (the server's is_plus() decides the same way). */
export function planNow(plan: Plan | null | undefined, trialEndsAt: string | null | undefined, planUntil?: string | null): Plan {
  if (plan === 'trial') return trialEndsAt && new Date(trialEndsAt).getTime() > Date.now() ? 'trial' : 'free';
  // A paid plan runs to the end of the period Apple charged for (plus a day's grace, like the server's is_plus).
  if (plan && plan !== 'free' && planUntil && new Date(planUntil).getTime() + 86_400_000 <= Date.now()) return 'free';
  return plan ?? 'free';
}
