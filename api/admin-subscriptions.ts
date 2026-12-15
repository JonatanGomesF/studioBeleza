import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MASTER_EMAIL = 'jonatan.jc1919@gmail.com';
const ACCESS_PRICE_BRL = 51;
const SUBSCRIPTION_DURATION_DAYS = 30;
const DEFAULT_SUPABASE_URL = 'https://jibfxnipgedcqirkwclg.supabase.co';

function isMasterEmail(email: string | null | undefined): boolean {
  return (email || '').trim().toLowerCase() === MASTER_EMAIL;
}

function cleanEnv(raw: string | undefined): string {
  return (raw || '').trim().replace(/^["']|["']$/g, '').trim();
}

function getSupabaseAdmin() {
  const url = (
    cleanEnv(process.env.SUPABASE_URL) ||
    cleanEnv(process.env.VITE_SUPABASE_URL) ||
    DEFAULT_SUPABASE_URL
  )
    .replace(/\/rest\/v1\/?$/i, '')
    .replace(/\/+$/, '');

  const serviceKey =
    cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
    cleanEnv(process.env.SUPABASE_SECRET_KEY);

  if (!serviceKey) {
    throw new Error(
      'Variável SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_SECRET_KEY) não configurada na Vercel.'
    );
  }

  return {
    url,
    client: createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }),
  };
}

interface MasterUserRecord {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
  is_master: boolean;
  status: 'active' | 'trial' | 'expired';
  trial_ends_at: string | null;
  paid_at: string | null;
  subscription_expires_at: string | null;
  amount_paid: number | null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'GET' && req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : '';

    if (!token) {
      return res
        .status(401)
        .json({ error: 'Token de autenticação não informado.' });
    }

    const { url: supabaseUrl, client: supabaseAdmin } = getSupabaseAdmin();
    const { data: userData, error: userErr } =
      await supabaseAdmin.auth.getUser(token);

    if (userErr || !userData?.user) {
      if (userErr?.message?.includes('Auth session missing')) {
        return res.status(401).json({
          error:
            'Sua sessão foi encerrada (você saiu ou trocou de conta em outra aba). Clique em "Sair" e faça login novamente.',
        });
      }
      const host = supabaseUrl.replace(/^https?:\/\//i, '');
      return res.status(401).json({
        error: `Falha na autenticação (${
          userErr?.message || 'usuário não encontrado'
        } • projeto: ${host}). Faça login novamente.`,
      });
    }

    if (!isMasterEmail(userData.user.email)) {
      return res
        .status(403)
        .json({ error: 'Acesso restrito ao usuário Master.' });
    }

    // GET: listar todos os usuários cadastrados + assinaturas
    if (req.method === 'GET') {
      const [
        { data: authData, error: authErr },
        { data: subsData, error: subsErr },
      ] = await Promise.all([
        supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
        supabaseAdmin.from('subscriptions').select('*'),
      ]);

      if (authErr) {
        return res.status(500).json({ error: authErr.message });
      }
      if (subsErr) {
        return res.status(500).json({ error: subsErr.message });
      }

      const subByUserId = new Map(
        (subsData || []).map((row) => [row.user_id as string, row])
      );

      const users: MasterUserRecord[] = (authData?.users || [])
        .map((authUser) => {
          const cleanEmail = (authUser.email || '').trim().toLowerCase();
          const sub = subByUserId.get(authUser.id);
          const master = isMasterEmail(cleanEmail);
          const displayName =
            (sub?.display_name as string | null) ||
            (authUser.user_metadata?.display_name as string | undefined) ||
            (authUser.user_metadata?.full_name as string | undefined) ||
            cleanEmail.split('@')[0] ||
            'Usuária';

          return {
            user_id: authUser.id,
            email: cleanEmail,
            display_name: displayName,
            created_at: authUser.created_at,
            is_master: master,
            status: master
              ? 'active'
              : ((sub?.status as 'active' | 'trial' | 'expired') || 'expired'),
            trial_ends_at: (sub?.trial_ends_at as string | null) || null,
            paid_at: (sub?.paid_at as string | null) || null,
            subscription_expires_at:
              (sub?.subscription_expires_at as string | null) || null,
            amount_paid:
              sub?.amount_paid !== undefined && sub?.amount_paid !== null
                ? Number(sub.amount_paid)
                : null,
          };
        })
        .sort((a, b) => {
          if (a.is_master && !b.is_master) return -1;
          if (!a.is_master && b.is_master) return 1;
          return Date.parse(b.created_at) - Date.parse(a.created_at);
        });

      return res.status(200).json({ users });
    }

    // POST: grant_trial | activate | revoke
    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as {
            action?: 'grant_trial' | 'activate' | 'revoke';
            email?: string;
            days?: number;
          })
        : ((req.body || {}) as {
            action?: 'grant_trial' | 'activate' | 'revoke';
            email?: string;
            days?: number;
          });

    const action = body.action;
    const targetEmail = (body.email || '').trim().toLowerCase();
    const requestedDays = Math.min(
      365,
      Math.max(1, Math.floor(Number(body.days) || 3))
    );

    if (!action || !['grant_trial', 'activate', 'revoke'].includes(action)) {
      return res.status(400).json({ error: 'Ação inválida.' });
    }
    if (!targetEmail) {
      return res.status(400).json({ error: 'Informe o e-mail cadastrado.' });
    }
    if (isMasterEmail(targetEmail)) {
      return res
        .status(400)
        .json({ error: 'Não é possível alterar o acesso da conta Master.' });
    }

    const { data: authData, error: listErr } =
      await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    if (listErr) {
      return res.status(500).json({ error: listErr.message });
    }

    const targetUser = (authData?.users || []).find(
      (u) => (u.email || '').trim().toLowerCase() === targetEmail
    );

    if (!targetUser) {
      return res.status(404).json({
        error: `Nenhum usuário cadastrado encontrado com o e-mail ${targetEmail}. Peça para criar a conta primeiro.`,
      });
    }

    const displayName =
      (targetUser.user_metadata?.display_name as string | undefined) ||
      (targetUser.user_metadata?.full_name as string | undefined) ||
      targetEmail.split('@')[0];

    const now = Date.now();
    let payload: Record<string, unknown>;

    if (action === 'grant_trial') {
      payload = {
        user_id: targetUser.id,
        email: targetEmail,
        display_name: displayName,
        status: 'trial',
        trial_ends_at: new Date(now + requestedDays * 86400_000).toISOString(),
        subscription_expires_at: null,
      };
    } else if (action === 'activate') {
      payload = {
        user_id: targetUser.id,
        email: targetEmail,
        display_name: displayName,
        status: 'active',
        paid_at: new Date(now).toISOString(),
        subscription_expires_at: new Date(
          now + SUBSCRIPTION_DURATION_DAYS * 86400_000
        ).toISOString(),
        amount_paid: ACCESS_PRICE_BRL,
        trial_ends_at: null,
        mp_qr_code: null,
        mp_qr_code_base64: null,
      };
    } else {
      payload = {
        user_id: targetUser.id,
        email: targetEmail,
        display_name: displayName,
        status: 'expired',
        trial_ends_at: null,
        subscription_expires_at: null,
        mp_qr_code: null,
        mp_qr_code_base64: null,
      };
    }

    const { error: upsertErr } = await supabaseAdmin
      .from('subscriptions')
      .upsert(payload, { onConflict: 'user_id' });

    if (upsertErr) {
      return res.status(500).json({ error: upsertErr.message });
    }

    return res.status(200).json({ ok: true, action, email: targetEmail });
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Erro interno no servidor ao acessar Painel Master.',
    });
  }
}
