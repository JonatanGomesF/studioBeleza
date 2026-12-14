import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ACCESS_PRICE_BRL,
  isMasterEmail,
  requireAuthenticatedUser,
} from './_lib/auth';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  }

  const auth = await requireAuthenticatedUser(req, res);
  if (!auth) return;

  const { user, supabaseAdmin } = auth;
  const email = (user.email || '').trim().toLowerCase();

  if (isMasterEmail(email)) {
    return res.status(200).json({ alreadyActive: true });
  }

  // Verifica se já possui assinatura ativa válida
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

  const mpAccessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  if (!mpAccessToken) {
    return res.status(500).json({
      error:
        'MERCADOPAGO_ACCESS_TOKEN não configurado no servidor. Configure a variável de ambiente para gerar cobranças Pix.',
    });
  }

  const displayName =
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    email.split('@')[0] ||
    'Estúdio';

  const idempotencyKey = `estudio-ramalho-${user.id}-${crypto.randomUUID()}`;

  try {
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

    // Salva QR pendente na tabela subscriptions para reaproveitar ao recarregar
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
