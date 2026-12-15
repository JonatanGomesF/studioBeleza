import React, { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import { AuthView } from './components/AuthView';
import { PaywallPixScreen } from './components/PaywallPixScreen';
import { ShowcaseView } from './components/ShowcaseView';
import { StudioAdminPanel } from './components/StudioAdminPanel';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import {
  MASTER_EMAIL,
  fetchUserAccessStatus,
  type AccessEvaluation,
} from './services/subscriptionService';

type AppRoute = 'showcase' | 'studio';

interface DemoSession {
  email: string;
  mode: 'studio' | 'master' | 'paywall';
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<AppRoute>('showcase');
  const [session, setSession] = useState<Session | null>(null);
  const [demoSession, setDemoSession] = useState<DemoSession | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);

  const [access, setAccess] = useState<AccessEvaluation | null>(null);
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [forcePaywall, setForcePaywall] = useState(false);

  // Supabase Auth listener
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthReady(true);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!mounted) return;
        setSession(nextSession);
        if (!nextSession) {
          setAccess(null);
          setForcePaywall(false);
        }
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const refreshAccess = useCallback(async () => {
    if (demoSession) {
      if (demoSession.mode === 'master') {
        setAccess({
          hasAccess: true,
          isMaster: true,
          status: 'active',
          trialRemainingLabel: null,
          subscription: null,
        });
      } else if (demoSession.mode === 'paywall') {
        setAccess({
          hasAccess: false,
          isMaster: false,
          status: 'expired',
          trialRemainingLabel: null,
          subscription: null,
        });
      } else {
        setAccess({
          hasAccess: true,
          isMaster: false,
          status: 'trial',
          trialRemainingLabel: '3d 0h',
          subscription: null,
        });
      }
      return;
    }

    if (!session?.user) {
      setAccess(null);
      return;
    }

    setLoadingAccess(true);
    setAccessError(null);
    try {
      const evaluation = await fetchUserAccessStatus(
        session.user.id,
        session.user.email
      );
      setAccess(evaluation);
    } catch (err) {
      setAccessError(
        err instanceof Error
          ? err.message
          : 'Erro ao validar acesso da assinatura.'
      );
    } finally {
      setLoadingAccess(false);
    }
  }, [session, demoSession]);

  useEffect(() => {
    refreshAccess();
  }, [refreshAccess]);

  const handleSignOut = async () => {
    setDemoSession(null);
    setForcePaywall(false);
    setAccess(null);
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut({ scope: 'local' });
    }
    setRoute('showcase');
  };

  const handleDemoLogin = (mode: 'studio' | 'master' | 'paywall') => {
    setDemoSession({
      email:
        mode === 'master'
          ? MASTER_EMAIL
          : mode === 'paywall'
          ? 'teste.expirado@estudioramalho.com.br'
          : 'dona@estudioramalho.com.br',
      mode,
    });
    setForcePaywall(false);
  };

  const isAuthenticated = Boolean(session?.user || demoSession);

  // 1. Public Showcase
  if (route === 'showcase') {
    return (
      <ShowcaseView
        isAuthenticated={isAuthenticated}
        onOpenStudioArea={() => setRoute('studio')}
      />
    );
  }

  // 2. Waiting for Supabase auth hydration
  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 text-[#6D4C3D]">
        <Loader2 className="h-7 w-7 animate-spin text-[#8C5E4A]" />
        <p className="text-xs font-medium">Verificando sessão...</p>
      </div>
    );
  }

  // 3. Not logged in -> Auth screen
  if (!isAuthenticated) {
    return (
      <AuthView
        onBackToShowcase={() => setRoute('showcase')}
        onDemoLogin={handleDemoLogin}
      />
    );
  }

  // 4. Checking subscription/trial status
  if (loadingAccess || !access) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center gap-3 px-4 text-center text-[#6D4C3D]">
        <Loader2 className="h-7 w-7 animate-spin text-[#8C5E4A]" />
        <p className="text-xs font-medium">
          {accessError || 'Verificando status da assinatura...'}
        </p>
        {accessError && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={refreshAccess}
              className="rounded-xl bg-[#6D4C3D] px-4 py-2 text-xs font-bold text-white"
            >
              Tentar novamente
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="rounded-xl app-pill px-4 py-2 text-xs font-bold text-[#6D4C3D]"
            >
              Sair
            </button>
          </div>
        )}
      </div>
    );
  }

  const activeEmail = session?.user?.email || demoSession?.email || '';
  const activeToken = session?.access_token || '';

  // 5. Blocked or user explicitly opened Pix checkout -> PaywallPixScreen
  if (!access.hasAccess || forcePaywall) {
    return (
      <PaywallPixScreen
        accessToken={activeToken}
        userEmail={activeEmail}
        subscription={access.subscription}
        canReturnToTrial={access.hasAccess && access.status === 'trial'}
        onReturnToTrial={() => setForcePaywall(false)}
        onPaymentConfirmed={async () => {
          setForcePaywall(false);
          if (demoSession) {
            setDemoSession({ ...demoSession, mode: 'studio' });
          } else {
            await refreshAccess();
          }
        }}
        onSignOut={handleSignOut}
        onBackToShowcase={() => setRoute('showcase')}
      />
    );
  }

  // 6. Authorized Studio Admin Panel (with Master tab when isMaster === true)
  return (
    <StudioAdminPanel
      accessToken={activeToken}
      userEmail={activeEmail}
      access={access}
      onOpenShowcase={() => setRoute('showcase')}
      onOpenPaywall={() => setForcePaywall(true)}
      onSignOut={handleSignOut}
    />
  );
};

export default App;
