import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ACCESS_PRICE_BRL,
  SUBSCRIPTION_DURATION_DAYS,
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
    return res.status(200).json({ paid: true, status: 'active', mpStatus: 'approved' });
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
    return res.status(200).json({ paid: true, status: 'active', mpStatus: 'approved' });
  }

  const body =
    typeof req.body === 'string'
      ? (JSON.parse(req.body || '{}') as { paymentId?: string })
      : ((req.body || {}) as { paymentId?: string });

  const paymentId = (body.paymentId || sub?.mp_payment_id || '').trim();
  if (!paymentId) {
    return res.status(400).json({
      error: 'Nenhum pagamento Pix pendente encontrado. Gere um novo QR Code.',
    });
  }

  const mpAccessToken = (process.env.MERCADOPAGO_ACCESS_TOKEN || '').trim();
  if (!mpAccessToken) {
    return res.status(500).json({
      error: 'MERCADOPAGO_ACCESS_TOKEN não configurado no servidor.',
    });
  }

  try {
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
      // Garante que o pagamento pertence ao usuário autenticado quando external_reference existe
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
