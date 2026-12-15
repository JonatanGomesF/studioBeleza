import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const MASTER_EMAIL = 'jonatan.jc1919@gmail.com';
const ACCESS_PRICE_BRL = 51;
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
      return res.status(200).json({ alreadyActive: true });
    }

    const { data: existingSub } = await supabaseAdmin
      .from('subscriptions')
      .select('*')
      .eq('user_id', user.id)
      .maybeSingle();

    if (
      existingSub &&
      existingSub.status === 'active' &&
      (!existingSub.subscription_expires_at ||
        Date.parse(existingSub.subscription_expires_at) > Date.now())
    ) {
      return res.status(200).json({ alreadyActive: true });
    }

    const mpAccessToken =
      cleanEnv(process.env.MERCADOPAGO_ACCESS_TOKEN) ||
      cleanEnv(process.env.MP_ACCESS_TOKEN);

    if (!mpAccessToken) {
      return res.status(500).json({
        error:
          'Variável MERCADOPAGO_ACCESS_TOKEN não configurada na Vercel. Adicione seu Access Token do Mercado Pago nas Environment Variables e faça Redeploy.',
      });
    }

    const displayName =
      (user.user_metadata?.display_name as string | undefined) ||
      (user.user_metadata?.full_name as string | undefined) ||
      email.split('@')[0] ||
      'Estúdio';

    const idempotencyKey = `estudio-ramalho-${user.id}-${randomUUID()}`;

    const mpResponse = await fetch('https://api.mercadopago.com/v1/payments', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mpAccessToken}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify({
        transaction_amount: ACCESS_PRICE_BRL,
        description: 'Assinatura Mensal (30 dias) — Estúdio Ramalho',
        payment_method_id: 'pix',
        payer: {
          email,
          first_name: displayName,
        },
        external_reference: user.id,
      }),
    });

    const mpData = (await mpResponse.json().catch(() => ({}))) as {
      id?: number | string;
      message?: string;
      cause?: Array<{ description?: string }>;
      point_of_interaction?: {
        transaction_data?: {
          qr_code?: string;
          qr_code_base64?: string;
          ticket_url?: string;
        };
      };
    };

    if (!mpResponse.ok || !mpData.id) {
      const detail =
        mpData.cause?.[0]?.description ||
        mpData.message ||
        `Erro HTTP ${mpResponse.status}`;
      return res.status(502).json({
        error: `Falha ao gerar Pix no Mercado Pago: ${detail}`,
      });
    }

    const txData = mpData.point_of_interaction?.transaction_data;
    const paymentId = String(mpData.id);
    const qrCode = txData?.qr_code || '';
    const qrCodeBase64 = txData?.qr_code_base64 || '';
    const ticketUrl = txData?.ticket_url || '';

    if (!qrCode) {
      return res.status(502).json({
        error: 'Mercado Pago não retornou o código Pix Copia e Cola.',
      });
    }

    const { error: upsertError } = await supabaseAdmin
      .from('subscriptions')
      .upsert(
        {
          user_id: user.id,
          email,
          display_name: existingSub?.display_name || displayName,
          status: existingSub?.status || 'expired',
          trial_ends_at: existingSub?.trial_ends_at || null,
          paid_at: existingSub?.paid_at || null,
          subscription_expires_at: existingSub?.subscription_expires_at || null,
          amount_paid: existingSub?.amount_paid || null,
          mp_payment_id: paymentId,
          mp_qr_code: qrCode,
          mp_qr_code_base64: qrCodeBase64 || null,
        },
        { onConflict: 'user_id' }
      );

    if (upsertError) {
      return res.status(500).json({
        error: `Pix gerado, mas falhou ao salvar no banco: ${upsertError.message}`,
      });
    }

    return res.status(200).json({
      paymentId,
      qrCode,
      qrCodeBase64,
      ticketUrl,
      amount: ACCESS_PRICE_BRL,
    });
  } catch (err) {
    return res.status(500).json({
      error:
        err instanceof Error
          ? err.message
          : 'Erro interno ao comunicar com o Mercado Pago.',
    });
  }
}
