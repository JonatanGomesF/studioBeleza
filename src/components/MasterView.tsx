import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Gift,
  Loader2,
  RefreshCw,
  Search,
  Shield,
  Users,
} from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { MASTER_EMAIL } from '../services/subscriptionService';
import { formatDateBR } from '../utils/format';

export interface MasterUserRecord {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
  is_master: boolean;
  status: 'active' | 'trial' | 'expired';
  trial_ends_at: string | null;
  paid_at: string | null;
  subscription_expires_at?: string | null;
  amount_paid: number | null;
}

interface MasterViewProps {
  accessToken: string;
}

const DEMO_USERS: MasterUserRecord[] = [
  {
    user_id: 'master-1',
    email: MASTER_EMAIL,
    display_name: 'Jonatan (Master)',
    created_at: new Date(Date.now() - 30 * 86400_000).toISOString(),
    is_master: true,
    status: 'active',
    trial_ends_at: null,
    paid_at: null,
    subscription_expires_at: null,
    amount_paid: null,
  },
  {
    user_id: 'studio-1',
    email: 'contato@estudioramalho.com.br',
    display_name: 'Dona do Estúdio Ramalho',
    created_at: new Date(Date.now() - 10 * 86400_000).toISOString(),
    is_master: false,
    status: 'active',
    trial_ends_at: null,
    paid_at: new Date(Date.now() - 5 * 86400_000).toISOString(),
    subscription_expires_at: new Date(Date.now() + 25 * 86400_000).toISOString(),
    amount_paid: 51,
  },
  {
    user_id: 'studio-2',
    email: 'lash.teste@gmail.com',
    display_name: 'Studio Parceiro (Teste)',
    created_at: new Date(Date.now() - 2 * 86400_000).toISOString(),
    is_master: false,
    status: 'trial',
    trial_ends_at: new Date(Date.now() + 5 * 86400_000).toISOString(),
    paid_at: null,
    subscription_expires_at: null,
    amount_paid: null,
  },
  {
    user_id: 'studio-3',
    email: 'novo.cadastro@gmail.com',
    display_name: 'Novo Cadastro',
    created_at: new Date(Date.now() - 86400_000).toISOString(),
    is_master: false,
    status: 'expired',
    trial_ends_at: null,
    paid_at: null,
    subscription_expires_at: null,
    amount_paid: null,
  },
];

