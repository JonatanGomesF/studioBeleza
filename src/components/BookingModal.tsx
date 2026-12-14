import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Loader2,
  MessageCircle,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { createAppointment } from '../services/studioService';
import type {
  ProcedureType,
  StudioService,
  StudioSettings,
} from '../types/database';
import {
  calculateDeposit,
  formatCurrency,
  formatDateBR,
  getTodayIsoDate,
  sanitizePhoneForWhatsApp,
} from '../utils/format';

interface BookingModalProps {
  service: StudioService;
  initialProcedureType?: ProcedureType;
  settings: StudioSettings;
  onClose: () => void;
}

const SHIFT_OPTIONS = [
  'Manhã (08:30 – 12:00)',
  'Tarde (13:30 – 17:30)',
  'Noite (18:00 – 20:00)',
];

export const BookingModal: React.FC<BookingModalProps> = ({
  service,
  initialProcedureType,
  settings,
  onClose,
}) => {
  const hasMaintenance =
    service.maintenance_price !== null && service.maintenance_price > 0;

  const [procedureType, setProcedureType] = useState<ProcedureType>(
    hasMaintenance
      ? initialProcedureType === 'manutencao'
        ? 'manutencao'
        : 'aplicacao'
      : 'unico'
  );
  const [clientName, setClientName] = useState('');
  const [clientWhatsApp, setClientWhatsApp] = useState('');
  const [appointmentDate, setAppointmentDate] = useState(getTodayIsoDate());
  const [appointmentShift, setAppointmentShift] = useState(SHIFT_OPTIONS[0]);
  const [notes, setNotes] = useState('');
  const [acceptedProtocol, setAcceptedProtocol] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedWhatsAppUrl, setConfirmedWhatsAppUrl] = useState<string | null>(
    null
  );
  const [copiedPix, setCopiedPix] = useState(false);

  const selectedPrice = useMemo(() => {
    if (hasMaintenance && procedureType === 'manutencao') {
      return Number(service.maintenance_price || 0);
    }
    return Number(service.application_price || 0);
  }, [hasMaintenance, procedureType, service]);

  const { deposit, remaining } = useMemo(
    () => calculateDeposit(selectedPrice),
    [selectedPrice]
  );

  const procedureLabel =
    procedureType === 'manutencao'
      ? 'Manutenção'
      : procedureType === 'aplicacao'
      ? 'Aplicação'
      : 'Procedimento';

  const buildWhatsAppUrl = () => {
    const studioPhone = sanitizePhoneForWhatsApp(settings.whatsapp_number);
    const lines = [
      `Olá, *${settings.studio_name || 'Estúdio Ramalho'}*! ✨`,
      `Gostaria de confirmar meu agendamento:`,
      ``,
      `• *Cliente:* ${clientName.trim()}`,
      `• *WhatsApp:* ${clientWhatsApp.trim()}`,
      `• *Serviço:* ${service.name}${hasMaintenance ? ` (${procedureLabel})` : ''}`,
      `• *Data desejada:* ${formatDateBR(appointmentDate)}`,
      `• *Turno:* ${appointmentShift}`,
      `• *Valor total:* ${formatCurrency(selectedPrice)}`,
      `• *Sinal (25%):* ${formatCurrency(deposit)}`,
      `• *Restante no dia:* ${formatCurrency(remaining)}`,
      ...(notes.trim() ? [`• *Observação:* ${notes.trim()}`] : []),
      ``,
      `Estou ciente do Protocolo de Atendimento (sinal de 25% para reserva e aviso com 12h de antecedência em caso de cancelamento).`,
    ];

    const encoded = encodeURIComponent(lines.join('\n'));
    return studioPhone
      ? `https://wa.me/${studioPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  };

  const handleCopyPix = async () => {
    if (!settings.pix_key) return;
    try {
      await navigator.clipboard.writeText(settings.pix_key);
      setCopiedPix(true);
      window.setTimeout(() => setCopiedPix(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!clientName.trim()) {
      setError('Informe seu nome para continuar.');
      return;
    }
    if (clientWhatsApp.replace(/\D/g, '').length < 10) {
      setError('Informe um número de WhatsApp válido com DDD.');
      return;
    }
    if (!appointmentDate) {
      setError('Escolha a data desejada.');
      return;
    }
    if (!acceptedProtocol) {
      setError(
        'É necessário aceitar o Protocolo de Atendimento para prosseguir.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await createAppointment({
        service_id: service.id.startsWith('srv-') ? null : service.id,
        service_name: service.name,
        category: service.category,
        procedure_type: procedureType,
        client_name: clientName.trim(),
        client_whatsapp: clientWhatsApp.trim(),
        appointment_date: appointmentDate,
        appointment_shift: appointmentShift,
        total_price: selectedPrice,
        deposit_amount: deposit,
        status: 'pendente',
        notes: notes.trim() || null,
        accepted_protocol: true,
      });

      const url = buildWhatsAppUrl();
      setConfirmedWhatsAppUrl(url);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível registrar seu agendamento. Tente novamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#3B261E]/45 backdrop-blur-xs p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="relative max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] sm:rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-[#EADCD3] bg-[#FDF9F6]/95 backdrop-blur px-5 py-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E4DA] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#6D4C3D]">
              <Sparkles className="h-3 w-3" />
              {service.category}
            </span>
            <h2
              id="booking-modal-title"
              className="mt-1 font-serif-elegant text-2xl font-semibold text-[#4A332A] leading-tight"
            >
              {service.name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white border border-[#EADCD3] text-[#6D4C3D] hover:bg-[#F5E8DF] transition"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          {confirmedWhatsAppUrl ? (
            <div className="space-y-4 py-2 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="h-7 w-7" />
              </div>

              <div className="space-y-1">
                <h3 className="font-serif-elegant text-2xl font-semibold text-[#4A332A]">
                  Solicitação Registrada!
                </h3>
                <p className="text-xs text-[#6D4C3D] leading-relaxed">
                  Seu pré-agendamento foi salvo no sistema do estúdio. Finalize o
                  envio pelo WhatsApp e envie o comprovante do sinal de{' '}
                  <strong>{formatCurrency(deposit)}</strong> para garantir o horário.
                </p>
              </div>

              {settings.pix_key && (
                <div className="rounded-2xl bg-white border border-[#EADCD3] p-4 text-left space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8C5E4A]">
                    Chave Pix do Estúdio (Sinal 25%: {formatCurrency(deposit)})
                  </p>
                  <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FAF3EE] px-3 py-2">
                    <span className="truncate text-xs font-mono text-[#4A332A]">
                      {settings.pix_key}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyPix}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-[#6D4C3D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#4A332A] transition"
                    >
                      {copiedPix ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copiar
                        </>
                      )}
                    </button>
                  </div>
                  {settings.pix_holder_name && (
                    <p className="text-[11px] text-[#987C6F]">
                      Favorecido: {settings.pix_holder_name}
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1">
                <a
                  href={confirmedWhatsAppUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3.5 text-sm font-bold text-white shadow-md hover:bg-[#1FB859] transition"
                >
                  <MessageCircle className="h-4.5 w-4.5" />
                  Abrir WhatsApp do Estúdio
                </a>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-2xl bg-white border border-[#EADCD3] py-2.5 text-xs font-semibold text-[#6D4C3D] hover:bg-[#FAF3EE] transition"
                >
                  Voltar para a vitrine
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Opção Aplicação vs Manutenção */}
              {hasMaintenance && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#6D4C3D]">
                    Tipo de Procedimento
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setProcedureType('aplicacao')}
                      className={`rounded-2xl border px-3.5 py-3 text-left transition ${
                        procedureType === 'aplicacao'
                          ? 'border-[#6D4C3D] bg-[#6D4C3D] text-white shadow-sm'
                          : 'border-[#EADCD3] bg-white text-[#4A332A] hover:border-[#C69C72]'
                      }`}
                    >
                      <span className="block text-[11px] opacity-80">
                        Nova Colocação
                      </span>
                      <span className="block text-sm font-bold">
                        Aplicação • {formatCurrency(service.application_price)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setProcedureType('manutencao')}
                      className={`rounded-2xl border px-3.5 py-3 text-left transition ${
                        procedureType === 'manutencao'
                          ? 'border-[#6D4C3D] bg-[#6D4C3D] text-white shadow-sm'
                          : 'border-[#EADCD3] bg-white text-[#4A332A] hover:border-[#C69C72]'
                      }`}
                    >
                      <span className="block text-[11px] opacity-80">
                        Até 30 dias (≥ 40% fios)
                      </span>
                      <span className="block text-sm font-bold">
                        Manutenção • {formatCurrency(service.maintenance_price)}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* Resumo automático do Sinal 25% */}
              <div className="rounded-3xl bg-white border border-[#EADCD3] p-4 space-y-2.5 shadow-xs">
                <div className="flex items-center justify-between text-xs text-[#6D4C3D]">
                  <span>Valor total do procedimento</span>
                  <span className="font-bold text-[#4A332A]">
                    {formatCurrency(selectedPrice)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-2xl bg-[#FAF0E8] px-3.5 py-2.5 border border-[#E6CFC0]">
                  <div>
                    <p className="text-xs font-bold text-[#4A332A]">
                      Sinal de reserva (25%)
                    </p>
                    <p className="text-[11px] text-[#6D4C3D]">
                      Descontado no valor final do atendimento
                    </p>
                  </div>
                  <span className="text-lg font-extrabold tabular-nums text-[#8C5E4A]">
                    {formatCurrency(deposit)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-[#987C6F]">
                  <span>Restante a pagar no dia</span>
                  <span className="font-semibold text-[#4A332A]">
                    {formatCurrency(remaining)}
                  </span>
                </div>
              </div>

              {/* Dados da Cliente */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Seu Nome *
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex.: Ana Paula"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Seu WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={clientWhatsApp}
                    onChange={(e) => setClientWhatsApp(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
              </div>

              {/* Data e Turno */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="flex items-center gap-1 text-xs font-semibold text-[#4A332A]">
                    <Calendar className="h-3.5 w-3.5 text-[#8C5E4A]" />
                    Data desejada *
                  </label>
                  <input
                    type="date"
                    required
                    min={getTodayIsoDate()}
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="flex items-center gap-1 text-xs font-semibold text-[#4A332A]">
                    <Clock className="h-3.5 w-3.5 text-[#8C5E4A]" />
                    Turno desejado *
                  </label>
                  <select
                    value={appointmentShift}
                    onChange={(e) => setAppointmentShift(e.target.value)}
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  >
                    {SHIFT_OPTIONS.map((shift) => (
                      <option key={shift} value={shift}>
                        {shift}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Observações (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ex.: preferência de horário específico"
                  className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] placeholder:text-[#B59C8E] focus:border-[#6D4C3D] focus:outline-none"
                />
              </div>

              {/* Aceite obrigatório do Protocolo */}
              <label className="flex items-start gap-3 rounded-2xl border border-[#E5D3C7] bg-[#FAF3EE] p-3.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedProtocol}
                  onChange={(e) => setAcceptedProtocol(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#C69C72] accent-[#6D4C3D]"
                />
                <span className="text-[11.5px] leading-relaxed text-[#5C3F32]">
                  Li e concordo com o <strong>Protocolo de Atendimento</strong>:
                  reserva mediante sinal de <strong>25%</strong> (
                  {formatCurrency(deposit)}) descontado no valor final e aviso de
                  cancelamento com no mínimo <strong>12 horas</strong> de
                  antecedência.
                  {hasMaintenance && procedureType === 'manutencao'
                    ? ' Também confirmo possuir ao menos 40% dos fios dentro de 30 dias.'
                    : ''}
                </span>
              </label>

              {error && (
                <div className="flex items-start gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                  <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] py-3.5 text-sm font-bold text-white shadow-lg shadow-[#6D4C3D]/20 hover:bg-[#53382C] transition disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Salvando agendamento...</span>
                  </>
                ) : (
                  <>
                    <MessageCircle className="h-4 w-4" />
                    <span>Confirmar e Enviar no WhatsApp</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
