import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageCircle,
  Pencil,
  Plus,
  Save,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  createAppointment,
  deleteAppointment,
  deleteStudioService,
  fetchAllServicesAdmin,
  fetchAppointmentsByMonth,
  fetchStudioSettings,
  saveStudioSettings,
  updateAppointmentStatus,
  upsertStudioService,
} from '../services/studioService';
import type { AccessEvaluation } from '../services/subscriptionService';
import {
  SERVICE_CATEGORIES,
  type Appointment,
  type AppointmentStatus,
  type ProcedureType,
  type ServiceCategory,
  type StudioService,
  type StudioSettings,
} from '../types/database';
import { INITIAL_STUDIO_SETTINGS } from '../data/seedServices';
import {
  MONTH_NAMES_PT,
  calculateDeposit,
  formatCurrency,
  formatDateBR,
  formatWhatsAppDisplay,
  getTodayIsoDate,
  sanitizePhoneForWhatsApp,
} from '../utils/format';
import { DragonflyLineArt } from './DecorativeAccents';
import { MasterView } from './MasterView';

type AdminTab = 'dashboard' | 'services' | 'settings' | 'master';

interface StudioAdminPanelProps {
  accessToken: string;
  userEmail: string;
  access: AccessEvaluation;
  onOpenShowcase: () => void;
  onOpenPaywall: () => void;
  onSignOut: () => void;
}

const STATUS_META: Record<
  AppointmentStatus,
  { label: string; pillClass: string }
