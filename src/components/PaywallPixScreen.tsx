import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Lock,
  LogOut,
  QrCode,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  ACCESS_PRICE_BRL,
  checkMercadoPagoPix,
  createMercadoPagoPix,
} from '../services/subscriptionService';
import type { UserSubscription } from '../types/database';
import { formatCurrency } from '../utils/format';
import { DragonflyLineArt } from './DecorativeAccents';

interface PaywallPixScreenProps {
  accessToken: string;
  userEmail: string;
  subscription: UserSubscription | null;
  canReturnToTrial?: boolean;
  onReturnToTrial?: () => void;
  onPaymentConfirmed: () => void;
  onSignOut: () => void;
  onBackToShowcase?: () => void;
}

export const PaywallPixScreen: React.FC<PaywallPixScreenProps> = ({
  accessToken,
  userEmail,
  subscription,
  canReturnToTrial = false,
  onReturnToTrial,
  onPaymentConfirmed,
  onSignOut,
  onBackToShowcase,
}) => {
  const canReusePendingQr = Boolean(
    subscription && subscription.status !== 'active' && subscription.mp_qr_code
  );
  const [paymentId, setPaymentId] = useState<string>(
    canReusePendingQr ? subscription?.mp_payment_id || '' : ''
  );
  const [qrCode, setQrCode] = useState<string>(
    canReusePendingQr ? subscription?.mp_qr_code || '' : ''
  );
  const [qrCodeBase64, setQrCodeBase64] = useState<string>(
    canReusePendingQr ? subscription?.mp_qr_code_base64 || '' : ''
  );
  const [creating, setCreating] = useState(false);
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleGeneratePix = useCallback(async () => {
    setCreating(true);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await createMercadoPagoPix(accessToken);
      if (res.alreadyActive) {
        onPaymentConfirmed();
        return;
      }
      setPaymentId(res.paymentId || '');
      setQrCode(res.qrCode || '');
      setQrCodeBase64(res.qrCodeBase64 || '');
      setStatusMessage(
        'Pix gerado! Escaneie o QR Code ou use o Pix Copia e Cola no seu banco.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar Pix.');
    } finally {
      setCreating(false);
    }
  }, [accessToken, onPaymentConfirmed]);

  const handleCheckPayment = useCallback(
    async (silent = false) => {
      if (!paymentId && !subscription?.mp_payment_id) return;
      if (!silent) {
        setChecking(true);
        setError(null);
      }
      try {
        const res = await checkMercadoPagoPix(
          accessToken,
          paymentId || subscription?.mp_payment_id
        );
        if (res.paid) {
          onPaymentConfirmed();
        } else if (!silent) {
          setStatusMessage(
            'Pagamento ainda pendente no Mercado Pago. Aguarde alguns segundos após pagar e tente verificar novamente.'
          );
        }
      } catch (err) {
        if (!silent) {
          setError(
            err instanceof Error ? err.message : 'Erro ao consultar pagamento.'
          );
        }
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [accessToken, paymentId, subscription?.mp_payment_id, onPaymentConfirmed]
  );

  // Automatic polling every 5 seconds while QR Code is displayed
  useEffect(() => {
    if (!qrCode || !paymentId) return;
    const interval = window.setInterval(() => {
      handleCheckPayment(true);
    }, 5000);
    return () => window.clearInterval(interval);
  }, [qrCode, paymentId, handleCheckPayment]);

  const handleCopyCode = async () => {
    if (!qrCode) return;
    try {
      await navigator.clipboard.writeText(qrCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError(
        'Não foi possível copiar automaticamente. Selecione e copie o código.'
      );
    }
  };

  return (
    <div className="min-h-[100dvh] w-full max-w-full overflow-x-hidden flex flex-col justify-center px-4 py-6 safe-top safe-bottom">
      <div className="mx-auto w-full max-w-md space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#EADCD3] shadow-xs">
              <DragonflyLineArt className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold text-[#4A332A]">
                Estúdio Ramalho
              </p>
              <p className="truncate text-[11px] text-[#8C6D5E]">{userEmail}</p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {onBackToShowcase && (
              <button
                type="button"
                onClick={onBackToShowcase}
                className="flex shrink-0 items-center gap-1 rounded-xl app-pill px-2.5 py-2 text-xs font-semibold text-[#6D4C3D] hover:bg-white transition"
              >
                Vitrine
              </button>
            )}
            <button
              type="button"
              onClick={onSignOut}
              className="flex shrink-0 items-center gap-1.5 rounded-xl app-pill px-3 py-2 text-xs font-bold text-[#6D4C3D] hover:text-rose-600 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>

        {/* Main Paywall Card */}
        <div className="rounded-3xl app-surface p-5 sm:p-6 space-y-4">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-700">
              <Lock className="h-6 w-6" />
            </div>
            <h1 className="font-serif-elegant text-2xl font-semibold tracking-tight text-[#4A332A]">
              Libere seu acesso via Pix
            </h1>
            <p className="text-xs text-[#6D4C3D] leading-relaxed">
              {canReturnToTrial
                ? 'Ative sua assinatura mensal agora (30 dias) e continue gerenciando o Estúdio Ramalho sem interrupções.'
                : 'Seu período de teste gratuito encerrou ou seu acesso ao painel administrativo ainda não foi ativado. Faça o pagamento via Pix pelo Mercado Pago para liberar imediatamente por 30 dias.'}
            </p>
          </div>

          {/* Price Box */}
          <div className="rounded-2xl bg-gradient-to-r from-[#FAF1EB] to-emerald-50/80 border border-[#E5D3C7] p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                Assinatura 30 dias • Pix Mercado Pago
              </p>
              <p className="text-xs text-[#6D4C3D]">
                Liberação automática após confirmação
              </p>
            </div>
            <p className="text-xl font-black tabular-nums text-[#4A332A]">
              {formatCurrency(ACCESS_PRICE_BRL)}
            </p>
          </div>

          {!qrCode ? (
            <button
              type="button"
              disabled={creating}
              onClick={handleGeneratePix}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] py-3.5 text-xs font-bold text-white shadow-lg shadow-[#6D4C3D]/20 hover:bg-[#4A332A] transition disabled:opacity-60"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Gerando Pix no Mercado Pago...</span>
                </>
              ) : (
                <>
                  <QrCode className="h-4 w-4" />
                  <span>Gerar Pix de {formatCurrency(ACCESS_PRICE_BRL)}</span>
                </>
              )}
            </button>
          ) : (
            <div className="space-y-3.5">
              {/* QR Code Image */}
              {qrCodeBase64 && (
                <div className="flex flex-col items-center gap-2">
                  <div className="rounded-3xl bg-white border border-[#EADCD3] p-3 shadow-sm">
                    <img
                      src={`data:image/png;base64,${qrCodeBase64}`}
                      alt="QR Code Pix Mercado Pago"
                      className="h-48 w-48 object-contain"
                    />
                  </div>
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Aguardando confirmação automática do pagamento...
                  </span>
                </div>
              )}

              {/* Copia e Cola */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#987C6F]">
                  Pix Copia e Cola
                </label>
                <div className="rounded-2xl app-elevated p-2.5 text-[11px] font-mono text-[#6D4C3D] break-all max-h-20 overflow-y-auto">
                  {qrCode}
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl app-pill py-2.5 text-xs font-bold text-[#6D4C3D] hover:bg-[#F3E5DC] transition"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600" />
                      <span className="text-emerald-700">
                        Código Pix Copiado!
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" />
                      <span>Copiar Código Pix</span>
                    </>
                  )}
                </button>
              </div>

              {/* Manual Check + Regenerate */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => handleCheckPayment(false)}
                  className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-600 py-3 text-xs font-bold text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700 transition disabled:opacity-60"
                >
                  {checking ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  <span>Já paguei • Verificar</span>
                </button>

                <button
                  type="button"
                  disabled={creating}
                  onClick={handleGeneratePix}
                  className="flex items-center justify-center gap-1.5 rounded-2xl app-pill py-3 text-xs font-bold text-[#6D4C3D] hover:text-[#4A332A] transition"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Gerar novo QR</span>
                </button>
              </div>
            </div>
          )}

          {statusMessage && (
            <p className="rounded-2xl bg-[#FAF3EE] border border-[#E5D3C7] px-3 py-2 text-xs text-[#6D4C3D] leading-relaxed">
              {statusMessage}
            </p>
          )}

          {error && (
            <p className="rounded-2xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs text-rose-700 leading-relaxed break-words">
              {error}
            </p>
          )}

          {canReturnToTrial && onReturnToTrial && (
            <button
              type="button"
              onClick={onReturnToTrial}
              className="flex w-full items-center justify-center gap-1.5 rounded-2xl app-pill py-2.5 text-xs font-semibold text-[#6D4C3D] hover:text-[#4A332A]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar para o período de teste
            </button>
          )}
        </div>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#8C6D5E]">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <span>Processado com segurança via Mercado Pago</span>
        </div>
      </div>
    </div>
  );
};
