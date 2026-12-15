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

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST');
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

    const user = userData.user;
    const email = (user.email || '').trim().toLowerCase();

    if (isMasterEmail(email)) {
      return res
        .status(200)
        .json({ paid: true, status: 'active', mpStatus: 'approved' });
    }

    const { data: sub } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (
      sub &&
      sub.status === 'active' &&
      (!sub.subscription_expires_at ||
        Date.parse(sub.subscription_expires_at) > Date.now())
    ) {
      return res
        .status(200)
        .json({ paid: true, status: 'active', mpStatus: 'approved' });
    }

    const body =
      typeof req.body === 'string'
        ? (JSON.parse(req.body || '{}') as { paymentId?: string })
        : ((req.body || {}) as { paymentId?: string });

    const paymentId = (body.paymentId || sub?.mp_payment_id || '').trim();
    if (!paymentId) {
      return res.status(400).json({
        error:
          'Nenhum pagamento Pix pendente encontrado. Gere um novo QR Code.',
      });
    }

    const mpAccessToken =
      cleanEnv(process.env.MERCADOPAGO_ACCESS_TOKEN) ||
      cleanEnv(process.env.MP_ACCESS_TOKEN);

    if (!mpAccessToken) {
      return res.status(500).json({
        error: 'Variável MERCADOPAGO_ACCESS_TOKEN não configurada na Vercel.',
      });
    }

    const mpResponse = await fetch(
      `https://api.mercadopago.com/v1/payments/${encodeURIComponent(paymentId)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${mpAccessToken}`,
        },
      }
    );

    const mpData = (await mpResponse.json().catch(() => ({}))) as {
      status?: string;
      transaction_amount?: number;
      external_reference?: string;
      message?: string;
    };

    if (!mpResponse.ok) {
      return res.status(502).json({
        error:
          mpData.message ||
          `Erro ao consultar pagamento no Mercado Pago (${mpResponse.status}).`,
      });
    }

    const mpStatus = mpData.status || 'pending';
    if (mpStatus === 'approved') {
      if (mpData.external_reference && mpData.external_reference !== user.id) {
        return res.status(403).json({
          error: 'Pagamento informado não pertence à sua conta.',
        });
      }

      const now = Date.now();
      const paidAt = new Date(now).toISOString();
      const expiresAt = new Date(
        now + SUBSCRIPTION_DURATION_DAYS * 86400_000
      ).toISOString();

      const { error: updateError } = await supabaseAdmin
        .from('subscriptions')
        .upsert(
          {
            user_id: user.id,
            email,
            display_name:
              sub?.display_name ||
              (user.user_metadata?.display_name as string | undefined) ||
              email.split('@')[0],
            status: 'active',
            paid_at: paidAt,
            subscription_expires_at: expiresAt,
            amount_paid: mpData.transaction_amount || ACCESS_PRICE_BRL,
            mp_payment_id: paymentId,
            mp_qr_code: null,
            mp_qr_code_base64: null,
          },
          { onConflict: 'user_id' }
        );

      if (updateError) {
        return res.status(500).json({
          error: `Pagamento aprovado, mas falhou ao atualizar assinatura: ${updateError.message}`,
        });
      }

      return res.status(200).json({
        paid: true,
        status: 'active',
        mpStatus,
      });
    }

    return res.status(200).json({
      paid: false,
      status: sub?.status || 'expired',
      mpStatus,
    });
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Erro interno ao verificar pagamento Pix.',
    });
  }
}
