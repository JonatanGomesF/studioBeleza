import React, { useState } from 'react';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { MASTER_EMAIL } from '../services/subscriptionService';

interface AuthViewProps {
  onBackToShowcase: () => void;
  onDemoLogin?: (mode: 'studio' | 'master' | 'paywall') => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  onBackToShowcase,
  onDemoLogin,
}) => {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!isSupabaseConfigured || !supabase) {
      if (onDemoLogin) {
        onDemoLogin(
          email.trim().toLowerCase() === MASTER_EMAIL ? 'master' : 'studio'
        );
      }
      return;
    }

    setLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (mode === 'login') {
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) throw signInErr;
      } else {
        const cleanName = displayName.trim() || cleanEmail.split('@')[0];

        // Cria a conta já confirmada via /api/signup (sem exigir confirmação por e-mail)
        const apiRes = await fetch('/api/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: cleanEmail,
            password,
            displayName: cleanName,
          }),
        }).catch(() => null);

        if (apiRes && apiRes.ok) {
          const { error: loginAfterSignUpErr } =
            await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password,
            });
          if (loginAfterSignUpErr) throw loginAfterSignUpErr;
          return;
        }

        if (apiRes && apiRes.status >= 400 && apiRes.status < 500) {
          const payload = (await apiRes.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(payload.error || 'Erro ao criar conta.');
        }

        // Fallback direto pelo Supabase Auth caso /api/signup não esteja disponível localmente
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              display_name: cleanName,
            },
          },
        });
        if (signUpErr) throw signUpErr;

        if (!data.session) {
          const { error: autoLoginErr } =
            await supabase.auth.signInWithPassword({
              email: cleanEmail,
              password,
            });
          if (autoLoginErr) {
            setSuccessMessage(
              'Conta criada! Se o login não liberar automaticamente, desative "Confirm email" em Authentication → Providers → Email no Supabase.'
            );
            setMode('login');
          }
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao autenticar. Verifique seus dados.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col justify-center px-4 py-8 safe-top safe-bottom">
      <div className="mx-auto w-full max-w-md space-y-5">
        <button
          type="button"
          onClick={onBackToShowcase}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/85 border border-[#EADCD3] px-3.5 py-2 text-xs font-semibold text-[#6D4C3D] hover:bg-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para a Vitrine
        </button>

        <div className="rounded-[2rem] app-surface p-6 sm:p-7 space-y-6">
          <div className="text-center space-y-2">
            <img
              src="/logo-estudio-ramalho.jpg"
              alt="Estúdio Ramalho"
              className="mx-auto w-36 object-contain mix-blend-multiply"
            />
            <div>
              <h1 className="font-serif-elegant text-2xl font-semibold text-[#4A332A]">
                Área do Estúdio
              </h1>
              <p className="text-xs text-[#7E6053]">
                {mode === 'login'
                  ? 'Acesse o painel administrativo para gerenciar agenda e serviços'
                  : 'Crie sua conta e ganhe 3 dias de teste grátis imediatamente'}
              </p>
            </div>
          </div>

          {/* Toggle Login / Cadastro */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[#FAF3EE] p-1 border border-[#EADCD3]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === 'login'
                  ? 'bg-[#6D4C3D] text-white shadow-xs'
                  : 'text-[#6D4C3D] hover:text-[#4A332A]'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`rounded-xl py-2 text-xs font-bold transition ${
                mode === 'signup'
                  ? 'bg-[#6D4C3D] text-white shadow-xs'
                  : 'text-[#6D4C3D] hover:text-[#4A332A]'
              }`}
            >
              Criar Conta
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Nome
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#987C6F]" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Seu nome ou nome do estúdio"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] py-2.5 pl-10 pr-4 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#4A332A]">
                E-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#987C6F]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] py-2.5 pl-10 pr-4 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-semibold text-[#4A332A]">
                Senha
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#987C6F]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] py-2.5 pl-10 pr-10 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#987C6F] hover:text-[#6D4C3D]"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                {error}
              </p>
            )}

            {successMessage && (
              <p className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-700">
                {successMessage}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] py-3 text-sm font-bold text-white shadow-md shadow-[#6D4C3D]/20 hover:bg-[#4A332A] transition disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              <span>{mode === 'login' ? 'Entrar no Painel' : 'Criar Conta'}</span>
            </button>
          </form>

          {/* Modo Preview local quando variáveis do Supabase não foram configuradas */}
          {!isSupabaseConfigured && onDemoLogin && (
            <div className="border-t border-[#EFE3DB] pt-4 space-y-2.5">
              <p className="text-center text-[11px] font-semibold uppercase tracking-wider text-[#987C6F]">
                Modo Preview Local (sem .env Supabase)
              </p>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => onDemoLogin('master')}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-amber-50 border border-amber-200 py-2.5 text-xs font-bold text-amber-900 hover:bg-amber-100 transition"
                >
                  <Shield className="h-3.5 w-3.5 text-amber-600" />
                  Entrar como Master ({MASTER_EMAIL})
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onDemoLogin('studio')}
                    className="rounded-2xl bg-[#FAF3EE] border border-[#EADCD3] py-2 text-xs font-semibold text-[#6D4C3D] hover:bg-[#F3E5DC] transition"
                  >
                    Demo Estúdio (Ativo)
                  </button>
                  <button
                    type="button"
                    onClick={() => onDemoLogin('paywall')}
                    className="rounded-2xl bg-[#FAF3EE] border border-[#EADCD3] py-2 text-xs font-semibold text-[#6D4C3D] hover:bg-[#F3E5DC] transition"
                  >
                    Ver Tela Paywall Pix
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