export const MasterView: React.FC<MasterViewProps> = ({ accessToken }) => {
  const [users, setUsers] = useState<MasterUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [trialDays, setTrialDays] = useState('3');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const getFreshToken = useCallback(async () => {
    if (isSupabaseConfigured && supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) return data.session.access_token;
    }
    return accessToken;
  }, [accessToken]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    if (!isSupabaseConfigured || !accessToken) {
      setUsers((prev) => (prev.length > 0 ? prev : DEMO_USERS));
      setLoading(false);
      return;
    }

    try {
      const token = await getFreshToken();
      const res = await fetch('/api/admin-subscriptions', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        users?: MasterUserRecord[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(
          data.error || `Erro ao carregar usuários (${res.status}).`
        );
      }
      setUsers(data.users || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao consultar Painel Master.'
      );
    } finally {
      setLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const runAction = async (
    action: 'grant_trial' | 'activate' | 'revoke',
    email: string,
    days = 3
  ) => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe o e-mail cadastrado do usuário.');
      return;
    }
    setBusyKey(`${action}:${cleanEmail}`);
    setError(null);
    setFeedback(null);

    if (!isSupabaseConfigured || !accessToken) {
      const now = Date.now();
      setUsers((prev) =>
        prev.map((u) => {
          if (u.email.toLowerCase() !== cleanEmail) return u;
          if (action === 'grant_trial') {
            return {
              ...u,
              status: 'trial',
              trial_ends_at: new Date(now + days * 86400_000).toISOString(),
              subscription_expires_at: null,
            };
          }
          if (action === 'activate') {
            return {
              ...u,
              status: 'active',
              paid_at: new Date(now).toISOString(),
              subscription_expires_at: new Date(
                now + 30 * 86400_000
              ).toISOString(),
              amount_paid: 51,
            };
          }
          return {
            ...u,
            status: 'expired',
            trial_ends_at: null,
            subscription_expires_at: null,
          };
        })
      );
      if (action === 'grant_trial') {
        setFeedback(
          `[Demo] Teste gratuito de ${days} dia(s) liberado para ${cleanEmail}!`
        );
        setEmailInput('');
      } else if (action === 'activate') {
        setFeedback(`[Demo] Acesso liberado por 30 dias para ${cleanEmail}!`);
      } else {
        setFeedback(`[Demo] Acesso bloqueado para ${cleanEmail}.`);
      }
      setBusyKey(null);
      return;
    }

    try {
      const token = await getFreshToken();
      const res = await fetch('/api/admin-subscriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action, email: cleanEmail, days }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Falha ao atualizar acesso.');
      }

      if (action === 'grant_trial') {
        setFeedback(
          `Teste gratuito de ${days} dia(s) liberado para ${cleanEmail}!`
        );
        setEmailInput('');
      } else if (action === 'activate') {
        setFeedback(`Acesso liberado por 30 dias para ${cleanEmail}!`);
      } else {
        setFeedback(`Acesso bloqueado para ${cleanEmail}.`);
      }
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao executar ação.');
    } finally {
      setBusyKey(null);
    }
  };

  const stats = useMemo(() => {
    const nonMaster = users.filter((u) => !u.is_master);
    const active = nonMaster.filter(
      (u) =>
        u.status === 'active' &&
        (!u.subscription_expires_at ||
          Date.parse(u.subscription_expires_at) > Date.now())
    ).length;
    const trial = nonMaster.filter(
      (u) =>
        u.status === 'trial' &&
        u.trial_ends_at &&
        Date.parse(u.trial_ends_at) > Date.now()
    ).length;
    const expired = Math.max(0, nonMaster.length - active - trial);
    return { total: nonMaster.length, active, trial, expired };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        u.display_name.toLowerCase().includes(q)
    );
  }, [users, search]);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-amber-600 shrink-0" />
            <h1 className="font-serif-elegant text-2xl font-semibold tracking-tight text-[#4A332A] truncate">
              Painel Master
            </h1>
          </div>
          <p className="text-xs text-[#7E6053]">
            Libere testes gratuitos por e-mail cadastrado e gerencie assinaturas
            Pix
          </p>
        </div>

        <button
          type="button"
          onClick={loadUsers}
          disabled={loading}
          aria-label="Atualizar lista"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl app-surface text-[#6D4C3D] hover:text-[#4A332A] transition"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Resumo (4 colunas) */}
      <section className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-2xl app-surface p-3 text-center">
          <p className="text-[11px] font-semibold text-[#987C6F]">Usuários</p>
          <p className="mt-0.5 text-xl font-black tabular-nums text-[#4A332A]">
            {stats.total}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-3 text-center">
          <p className="text-[11px] font-semibold text-emerald-700">Pagos</p>
          <p className="mt-0.5 text-xl font-black tabular-nums text-emerald-700">
            {stats.active}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-3 text-center">
          <p className="text-[11px] font-semibold text-amber-700">Em Teste</p>
          <p className="mt-0.5 text-xl font-black tabular-nums text-amber-700">
            {stats.trial}
          </p>
        </div>
        <div className="rounded-2xl app-surface p-3 text-center">
          <p className="text-[11px] font-semibold text-rose-700">Bloqueados</p>
          <p className="mt-0.5 text-xl font-black tabular-nums text-rose-700">
            {stats.expired}
          </p>
        </div>
      </section>

      {/* Card Conceder Teste Gratuito */}
      <section className="rounded-3xl app-surface p-4 sm:p-5 space-y-3 border-amber-300/70">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-amber-100/80 text-amber-700">
            <Gift className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-[#4A332A]">
              Conceder Teste Gratuito
            </h2>
            <p className="text-[11px] text-[#7E6053]">
              Libera acesso temporário para o e-mail cadastrado informado
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runAction('grant_trial', emailInput, Number(trialDays) || 3);
          }}
          className="space-y-3"
        >
          <input
            type="email"
            required
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="E-mail cadastrado do cliente (ex.: cliente@gmail.com)"
            className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-amber-600 focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              {[3, 7, 15].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setTrialDays(String(d))}
                  className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    trialDays === String(d)
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'app-pill text-[#6D4C3D] hover:bg-[#F3E5DC]'
                  }`}
                >
                  {d} dias
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              <span className="text-[11px] font-semibold text-[#8C6D5E]">
                Dias:
              </span>
              <input
                type="number"
                min={1}
                max={365}
                value={trialDays}
                onChange={(e) => setTrialDays(e.target.value)}
                className="w-16 rounded-xl border border-[#EADCD3] bg-[#FDF9F6] px-2.5 py-1.5 text-center text-xs font-bold text-[#4A332A] focus:border-amber-600 focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={Boolean(busyKey)}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-600 py-2.5 text-xs font-bold text-white hover:bg-amber-700 transition disabled:opacity-60"
          >
            {busyKey?.startsWith('grant_trial:') ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Gift className="h-4 w-4" />
            )}
            <span>Liberar Teste de {trialDays || 3} dia(s)</span>
          </button>
        </form>

        {feedback && (
          <p className="rounded-2xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
            {feedback}
          </p>
        )}

        {error && (
          <p className="rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700 break-words">
            {error}
          </p>
        )}
      </section>

      {/* Busca e Lista de Usuários Cadastrados */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#987C6F]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar usuários por e-mail ou nome..."
          className="w-full rounded-2xl border border-[#EADCD3] bg-white py-2.5 pl-10 pr-4 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:outline-none"
        />
      </div>

      {loading && users.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12 gap-2 text-[#6D4C3D]">
          <Loader2 className="h-6 w-6 animate-spin text-[#8C5E4A]" />
          <p className="text-xs">Carregando usuários cadastrados...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-3xl app-surface p-8 text-center space-y-2">
          <Users className="mx-auto h-8 w-8 text-[#B59C8E]" />
          <p className="text-xs text-[#7E6053]">Nenhum usuário encontrado.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredUsers.map((u) => {
            const trialValid =
              u.status === 'trial' &&
              u.trial_ends_at &&
              Date.parse(u.trial_ends_at) > Date.now();
            const activeValid =
              u.status === 'active' &&
              (!u.subscription_expires_at ||
                Date.parse(u.subscription_expires_at) > Date.now());
            const effectiveStatus = u.is_master
              ? 'master'
              : activeValid
              ? 'active'
              : trialValid
              ? 'trial'
              : 'expired';

            const badge =
              effectiveStatus === 'master'
                ? 'bg-amber-100 text-amber-800 border-amber-300'
                : effectiveStatus === 'active'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : effectiveStatus === 'trial'
                ? 'bg-sky-50 text-sky-700 border-sky-200'
                : 'bg-rose-50 text-rose-700 border-rose-200';

            const badgeLabel =
              effectiveStatus === 'master'
                ? 'Master'
                : effectiveStatus === 'active'
                ? 'Pago / Ativo'
                : effectiveStatus === 'trial'
                ? 'Em Teste'
                : 'Bloqueado';

            return (
              <div
                key={u.user_id}
                className="rounded-3xl app-surface p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-[#4A332A]">
                      {u.email}
                    </p>
                    <p className="text-[11px] text-[#7E6053] truncate">
                      {u.display_name || 'Usuária'} • Cadastro{' '}
                      {formatDateBR(u.created_at)}
                    </p>
                    {effectiveStatus === 'trial' && u.trial_ends_at && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-sky-700">
                        <Clock className="h-3 w-3 shrink-0" />
                        Teste até {formatDateBR(u.trial_ends_at)}
                      </p>
                    )}
                    {effectiveStatus === 'active' &&
                      u.paid_at &&
                      !u.is_master && (
                        <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          Pago em {formatDateBR(u.paid_at)}
                          {u.subscription_expires_at
                            ? ` • Expira em ${formatDateBR(
                                u.subscription_expires_at
                              )}`
                            : ''}
                        </p>
                      )}
                  </div>

                  <span
                    className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${badge}`}
                  >
                    {badgeLabel}
                  </span>
                </div>

                {!u.is_master && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() =>
                        runAction(
                          'grant_trial',
                          u.email,
                          Number(trialDays) || 3
                        )
                      }
                      className="flex items-center justify-center gap-1 rounded-xl bg-amber-50 border border-amber-200 py-2 text-[11px] font-bold text-amber-800 hover:bg-amber-100 transition disabled:opacity-50"
                    >
                      <Gift className="h-3 w-3" />
                      Teste {trialDays || 3}d
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => runAction('activate', u.email)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-emerald-50 border border-emerald-200 py-2 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Liberar
                    </button>

                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={() => runAction('revoke', u.email)}
                      className="flex items-center justify-center gap-1 rounded-xl bg-rose-50 border border-rose-200 py-2 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition disabled:opacity-50"
                    >
                      <Ban className="h-3 w-3" />
                      Bloquear
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
