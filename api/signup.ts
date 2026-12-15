import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  DEFAULT_TRIAL_DAYS,
  getSupabaseAdmin,
  isMasterEmail,
} from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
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

  let supabaseAdmin;
  try {
    supabaseAdmin = getSupabaseAdmin();
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Erro de configuração do servidor.',
    });
  }

  try {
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