> = {
  pendente: {
    label: 'Pendente',
    pillClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  sinal_pago: {
    label: 'Sinal Pago',
    pillClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  concluido: {
    label: 'Concluído',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  cancelado: {
    label: 'Cancelado',
    pillClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

export const StudioAdminPanel: React.FC<StudioAdminPanelProps> = ({
  accessToken,
  userEmail,
  access,
  onOpenShowcase,
  onOpenPaywall,
  onSignOut,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');

  // Month/Year filter for Dashboard
  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth());
  const [statusFilter, setStatusFilter] = useState<'todos' | AppointmentStatus>(
    'todos'
  );

  // Data
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [services, setServices] = useState<StudioService[]>([]);
  const [settings, setSettings] = useState<StudioSettings>(
    INITIAL_STUDIO_SETTINGS
  );
  const [loadingDash, setLoadingDash] = useState(true);
  const [loadingServices, setLoadingServices] = useState(true);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Manual Appointment Modal
  const [showManualAptModal, setShowManualAptModal] = useState(false);
  const [aptServiceId, setAptServiceId] = useState('');
  const [aptProcedureType, setAptProcedureType] =
    useState<ProcedureType>('aplicacao');
  const [aptClientName, setAptClientName] = useState('');
  const [aptClientPhone, setAptClientPhone] = useState('');
  const [aptDate, setAptDate] = useState(getTodayIsoDate());
  const [aptShift, setAptShift] = useState('Manhã (09:00)');
  const [aptStatus, setAptStatus] = useState<AppointmentStatus>('sinal_pago');
  const [aptNotes, setAptNotes] = useState('');
  const [savingApt, setSavingApt] = useState(false);

  // Service CRUD Modal
  const [editingService, setEditingService] = useState<StudioService | null>(
    null
  );
  const [showServiceModal, setShowServiceModal] = useState(false);
  const [srvName, setSrvName] = useState('');
  const [srvCategory, setSrvCategory] =
    useState<ServiceCategory>('Extensão de Cílios');
  const [srvAppPrice, setSrvAppPrice] = useState('');
  const [srvMaintPrice, setSrvMaintPrice] = useState('');
  const [srvDescription, setSrvDescription] = useState('');
  const [srvIsActive, setSrvIsActive] = useState(true);
  const [savingService, setSavingService] = useState(false);

  // Settings form state
  const [savingSettings, setSavingSettings] = useState(false);

  const showToast = (msg: string) => {
    setBannerSuccess(msg);
    window.setTimeout(() => setBannerSuccess(null), 3500);
  };

  const loadAppointments = useCallback(async () => {
    setLoadingDash(true);
    setBannerError(null);
    try {
      const list = await fetchAppointmentsByMonth(selectedYear, selectedMonth);
      setAppointments(list);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao carregar agenda.'
      );
    } finally {
      setLoadingDash(false);
    }
  }, [selectedYear, selectedMonth]);

  const loadServicesAndSettings = useCallback(async () => {
    setLoadingServices(true);
    try {
      const [srvList, stg] = await Promise.all([
        fetchAllServicesAdmin(),
        fetchStudioSettings(),
      ]);
      setServices(srvList);
      setSettings(stg);
      if (srvList.length > 0 && !aptServiceId) {
        setAptServiceId(srvList[0].id);
      }
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao carregar serviços.'
      );
    } finally {
      setLoadingServices(false);
    }
  }, [aptServiceId]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  useEffect(() => {
    loadServicesAndSettings();
  }, [loadServicesAndSettings]);

  // Dashboard KPIs
  const kpis = useMemo(() => {
    const valid = appointments.filter((a) => a.status !== 'cancelado');
    const cancelledCount = appointments.length - valid.length;
    const totalRevenue = valid.reduce((acc, a) => acc + a.total_price, 0);
    const depositsReceived = valid
      .filter((a) => a.status === 'sinal_pago' || a.status === 'concluido')
      .reduce((acc, a) => acc + a.deposit_amount, 0);

    const freq = new Map<string, number>();
    for (const a of valid) {
      freq.set(a.service_name, (freq.get(a.service_name) || 0) + 1);
    }
    let topService = '—';
    let topCount = 0;
    for (const [name, count] of freq.entries()) {
      if (count > topCount) {
        topService = name;
        topCount = count;
      }
    }

    return {
      totalCount: valid.length,
      cancelledCount,
      totalRevenue,
      depositsReceived,
      topService,
      topCount,
    };
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    if (statusFilter === 'todos') return appointments;
    return appointments.filter((a) => a.status === statusFilter);
  }, [appointments, statusFilter]);

  // Service selected in manual appointment modal
  const selectedManualService = useMemo(
    () => services.find((s) => s.id === aptServiceId) || services[0] || null,
    [services, aptServiceId]
  );

  const manualPrice = useMemo(() => {
    if (!selectedManualService) return 0;
    if (
      aptProcedureType === 'manutencao' &&
      selectedManualService.maintenance_price
    ) {
      return selectedManualService.maintenance_price;
    }
    return selectedManualService.application_price;
  }, [selectedManualService, aptProcedureType]);

  const handleStatusChange = async (id: string, status: AppointmentStatus) => {
    setBannerError(null);
    try {
      await updateAppointmentStatus(id, status);
      setAppointments((prev) =>
        prev.map((a) => (a.id === id ? { ...a, status } : a))
      );
      showToast(`Status atualizado para "${STATUS_META[status].label}".`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Falha ao atualizar status.'
      );
    }
  };

  const handleDeleteAppointment = async (id: string) => {
    if (!window.confirm('Deseja excluir este atendimento da agenda?')) return;
    try {
      await deleteAppointment(id);
      setAppointments((prev) => prev.filter((a) => a.id !== id));
      showToast('Atendimento removido.');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao excluir atendimento.'
      );
    }
  };

  const handleSaveManualAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedManualService) return;
    setSavingApt(true);
    setBannerError(null);
    try {
      const hasMaint = Boolean(
        selectedManualService.maintenance_price &&
          selectedManualService.maintenance_price > 0
      );
      const effectiveProc: ProcedureType = hasMaint
        ? aptProcedureType === 'manutencao'
          ? 'manutencao'
          : 'aplicacao'
        : 'unico';
      const { deposit } = calculateDeposit(manualPrice);

      await createAppointment({
        service_id: selectedManualService.id.startsWith('srv-')
          ? null
          : selectedManualService.id,
        service_name: selectedManualService.name,
        category: selectedManualService.category,
        procedure_type: effectiveProc,
        client_name: aptClientName.trim(),
        client_whatsapp: aptClientPhone.trim(),
        appointment_date: aptDate,
        appointment_shift: aptShift,
        total_price: manualPrice,
        deposit_amount: deposit,
        status: aptStatus,
        notes: aptNotes.trim() || null,
        accepted_protocol: true,
      });

      setShowManualAptModal(false);
      setAptClientName('');
      setAptClientPhone('');
      setAptNotes('');
      await loadAppointments();
      showToast('Atendimento lançado com sucesso!');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao lançar atendimento.'
      );
    } finally {
      setSavingApt(false);
    }
  };

  // Service CRUD handlers
  const openCreateService = () => {
    setEditingService(null);
    setSrvName('');
    setSrvCategory('Extensão de Cílios');
    setSrvAppPrice('');
    setSrvMaintPrice('');
    setSrvDescription('');
    setSrvIsActive(true);
    setShowServiceModal(true);
  };

  const openEditService = (srv: StudioService) => {
    setEditingService(srv);
    setSrvName(srv.name);
    setSrvCategory(srv.category);
    setSrvAppPrice(String(srv.application_price));
    setSrvMaintPrice(
      srv.maintenance_price !== null ? String(srv.maintenance_price) : ''
    );
    setSrvDescription(srv.description || '');
    setSrvIsActive(srv.is_active);
    setShowServiceModal(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const appPriceNum = Number(srvAppPrice.replace(',', '.'));
    const maintPriceNum = srvMaintPrice.trim()
      ? Number(srvMaintPrice.replace(',', '.'))
      : null;

    if (!Number.isFinite(appPriceNum) || appPriceNum < 0) {
      setBannerError('Informe um preço de aplicação válido.');
      return;
    }
    if (
      maintPriceNum !== null &&
      (!Number.isFinite(maintPriceNum) || maintPriceNum < 0)
    ) {
      setBannerError('Informe um preço de manutenção válido.');
      return;
    }

    setSavingService(true);
    setBannerError(null);
    try {
      await upsertStudioService({
        id: editingService?.id,
        name: srvName,
        category: srvCategory,
        application_price: appPriceNum,
        maintenance_price: maintPriceNum,
        description: srvDescription || null,
        is_active: srvIsActive,
      });
      setShowServiceModal(false);
      await loadServicesAndSettings();
      showToast(
        editingService
          ? 'Serviço atualizado com sucesso!'
          : 'Novo serviço adicionado à vitrine!'
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao salvar serviço.'
      );
    } finally {
      setSavingService(false);
    }
  };

  const handleToggleServiceActive = async (srv: StudioService) => {
    try {
      await upsertStudioService({
        ...srv,
        is_active: !srv.is_active,
      });
      setServices((prev) =>
        prev.map((item) =>
          item.id === srv.id ? { ...item, is_active: !item.is_active } : item
        )
      );
      showToast(
        !srv.is_active
          ? `"${srv.name}" exibido na vitrine.`
          : `"${srv.name}" ocultado da vitrine.`
      );
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao alterar visibilidade.'
      );
    }
  };

  const handleDeleteService = async (srv: StudioService) => {
    if (!window.confirm(`Deseja excluir o serviço "${srv.name}"?`)) return;
    try {
      await deleteStudioService(srv.id);
      setServices((prev) => prev.filter((item) => item.id !== srv.id));
      showToast(`Serviço "${srv.name}" excluído.`);
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao excluir serviço.'
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setBannerError(null);
    try {
      const saved = await saveStudioSettings({
        studio_name: settings.studio_name,
        whatsapp_number: settings.whatsapp_number,
        pix_key: settings.pix_key,
        pix_holder_name: settings.pix_holder_name,
        instagram_handle: settings.instagram_handle,
        address: settings.address,
      });
      setSettings(saved);
      showToast('Configurações do estúdio salvas!');
    } catch (err) {
      setBannerError(
        err instanceof Error ? err.message : 'Erro ao salvar configurações.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const yearOptions = useMemo(() => {
    const base = now.getFullYear();
    return [base - 1, base, base + 1];
  }, [now]);

  return (
    <div className="min-h-[100dvh] pb-16">
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#EADCD3] bg-[#FDF9F6]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white border border-[#EADCD3]">
              <DragonflyLineArt className="h-7 w-7" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-serif-elegant text-lg font-semibold leading-tight text-[#4A332A]">
                Estúdio Ramalho
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#8C6D5E]">
                <span className="truncate max-w-[160px] sm:max-w-[260px]">
                  {userEmail}
                </span>
                {access.isMaster ? (
                  <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-800">
                    Master
                  </span>
                ) : access.status === 'trial' ? (
                  <button
                    type="button"
                    onClick={onOpenPaywall}
                    className="rounded-full bg-sky-50 border border-sky-200 px-2 py-0.5 text-[9px] font-bold text-sky-700 hover:bg-sky-100 transition"
                  >
                    Teste: {access.trialRemainingLabel}
                  </button>
                ) : (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                    Ativo
                    {access.trialRemainingLabel
                      ? ` • ${access.trialRemainingLabel}`
                      : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!access.isMaster && access.status === 'trial' && (
              <button
                type="button"
                onClick={onOpenPaywall}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition"
              >
                <CreditCard className="h-3.5 w-3.5" />
                Assinar Pix
              </button>
            )}
            <button
              type="button"
              onClick={onOpenShowcase}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EADCD3] px-3 py-1.5 text-xs font-semibold text-[#6D4C3D] hover:bg-[#FAF3EE] transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Ver Vitrine</span>
            </button>
            <button
              type="button"
              onClick={onSignOut}
              aria-label="Sair da conta"
              className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#EADCD3] px-3 py-1.5 text-xs font-semibold text-[#6D4C3D] hover:text-rose-600 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto max-w-6xl px-4 pb-2.5 sm:px-6">
          <nav className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'dashboard'
                  ? 'bg-[#6D4C3D] text-white shadow-xs'
                  : 'bg-white/80 text-[#6D4C3D] border border-[#EADCD3] hover:bg-white'
              }`}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              Dashboard &amp; Agenda
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('services')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'services'
                  ? 'bg-[#6D4C3D] text-white shadow-xs'
                  : 'bg-white/80 text-[#6D4C3D] border border-[#EADCD3] hover:bg-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Serviços ({services.length})
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                activeTab === 'settings'
                  ? 'bg-[#6D4C3D] text-white shadow-xs'
                  : 'bg-white/80 text-[#6D4C3D] border border-[#EADCD3] hover:bg-white'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Configurações
            </button>

            {access.isMaster && (
              <button
                type="button"
                onClick={() => setActiveTab('master')}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-2xl px-3.5 py-2 text-xs font-bold transition ${
                  activeTab === 'master'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100'
                }`}
              >
                <Shield className="h-3.5 w-3.5" />
                Master
              </button>
            )}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-6xl px-4 pt-6 space-y-5 sm:px-6">
        {bannerSuccess && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-semibold text-emerald-800">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              {bannerSuccess}
            </span>
            <button
              type="button"
              onClick={() => setBannerSuccess(null)}
              className="text-emerald-700 hover:text-emerald-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {bannerError && (
          <div className="flex items-center justify-between gap-2 rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-rose-700 hover:text-rose-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* ============================================================
            TAB 1: DASHBOARD & AGENDA
           ============================================================ */}
        {activeTab === 'dashboard' && (
          <div className="space-y-5">
            {/* Filter Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-serif-elegant text-2xl font-semibold text-[#4A332A] sm:text-3xl">
                  Atendimentos &amp; Faturamento
                </h1>
                <p className="text-xs text-[#7E6053]">
                  Acompanhe agendamentos, sinais de 25% e receita mensal do
                  estúdio
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Selecionar mês"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(Number(e.target.value))}
                  className="rounded-2xl border border-[#EADCD3] bg-white px-3 py-2 text-xs font-semibold text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                >
                  {MONTH_NAMES_PT.map((label, idx) => (
                    <option key={label} value={idx}>
                      {label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Selecionar ano"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="rounded-2xl border border-[#EADCD3] bg-white px-3 py-2 text-xs font-semibold text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setShowManualAptModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-2xl bg-[#6D4C3D] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#4A332A] transition"
                >
                  <Plus className="h-4 w-4" />
                  Lançar Atendimento
                </button>
              </div>
            </div>

            {/* 4 KPI Cards */}
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-3xl app-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#987C6F]">
                    Atendimentos no Mês
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FAF0E8] text-[#8C5E4A]">
                    <CalendarDays className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-2xl font-black tabular-nums text-[#4A332A]">
                  {kpis.totalCount}
                </p>
                <p className="text-[11px] text-[#8C6D5E]">
                  {kpis.cancelledCount > 0
                    ? `${kpis.cancelledCount} cancelado(s) no período`
                    : `${MONTH_NAMES_PT[selectedMonth]}/${selectedYear}`}
                </p>
              </div>

              <div className="rounded-3xl app-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#987C6F]">
                    Faturamento Estimado
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-2xl font-black tabular-nums text-emerald-700">
                  {formatCurrency(kpis.totalRevenue)}
                </p>
                <p className="text-[11px] text-[#8C6D5E]">
                  Atendimentos ativos e concluídos
                </p>
              </div>

              <div className="rounded-3xl app-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#987C6F]">
                    Sinais (25%) Recebidos
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <Wallet className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-2xl font-black tabular-nums text-sky-700">
                  {formatCurrency(kpis.depositsReceived)}
                </p>
                <p className="text-[11px] text-[#8C6D5E]">
                  Status Sinal Pago + Concluído
                </p>
              </div>

              <div className="rounded-3xl app-surface p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#987C6F]">
                    Mais Procurado
                  </span>
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <Sparkles className="h-4 w-4" />
                  </div>
                </div>
                <p className="truncate text-lg font-extrabold text-[#4A332A]">
                  {kpis.topService}
                </p>
                <p className="text-[11px] text-[#8C6D5E]">
                  {kpis.topCount > 0
                    ? `${kpis.topCount} agendamento(s) no mês`
                    : 'Sem dados no período'}
                </p>
              </div>
            </section>

            {/* Status Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(
                ['todos', 'pendente', 'sinal_pago', 'concluido', 'cancelado'] as const
              ).map((st) => {
                const active = statusFilter === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[#6D4C3D] text-white'
                        : 'bg-white border border-[#EADCD3] text-[#6D4C3D] hover:bg-[#FAF3EE]'
                    }`}
                  >
                    {st === 'todos' ? 'Todos' : STATUS_META[st].label}
                  </button>
                );
              })}
            </div>

            {/* Appointments List */}
            {loadingDash ? (
              <div className="flex flex-col items-center justify-center py-12 gap-2 text-[#6D4C3D]">
                <Loader2 className="h-6 w-6 animate-spin text-[#8C5E4A]" />
                <p className="text-xs">Carregando agenda do mês...</p>
              </div>
            ) : filteredAppointments.length === 0 ? (
              <div className="rounded-3xl app-surface p-10 text-center space-y-2">
                <CalendarDays className="mx-auto h-8 w-8 text-[#C69C72]" />
                <p className="text-sm font-semibold text-[#4A332A]">
                  Nenhum atendimento encontrado em{' '}
                  {MONTH_NAMES_PT[selectedMonth]}/{selectedYear}
                </p>
                <p className="text-xs text-[#8C6D5E]">
                  Novos agendamentos feitos pela vitrine aparecerão aqui
                  automaticamente ou você pode lançar manualmente.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredAppointments.map((apt) => {
                  const meta = STATUS_META[apt.status];
                  const clientWa = sanitizePhoneForWhatsApp(
                    apt.client_whatsapp
                  );
                  return (
                    <div
                      key={apt.id}
                      className="rounded-3xl app-surface p-4 sm:p-5 space-y-3"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-[#4A332A]">
                              {apt.client_name}
                            </span>
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.pillClass}`}
                            >
                              {meta.label}
                            </span>
                          </div>

                          <p className="text-xs font-semibold text-[#6D4C3D]">
                            {apt.service_name}
                            {apt.procedure_type !== 'unico'
                              ? ` • ${
                                  apt.procedure_type === 'manutencao'
                                    ? 'Manutenção'
                                    : 'Aplicação'
                                }`
                              : ''}{' '}
                            <span className="font-normal text-[#987C6F]">
                              ({apt.category})
                            </span>
                          </p>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#8C6D5E]">
                            <span className="inline-flex items-center gap-1">
                              <CalendarDays className="h-3.5 w-3.5 text-[#8C5E4A]" />
                              {formatDateBR(apt.appointment_date)}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#8C5E4A]" />
                              {apt.appointment_shift}
                            </span>
                            {apt.client_whatsapp && (
                              <a
                                href={
                                  clientWa ? `https://wa.me/${clientWa}` : '#'
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                {formatWhatsAppDisplay(apt.client_whatsapp)}
                              </a>
                            )}
                          </div>

                          {apt.notes && (
                            <p className="text-[11px] italic text-[#8C6D5E]">
                              Obs.: {apt.notes}
                            </p>
                          )}
                        </div>

                        <div className="flex sm:flex-col sm:items-end justify-between gap-1 rounded-2xl bg-[#FAF3EE] border border-[#EADCD3] px-3.5 py-2.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-[#987C6F]">
                            Total / Sinal 25%
                          </span>
                          <div className="text-right">
                            <p className="text-sm font-black tabular-nums text-[#4A332A]">
                              {formatCurrency(apt.total_price)}
                            </p>
                            <p className="text-[11px] font-semibold tabular-nums text-[#8C5E4A]">
                              Sinal: {formatCurrency(apt.deposit_amount)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Quick status action buttons */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F1E6DF] pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              'pendente',
                              'sinal_pago',
                              'concluido',
                              'cancelado',
                            ] as AppointmentStatus[]
                          ).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleStatusChange(apt.id, st)}
                              className={`rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                                apt.status === st
                                  ? 'border-[#6D4C3D] bg-[#6D4C3D] text-white'
                                  : 'border-[#EADCD3] bg-white text-[#6D4C3D] hover:bg-[#FAF3EE]'
                              }`}
                            >
                              {STATUS_META[st].label}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteAppointment(apt.id)}
                          aria-label="Excluir atendimento"
                          className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Excluir
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 2: CRUD DE SERVIÇOS
           ============================================================ */}
        {activeTab === 'services' && (
          <div className="space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="font-serif-elegant text-2xl font-semibold text-[#4A332A] sm:text-3xl">
                  Catálogo de Serviços
                </h1>
                <p className="text-xs text-[#7E6053]">
                  Crie, edite valores (ex.: Lash Lifting, Brow Lamination), crie
                  promoções ou oculte procedimentos da vitrine
                </p>
              </div>

              <button
                type="button"
                onClick={openCreateService}
                className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#6D4C3D] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#4A332A] transition"
              >
                <Plus className="h-4 w-4" />
                Novo Serviço
              </button>
            </div>

            {loadingServices ? (
              <div className="flex justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-[#8C5E4A]" />
              </div>
            ) : (
              <div className="space-y-6">
                {SERVICE_CATEGORIES.map((category) => {
                  const list = services.filter((s) => s.category === category);
                  return (
                    <section key={category} className="space-y-3">
                      <div className="flex items-center justify-between border-b border-[#E5D5CA] pb-2">
                        <h2 className="font-serif-elegant text-xl font-semibold text-[#4A332A]">
                          {category}
                        </h2>
                        <span className="text-xs font-semibold text-[#8C6D5E]">
                          {list.length} item(ns)
                        </span>
                      </div>

                      {list.length === 0 ? (
                        <p className="rounded-2xl bg-white/70 border border-dashed border-[#DFC9BC] p-4 text-xs text-[#987C6F]">
                          Nenhum serviço cadastrado nesta categoria.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          {list.map((srv) => (
                            <div
                              key={srv.id}
                              className={`rounded-3xl app-surface p-4 flex flex-col justify-between gap-3 ${
                                !srv.is_active ? 'opacity-65' : ''
                              }`}
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <h3 className="text-sm font-bold text-[#4A332A]">
                                      {srv.name}
                                    </h3>
                                    {srv.description && (
                                      <p className="mt-0.5 text-[11px] text-[#7E6053]">
                                        {srv.description}
                                      </p>
                                    )}
                                  </div>
                                  <span
                                    className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                      srv.is_active
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : 'bg-stone-100 text-stone-600 border-stone-200'
                                    }`}
                                  >
                                    {srv.is_active ? 'Ativo' : 'Oculto'}
                                  </span>
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                                  <span className="rounded-xl bg-[#FAF3EE] border border-[#EADCD3] px-2.5 py-1 font-bold text-[#4A332A]">
                                    Aplicação:{' '}
                                    {formatCurrency(srv.application_price)}
                                  </span>
                                  {srv.maintenance_price !== null &&
                                    srv.maintenance_price > 0 && (
                                      <span className="rounded-xl bg-[#FAF3EE] border border-[#EADCD3] px-2.5 py-1 font-bold text-[#6D4C3D]">
                                        Manutenção:{' '}
                                        {formatCurrency(srv.maintenance_price)}
                                      </span>
                                    )}
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-2 border-t border-[#F1E6DF] pt-2.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleServiceActive(srv)}
                                  className="inline-flex items-center gap-1 rounded-xl app-pill px-2.5 py-1.5 text-[11px] font-semibold text-[#6D4C3D] hover:bg-[#F3E5DC] transition"
                                >
                                  {srv.is_active ? (
                                    <>
                                      <EyeOff className="h-3.5 w-3.5" />
                                      Ocultar
                                    </>
                                  ) : (
                                    <>
                                      <Eye className="h-3.5 w-3.5" />
                                      Ativar
                                    </>
                                  )}
                                </button>

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditService(srv)}
                                    className="inline-flex items-center gap-1 rounded-xl bg-[#FAF3EE] border border-[#EADCD3] px-3 py-1.5 text-[11px] font-bold text-[#4A332A] hover:border-[#6D4C3D] transition"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteService(srv)}
                                    className="inline-flex items-center gap-1 rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 transition"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ============================================================
            TAB 3: CONFIGURAÇÕES DO ESTÚDIO
           ============================================================ */}
        {activeTab === 'settings' && (
          <div className="max-w-2xl space-y-5">
            <div>
              <h1 className="font-serif-elegant text-2xl font-semibold text-[#4A332A] sm:text-3xl">
                Configurações Rápidas do Estúdio
              </h1>
              <p className="text-xs text-[#7E6053]">
                Configure o WhatsApp de recebimento dos agendamentos e a chave
                Pix exibida para as clientes pagarem o sinal de 25%
              </p>
            </div>

            <form
              onSubmit={handleSaveSettings}
              className="rounded-3xl app-surface p-5 sm:p-6 space-y-4"
            >
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Nome do Estúdio
                </label>
                <input
                  type="text"
                  required
                  value={settings.studio_name}
                  onChange={(e) =>
                    setSettings({ ...settings, studio_name: e.target.value })
                  }
                  className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    WhatsApp de Agendamentos (com DDD)
                  </label>
                  <input
                    type="tel"
                    required
                    value={settings.whatsapp_number}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        whatsapp_number: e.target.value,
                      })
                    }
                    placeholder="5511999999999"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                  />
                  <p className="text-[11px] text-[#987C6F]">
                    As clientes serão redirecionadas para este número após
                    solicitar o agendamento.
                  </p>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Instagram
                  </label>
                  <input
                    type="text"
                    value={settings.instagram_handle}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        instagram_handle: e.target.value,
                      })
                    }
                    placeholder="@estudioramalho"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Chave Pix do Estúdio (Sinais 25%)
                  </label>
                  <input
                    type="text"
                    value={settings.pix_key}
                    onChange={(e) =>
                      setSettings({ ...settings, pix_key: e.target.value })
                    }
                    placeholder="CPF, E-mail, Telefone ou Chave Aleatória"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Nome do Favorecido Pix
                  </label>
                  <input
                    type="text"
                    value={settings.pix_holder_name}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        pix_holder_name: e.target.value,
                      })
                    }
                    placeholder="Nome exibido no banco"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Endereço ou Informação de Atendimento
                </label>
                <input
                  type="text"
                  value={settings.address}
                  onChange={(e) =>
                    setSettings({ ...settings, address: e.target.value })
                  }
                  placeholder="Ex.: Rua das Flores, 120 — Atendimento com hora marcada"
                  className="w-full rounded-2xl border border-[#EADCD3] bg-[#FDF9F6] px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:bg-white focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] px-6 py-3 text-xs font-bold text-white shadow-md hover:bg-[#4A332A] transition disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Salvar Configurações</span>
              </button>
            </form>
          </div>
        )}

        {/* ============================================================
            TAB 4: PAINEL MASTER (EXCLUSIVO jonatan.jc1919@gmail.com)
           ============================================================ */}
        {activeTab === 'master' && access.isMaster && (
          <div className="max-w-3xl">
            <MasterView accessToken={accessToken} />
          </div>
        )}
      </main>

      {/* ============================================================
          MODAL: LANÇAR ATENDIMENTO MANUAL
         ============================================================ */}
      {showManualAptModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#3B261E]/45 backdrop-blur-xs p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] sm:rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EADCD3] pb-3">
              <h2 className="font-serif-elegant text-2xl font-semibold text-[#4A332A]">
                Lançar Atendimento
              </h2>
              <button
                type="button"
                onClick={() => setShowManualAptModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#EADCD3] text-[#6D4C3D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManualAppointment} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Procedimento *
                </label>
                <select
                  value={selectedManualService?.id || ''}
                  onChange={(e) => {
                    setAptServiceId(e.target.value);
                    setAptProcedureType('aplicacao');
                  }}
                  className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.category}) —{' '}
                      {formatCurrency(s.application_price)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedManualService?.maintenance_price &&
                selectedManualService.maintenance_price > 0 && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAptProcedureType('aplicacao')}
                      className={`rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                        aptProcedureType !== 'manutencao'
                          ? 'border-[#6D4C3D] bg-[#6D4C3D] text-white'
                          : 'border-[#EADCD3] bg-white text-[#6D4C3D]'
                      }`}
                    >
                      Aplicação (
                      {formatCurrency(selectedManualService.application_price)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAptProcedureType('manutencao')}
                      className={`rounded-2xl border px-3 py-2 text-xs font-bold transition ${
                        aptProcedureType === 'manutencao'
                          ? 'border-[#6D4C3D] bg-[#6D4C3D] text-white'
                          : 'border-[#EADCD3] bg-white text-[#6D4C3D]'
                      }`}
                    >
                      Manutenção (
                      {formatCurrency(selectedManualService.maintenance_price)})
                    </button>
                  </div>
                )}

              <div className="rounded-2xl bg-[#FAF0E8] border border-[#E5D3C7] px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="text-[#6D4C3D]">
                  Total: <strong>{formatCurrency(manualPrice)}</strong>
                </span>
                <span className="font-bold text-[#8C5E4A]">
                  Sinal 25%:{' '}
                  {formatCurrency(calculateDeposit(manualPrice).deposit)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Nome da Cliente *
                  </label>
                  <input
                    type="text"
                    required
                    value={aptClientName}
                    onChange={(e) => setAptClientName(e.target.value)}
                    placeholder="Ex.: Beatriz Lima"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={aptClientPhone}
                    onChange={(e) => setAptClientPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Data *
                  </label>
                  <input
                    type="date"
                    required
                    value={aptDate}
                    onChange={(e) => setAptDate(e.target.value)}
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Horário / Turno *
                  </label>
                  <input
                    type="text"
                    required
                    value={aptShift}
                    onChange={(e) => setAptShift(e.target.value)}
                    placeholder="Ex.: Tarde (14:30)"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Status Inicial
                  </label>
                  <select
                    value={aptStatus}
                    onChange={(e) =>
                      setAptStatus(e.target.value as AppointmentStatus)
                    }
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="sinal_pago">Sinal Pago</option>
                    <option value="concluido">Concluído</option>
                    <option value="cancelado">Cancelado</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Observação
                  </label>
                  <input
                    type="text"
                    value={aptNotes}
                    onChange={(e) => setAptNotes(e.target.value)}
                    placeholder="Opcional"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingApt}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] py-3 text-xs font-bold text-white hover:bg-[#4A332A] transition disabled:opacity-60"
              >
                {savingApt ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>Salvar Atendimento</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL: CRIAR / EDITAR SERVIÇO
         ============================================================ */}
      {showServiceModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#3B261E]/45 backdrop-blur-xs p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] sm:rounded-3xl bg-[#FDF9F6] border border-[#EADCD3] p-5 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-[#EADCD3] pb-3">
              <div className="flex items-center gap-2">
                <Edit3 className="h-4.5 w-4.5 text-[#8C5E4A]" />
                <h2 className="font-serif-elegant text-2xl font-semibold text-[#4A332A]">
                  {editingService ? 'Editar Serviço' : 'Novo Serviço'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowServiceModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-[#EADCD3] text-[#6D4C3D]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveService} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Nome do Procedimento *
                </label>
                <input
                  type="text"
                  required
                  value={srvName}
                  onChange={(e) => setSrvName(e.target.value)}
                  placeholder="Ex.: Volume Brasileiro, Lash Lifting..."
                  className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Categoria *
                </label>
                <select
                  value={srvCategory}
                  onChange={(e) =>
                    setSrvCategory(e.target.value as ServiceCategory)
                  }
                  className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                >
                  {SERVICE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Preço Aplicação / Único (R$) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={srvAppPrice}
                    onChange={(e) => setSrvAppPrice(e.target.value)}
                    placeholder="Ex.: 130.00"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-semibold text-[#4A332A]">
                    Preço Manutenção (R$, opcional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={srvMaintPrice}
                    onChange={(e) => setSrvMaintPrice(e.target.value)}
                    placeholder="Deixe vazio se não houver"
                    className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-semibold text-[#4A332A]">
                  Descrição / Observação
                </label>
                <textarea
                  rows={2}
                  value={srvDescription}
                  onChange={(e) => setSrvDescription(e.target.value)}
                  placeholder='Ex.: "Incluso 01 buço no pacote"'
                  className="w-full rounded-2xl border border-[#EADCD3] bg-white px-3.5 py-2.5 text-sm text-[#4A332A] focus:border-[#6D4C3D] focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2.5 rounded-2xl bg-[#FAF3EE] border border-[#EADCD3] px-3.5 py-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={srvIsActive}
                  onChange={(e) => setSrvIsActive(e.target.checked)}
                  className="h-4 w-4 accent-[#6D4C3D]"
                />
                <span className="text-xs font-semibold text-[#4A332A]">
                  Exibir serviço ativo na vitrine pública
                </span>
              </label>

              <button
                type="submit"
                disabled={savingService}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#6D4C3D] py-3 text-xs font-bold text-white hover:bg-[#4A332A] transition disabled:opacity-60"
              >
                {savingService ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                <span>
                  {editingService ? 'Salvar Alterações' : 'Criar Serviço'}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
