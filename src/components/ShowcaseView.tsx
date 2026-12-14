import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck2,
  Clock3,
  HeartHandshake,
  Instagram,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import {
  fetchPublicServices,
  fetchStudioSettings,
} from '../services/studioService';
import {
  SERVICE_CATEGORIES,
  type ProcedureType,
  type ServiceCategory,
  type StudioService,
  type StudioSettings,
} from '../types/database';
import { INITIAL_STUDIO_SETTINGS } from '../data/seedServices';
import {
  calculateDeposit,
  formatCurrency,
  sanitizePhoneForWhatsApp,
} from '../utils/format';
import { BookingModal } from './BookingModal';
import {
  BotanicalCornerLeft,
  BotanicalCornerRight,
  DragonflyLineArt,
} from './DecorativeAccents';

interface ShowcaseViewProps {
  onOpenStudioArea: () => void;
  isAuthenticated: boolean;
}

export const ShowcaseView: React.FC<ShowcaseViewProps> = ({
  onOpenStudioArea,
  isAuthenticated,
}) => {
  const [services, setServices] = useState<StudioService[]>([]);
  const [settings, setSettings] = useState<StudioSettings>(
    INITIAL_STUDIO_SETTINGS
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<
    'Todos' | ServiceCategory
  >('Todos');
  const [bookingTarget, setBookingTarget] = useState<{
    service: StudioService;
    procedureType?: ProcedureType;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [srvList, stg] = await Promise.all([
          fetchPublicServices(),
          fetchStudioSettings(),
        ]);
        if (!active) return;
        setServices(srvList);
        setSettings(stg);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Erro ao carregar catálogo de serviços.'
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  const categoriesToRender = useMemo(() => {
    const activeCategories = SERVICE_CATEGORIES.filter((cat) =>
      services.some((s) => s.category === cat)
    );
    if (selectedCategory === 'Todos') return activeCategories;
    return activeCategories.filter((cat) => cat === selectedCategory);
  }, [services, selectedCategory]);

  const directWhatsAppHref = useMemo(() => {
    const phone = sanitizePhoneForWhatsApp(settings.whatsapp_number);
    const msg = encodeURIComponent(
      'Olá, Estúdio Ramalho! Gostaria de tirar uma dúvida sobre os procedimentos.'
    );
    return phone ? `https://wa.me/${phone}?text=${msg}` : '#';
  }, [settings.whatsapp_number]);

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden pb-16">
      {/* Subtle botanical corner line art */}
      <BotanicalCornerLeft className="pointer-events-none fixed -bottom-6 -left-8 z-0 h-52 w-52 opacity-70" />
      <BotanicalCornerRight className="pointer-events-none fixed -top-6 -right-8 z-0 h-52 w-52 opacity-70" />

      {/* Top Navigation Bar */}
      <header className="relative z-20 mx-auto flex max-w-5xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex items-center gap-2 text-[#6D4C3D]">
          <DragonflyLineArt className="h-8 w-8" />
          <span className="hidden text-xs font-semibold uppercase tracking-[0.22em] text-[#6D4C3D] sm:inline">
            Estúdio Ramalho
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenStudioArea}
          className="inline-flex items-center gap-1.5 rounded-full bg-white/85 backdrop-blur border border-[#E5D5CA] px-3.5 py-2 text-xs font-semibold text-[#6D4C3D] shadow-xs hover:bg-white hover:border-[#C69C72] transition"
        >
          <Lock className="h-3.5 w-3.5 text-[#8C5E4A]" />
          <span>{isAuthenticated ? 'Painel do Estúdio' : 'Área do Estúdio'}</span>
        </button>
      </header>

      {/* Hero / Brand Identity */}
      <section className="relative z-10 mx-auto max-w-4xl px-4 pt-4 pb-8 text-center sm:px-6 sm:pt-6">
        <div className="mx-auto max-w-md">
          <div className="mx-auto w-56 sm:w-64 overflow-hidden rounded-3xl">
            <img
              src="/logo-estudio-ramalho.jpg"
              alt="Estúdio Ramalho — Beleza & Estética"
              className="mx-auto h-auto w-full object-contain mix-blend-multiply select-none"
            />
          </div>

          <h1 className="sr-only">Estúdio Ramalho — Beleza &amp; Estética</h1>

          <div className="mt-2 flex items-center justify-center gap-3">
            <span className="h-px w-10 bg-[#D7BEB0]" />
            <p className="font-serif-elegant text-xl italic font-medium tracking-wide text-[#6D4C3D] sm:text-2xl">
              Serviços &amp; Valores
            </p>
            <span className="h-px w-10 bg-[#D7BEB0]" />
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-[#7E6053] sm:text-sm">
            Realce sua beleza natural com técnicas exclusivas em cílios e
            sobrancelhas. Selecione seu procedimento para calcular o sinal de 25%
            e reservar seu horário.
          </p>
        </div>

        {/* Category Filter Pills */}
        <nav
          aria-label="Filtrar serviços por categoria"
          className="mt-7 flex items-center justify-start sm:justify-center gap-2 overflow-x-auto pb-2 no-scrollbar"
        >
          {(['Todos', ...SERVICE_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#6D4C3D] text-white shadow-md shadow-[#6D4C3D]/20'
                    : 'bg-white/90 text-[#6D4C3D] border border-[#E8D8CE] hover:border-[#C69C72] hover:bg-white'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </nav>
      </section>

      {/* Catalog Section */}
      <main className="relative z-10 mx-auto max-w-5xl px-4 space-y-10 sm:px-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 gap-3 text-[#6D4C3D]">
            <Loader2 className="h-7 w-7 animate-spin text-[#8C5E4A]" />
            <p className="text-xs font-medium">Carregando tabela de valores...</p>
          </div>
        ) : error ? (
          <div className="rounded-3xl bg-white border border-rose-200 p-6 text-center text-sm text-rose-700">
            {error}
          </div>
        ) : categoriesToRender.length === 0 ? (
          <div className="rounded-3xl app-surface p-10 text-center space-y-2">
            <Sparkles className="mx-auto h-7 w-7 text-[#C69C72]" />
            <p className="text-sm font-medium text-[#6D4C3D]">
              Nenhum procedimento ativo nesta categoria no momento.
            </p>
          </div>
        ) : (
          categoriesToRender.map((category) => {
            const items = services.filter((s) => s.category === category);
            return (
              <section key={category} className="space-y-4">
                <div className="flex items-end justify-between gap-3 border-b border-[#E5D5CA] pb-2.5">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#987C6F]">
                      Menu de Beleza
                    </p>
                    <h2 className="font-serif-elegant text-2xl font-semibold text-[#4A332A] sm:text-3xl">
                      {category}
                    </h2>
                  </div>
                  <span className="rounded-full bg-white/80 border border-[#E8D8CE] px-3 py-1 text-[11px] font-semibold text-[#6D4C3D]">
                    {items.length} {items.length === 1 ? 'opção' : 'opções'}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {items.map((service) => {
                    const hasMaintenance =
                      service.maintenance_price !== null &&
                      service.maintenance_price > 0;
                    const appDeposit = calculateDeposit(
                      service.application_price
                    ).deposit;

                    return (
                      <article
                        key={service.id}
                        className="group relative flex flex-col justify-between rounded-3xl app-surface p-5 transition duration-200 hover:-translate-y-0.5 hover:border-[#D6B8A6]"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <h3 className="font-serif-elegant text-xl font-semibold text-[#4A332A] leading-snug sm:text-2xl">
                              {service.name}
                            </h3>

                            {!hasMaintenance && (
                              <span className="shrink-0 rounded-2xl bg-[#FAF1EB] border border-[#EAD6C9] px-3 py-1.5 text-base font-extrabold tabular-nums text-[#6D4C3D]">
                                {formatCurrency(service.application_price)}
                              </span>
                            )}
                          </div>

                          {service.description && (
                            <p
                              className={`text-xs leading-relaxed ${
                                service.category === 'Pacotes Mensais'
                                  ? 'inline-flex items-center gap-1.5 rounded-full bg-[#FAF0E8] border border-[#E6CFC0] px-3 py-1 font-semibold text-[#6D4C3D]'
                                  : 'text-[#7A5E51]'
                              }`}
                            >
                              {service.category === 'Pacotes Mensais' && (
                                <Sparkles className="h-3.5 w-3.5 text-[#8C5E4A] shrink-0" />
                              )}
                              <span>{service.description}</span>
                            </p>
                          )}

                          {/* Preço Aplicação & Manutenção */}
                          {hasMaintenance && (
                            <div className="grid grid-cols-2 gap-2.5 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setBookingTarget({
                                    service,
                                    procedureType: 'aplicacao',
                                  })
                                }
                                className="rounded-2xl bg-[#FAF3EE] border border-[#EAD9CE] p-3 text-left transition hover:border-[#8C5E4A] hover:bg-[#F5E8DF]"
                              >
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#987C6F]">
                                  Aplicação
                                </span>
                                <span className="mt-0.5 block text-base font-extrabold tabular-nums text-[#4A332A]">
                                  {formatCurrency(service.application_price)}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-[#8C5E4A]">
                                  Sinal 25%:{' '}
                                  {formatCurrency(
                                    calculateDeposit(service.application_price)
                                      .deposit
                                  )}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setBookingTarget({
                                    service,
                                    procedureType: 'manutencao',
                                  })
                                }
                                className="rounded-2xl bg-[#FAF3EE] border border-[#EAD9CE] p-3 text-left transition hover:border-[#8C5E4A] hover:bg-[#F5E8DF]"
                              >
                                <span className="block text-[10px] font-bold uppercase tracking-wider text-[#987C6F]">
                                  Manutenção
                                </span>
                                <span className="mt-0.5 block text-base font-extrabold tabular-nums text-[#4A332A]">
                                  {formatCurrency(service.maintenance_price)}
                                </span>
                                <span className="mt-0.5 block text-[10px] text-[#8C5E4A]">
                                  Sinal 25%:{' '}
                                  {formatCurrency(
                                    calculateDeposit(
                                      service.maintenance_price || 0
                                    ).deposit
                                  )}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Footer row inside card */}
                        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#F1E6DF] pt-3.5">
                          <span className="text-[11px] text-[#8C6D5E]">
                            {hasMaintenance
                              ? 'Escolha aplicação ou manutenção'
                              : `Sinal (25%): ${formatCurrency(appDeposit)}`}
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              setBookingTarget({
                                service,
                                procedureType: hasMaintenance
                                  ? 'aplicacao'
                                  : 'unico',
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4C3D] px-4 py-2 text-xs font-bold text-white shadow-xs hover:bg-[#4A332A] transition"
                          >
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            Agendar
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })
        )}

        {/* Protocolo de Atendimento */}
        <section
          id="protocolo"
          className="rounded-[2rem] app-surface p-6 sm:p-8 space-y-6 relative overflow-hidden"
        >
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex justify-center">
              <DragonflyLineArt className="h-10 w-10 opacity-85" />
            </div>
            <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-[#987C6F]">
              Cuidados &amp; Regras
            </p>
            <h2 className="font-serif-elegant text-2xl font-semibold text-[#4A332A] sm:text-3xl">
              Protocolo de Atendimento
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-serif-elegant text-3xl font-semibold text-[#C69C72]">
                  01
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3E4DA] text-[#6D4C3D]">
                  <CalendarCheck2 className="h-4.5 w-4.5" />
                </div>
              </div>
              <h3 className="text-sm font-bold text-[#4A332A]">Agendamentos</h3>
              <p className="text-xs leading-relaxed text-[#6D4C3D]">
                Agendamentos mediante pagamento de{' '}
                <strong>25% do valor do procedimento</strong> (sinal), sendo o
                mesmo descontado no valor final.
              </p>
            </div>

            <div className="rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-serif-elegant text-3xl font-semibold text-[#C69C72]">
                  02
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3E4DA] text-[#6D4C3D]">
                  <Clock3 className="h-4.5 w-4.5" />
                </div>
              </div>
              <h3 className="text-sm font-bold text-[#4A332A]">Cancelamentos</h3>
              <p className="text-xs leading-relaxed text-[#6D4C3D]">
                Em caso de desistência, avisar com no mínimo{' '}
                <strong>12 horas de antecedência</strong>; caso contrário, não
                será devolvido o valor do sinal.
              </p>
            </div>

            <div className="rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-serif-elegant text-3xl font-semibold text-[#C69C72]">
                  03
                </span>
                <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#F3E4DA] text-[#6D4C3D]">
                  <HeartHandshake className="h-4.5 w-4.5" />
                </div>
              </div>
              <h3 className="text-sm font-bold text-[#4A332A]">Manutenção</h3>
              <p className="text-xs leading-relaxed text-[#6D4C3D]">
                Manutenção de cílios exige pelo menos{' '}
                <strong>40% dos fios</strong>. Cílios com mais de{' '}
                <strong>30 dias</strong> serão cobrados como nova colocação.
              </p>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="pt-4 text-center space-y-3 text-xs text-[#8C6D5E]">
          <div className="flex flex-wrap items-center justify-center gap-3">
            {settings.whatsapp_number && (
              <a
                href={directWhatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EADCD3] px-4 py-2 font-semibold text-[#6D4C3D] hover:border-[#8C5E4A] transition"
              >
                <MessageCircle className="h-3.5 w-3.5 text-emerald-600" />
                Falar no WhatsApp
              </a>
            )}
            {settings.instagram_handle && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EADCD3] px-4 py-2 font-medium text-[#6D4C3D]">
                <Instagram className="h-3.5 w-3.5 text-[#8C5E4A]" />
                {settings.instagram_handle}
              </span>
            )}
            {settings.address && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EADCD3] px-4 py-2 font-medium text-[#6D4C3D]">
                <MapPin className="h-3.5 w-3.5 text-[#8C5E4A]" />
                {settings.address}
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#9E8173]">
            © {new Date().getFullYear()} {settings.studio_name} • Todos os
            direitos reservados
          </p>
        </footer>
      </main>

      {/* Booking Modal */}
      {bookingTarget && (
        <BookingModal
          service={bookingTarget.service}
          initialProcedureType={bookingTarget.procedureType}
          settings={settings}
          onClose={() => setBookingTarget(null)}
        />
      )}
    </div>
  );
};
