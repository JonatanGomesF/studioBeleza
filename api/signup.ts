import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MASTER_EMAIL = 'jonatan.jc1919@gmail.com';
const DEFAULT_TRIAL_DAYS = 3;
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

  return createClient(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Método não permitido.' });
    }

    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as {
            email?: string;
            password?: string;
            displayName?: string;
          })
        : ((req.body || {}) as {
            email?: string;
            password?: string;
            displayName?: string;
          });

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const displayName =
      (body.displayName || '').trim() || email.split('@')[0] || 'Usuária';

    if (!email || !email.includes('@')) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }
    if (password.length < 6) {
      return res
        .status(400)
        .json({ error: 'A senha deve ter no mínimo 6 caracteres.' });
    }

    const supabaseAdmin = getSupabaseAdmin();

    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        display_name: displayName,
      },
    });

    if (error) {
      const msg = error.message || '';
      if (/already|registered|exists/i.test(msg)) {
        return res.status(409).json({
          error: 'Este e-mail já está cadastrado. Faça login na aba Entrar.',
        });
      }
      return res.status(400).json({ error: msg || 'Erro ao criar conta.' });
    }

    if (data?.user) {
      const master = isMasterEmail(email);
      const trialEndsAt = master
        ? null
        : new Date(Date.now() + DEFAULT_TRIAL_DAYS * 86400_000).toISOString();

      await supabaseAdmin.from('subscriptions').upsert(
        {
          user_id: data.user.id,
          email,
          display_name: displayName,
          status: master ? 'active' : 'trial',
          trial_ends_at: trialEndsAt,
        },
        { onConflict: 'user_id' }
      );
    }

    return res.status(200).json({ ok: true, userId: data?.user?.id });
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error ? err.message : 'Erro interno ao criar conta.',
    });
  }
}
