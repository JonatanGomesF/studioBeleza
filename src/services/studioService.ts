import {
  INITIAL_SEED_SERVICES,
  INITIAL_STUDIO_SETTINGS,
} from '../data/seedServices';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  Appointment,
  AppointmentStatus,
  ProcedureType,
  ServiceCategory,
  StudioService,
  StudioSettings,
} from '../types/database';

const LS_SERVICES_KEY = 'estudio_ramalho_demo_services_v1';
const LS_APPOINTMENTS_KEY = 'estudio_ramalho_demo_appointments_v1';
const LS_SETTINGS_KEY = 'estudio_ramalho_demo_settings_v1';

function readDemoServices(): StudioService[] {
  try {
    const raw = localStorage.getItem(LS_SERVICES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StudioService[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  localStorage.setItem(LS_SERVICES_KEY, JSON.stringify(INITIAL_SEED_SERVICES));
  return INITIAL_SEED_SERVICES;
}

function writeDemoServices(services: StudioService[]): void {
  localStorage.setItem(LS_SERVICES_KEY, JSON.stringify(services));
}

function buildInitialDemoAppointments(): Appointment[] {
  const now = new Date();
  const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  return [
    {
      id: 'apt-demo-1',
      service_id: 'srv-volume-brasileiro',
      service_name: 'Volume Brasileiro',
      category: 'Extensão de Cílios',
      procedure_type: 'aplicacao',
      client_name: 'Mariana Souza',
      client_whatsapp: '11988776655',
      appointment_date: `${ym}-05`,
      appointment_shift: 'Manhã (09:00)',
      total_price: 130,
      deposit_amount: 32.5,
      status: 'concluido',
      notes: 'Primeira aplicação.',
      accepted_protocol: true,
      created_at: new Date(now.getTime() - 5 * 86400_000).toISOString(),
    },
    {
      id: 'apt-demo-2',
      service_id: 'srv-fox-eyes',
      service_name: 'Fox Eyes',
      category: 'Extensão de Cílios',
      procedure_type: 'aplicacao',
      client_name: 'Camila Ferreira',
      client_whatsapp: '11977665544',
      appointment_date: `${ym}-12`,
      appointment_shift: 'Tarde (14:30)',
      total_price: 150,
      deposit_amount: 37.5,
      status: 'sinal_pago',
      notes: 'Comprovante Pix enviado no WhatsApp.',
      accepted_protocol: true,
      created_at: new Date(now.getTime() - 2 * 86400_000).toISOString(),
    },
    {
      id: 'apt-demo-3',
      service_id: 'srv-pacote-2-henna',
      service_name: '2 Design com Henna',
      category: 'Pacotes Mensais',
      procedure_type: 'unico',
      client_name: 'Juliana Mendes',
      client_whatsapp: '11966554433',
      appointment_date: `${ym}-18`,
      appointment_shift: 'Tarde (16:00)',
      total_price: 85,
      deposit_amount: 21.25,
      status: 'pendente',
      notes: 'Incluso 01 buço no pacote.',
      accepted_protocol: true,
      created_at: new Date(now.getTime() - 86400_000).toISOString(),
    },
  ];
}

function readDemoAppointments(): Appointment[] {
  try {
    const raw = localStorage.getItem(LS_APPOINTMENTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Appointment[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  const initial = buildInitialDemoAppointments();
  localStorage.setItem(LS_APPOINTMENTS_KEY, JSON.stringify(initial));
  return initial;
}

function writeDemoAppointments(appointments: Appointment[]): void {
  localStorage.setItem(LS_APPOINTMENTS_KEY, JSON.stringify(appointments));
}

function readDemoSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(LS_SETTINGS_KEY);
    if (raw) {
      return { ...INITIAL_STUDIO_SETTINGS, ...(JSON.parse(raw) as Partial<StudioSettings>) };
    }
  } catch {
    // ignore
  }
  localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(INITIAL_STUDIO_SETTINGS));
  return INITIAL_STUDIO_SETTINGS;
}

function writeDemoSettings(settings: StudioSettings): void {
  localStorage.setItem(LS_SETTINGS_KEY, JSON.stringify(settings));
}

// ============================================================================
// SERVICES
// ============================================================================

export async function fetchPublicServices(): Promise<StudioService[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoServices()
      .filter((s) => s.is_active)
      .sort((a, b) => a.sort_order - b.sort_order);
  }

  const { data, error } = await supabase
    .from('services')
    .select('*')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Erro ao carregar serviços: ${error.message}`);
  }

  return (data || []).map((row) => ({
    ...row,
    application_price: Number(row.application_price),
    maintenance_price:
      row.maintenance_price !== null && row.maintenance_price !== undefined
        ? Number(row.maintenance_price)
        : null,
  })) as StudioService[];
}

export async function fetchAllServicesAdmin(): Promise<StudioService[]> {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoServices().sort((a, b) => a.sort_order - b.sort_order);
  }

  const { data, error } = await supabase
    .from('services')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (error) {
    throw new Error(`Erro ao carregar serviços: ${error.message}`);
  }

  return (data || []).map((row) => ({
    ...row,
    application_price: Number(row.application_price),
    maintenance_price:
      row.maintenance_price !== null && row.maintenance_price !== undefined
        ? Number(row.maintenance_price)
        : null,
  })) as StudioService[];
}

export interface UpsertServiceInput {
  id?: string;
  name: string;
  category: ServiceCategory;
  application_price: number;
  maintenance_price: number | null;
  description: string | null;
  is_active: boolean;
  sort_order?: number;
}

export async function upsertStudioService(
  input: UpsertServiceInput
): Promise<StudioService> {
  if (!isSupabaseConfigured || !supabase) {
    const list = readDemoServices();
    if (input.id) {
      const updated = list.map((s) =>
        s.id === input.id
          ? {
              ...s,
              name: input.name.trim(),
              category: input.category,
              application_price: input.application_price,
              maintenance_price: input.maintenance_price,
              description: input.description?.trim() || null,
              is_active: input.is_active,
              updated_at: new Date().toISOString(),
            }
          : s
      );
      writeDemoServices(updated);
      const found = updated.find((s) => s.id === input.id);
      if (!found) throw new Error('Serviço não encontrado.');
      return found;
    }

    const created: StudioService = {
      id: `srv-${Date.now()}`,
      name: input.name.trim(),
      category: input.category,
      application_price: input.application_price,
      maintenance_price: input.maintenance_price,
      description: input.description?.trim() || null,
      is_active: input.is_active,
      sort_order: input.sort_order ?? list.length + 1,
      created_at: new Date().toISOString(),
    };
    writeDemoServices([...list, created]);
    return created;
  }

  const payload = {
    name: input.name.trim(),
    category: input.category,
    application_price: input.application_price,
    maintenance_price: input.maintenance_price,
    description: input.description?.trim() || null,
    is_active: input.is_active,
    ...(input.sort_order !== undefined ? { sort_order: input.sort_order } : {}),
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('services')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single();

    if (error) throw new Error(`Erro ao atualizar serviço: ${error.message}`);
    return {
      ...data,
      application_price: Number(data.application_price),
      maintenance_price:
        data.maintenance_price !== null ? Number(data.maintenance_price) : null,
    } as StudioService;
  }

  const { data, error } = await supabase
    .from('services')
    .insert({ ...payload, sort_order: input.sort_order ?? 99 })
    .select('*')
    .single();

  if (error) throw new Error(`Erro ao criar serviço: ${error.message}`);
  return {
    ...data,
    application_price: Number(data.application_price),
    maintenance_price:
      data.maintenance_price !== null ? Number(data.maintenance_price) : null,
  } as StudioService;
}

export async function deleteStudioService(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const next = readDemoServices().filter((s) => s.id !== id);
    writeDemoServices(next);
    return;
  }

  const { error } = await supabase.from('services').delete().eq('id', id);
  if (error) throw new Error(`Erro ao excluir serviço: ${error.message}`);
}

// ============================================================================
// APPOINTMENTS
// ============================================================================

export interface CreateAppointmentInput {
  service_id: string | null;
  service_name: string;
  category: ServiceCategory;
  procedure_type: ProcedureType;
  client_name: string;
  client_whatsapp: string;
  appointment_date: string;
  appointment_shift: string;
  total_price: number;
  deposit_amount: number;
  status?: AppointmentStatus;
  notes?: string | null;
  accepted_protocol: boolean;
}

export async function createAppointment(
  input: CreateAppointmentInput
): Promise<Appointment> {
  const safeStatus: AppointmentStatus = input.status || 'pendente';

  if (!isSupabaseConfigured || !supabase) {
    const list = readDemoAppointments();
    const created: Appointment = {
      id: `apt-${Date.now()}`,
      service_id: input.service_id,
      service_name: input.service_name,
      category: input.category,
      procedure_type: input.procedure_type,
      client_name: input.client_name.trim(),
      client_whatsapp: input.client_whatsapp.trim(),
      appointment_date: input.appointment_date,
      appointment_shift: input.appointment_shift,
      total_price: input.total_price,
      deposit_amount: input.deposit_amount,
      status: safeStatus,
      notes: input.notes?.trim() || null,
      accepted_protocol: input.accepted_protocol,
      created_at: new Date().toISOString(),
    };
    writeDemoAppointments([created, ...list]);
    return created;
  }

  const payload = {
    service_id: input.service_id,
    service_name: input.service_name,
    category: input.category,
    procedure_type: input.procedure_type,
    client_name: input.client_name.trim(),
    client_whatsapp: input.client_whatsapp.trim(),
    appointment_date: input.appointment_date,
    appointment_shift: input.appointment_shift,
    total_price: input.total_price,
    deposit_amount: input.deposit_amount,
    status: safeStatus,
    notes: input.notes?.trim() || null,
    accepted_protocol: input.accepted_protocol,
  };

  // Public anon insert doesn't have SELECT permission on appointments under RLS,
  // so insert without returning if anonymous; return synthesized record cleanly.
  const { error } = await supabase.from('appointments').insert(payload);

  if (error) {
    throw new Error(`Erro ao registrar agendamento: ${error.message}`);
  }

  return {
    ...payload,
    id: `apt-${Date.now()}`,
    created_at: new Date().toISOString(),
  };
}

export async function fetchAppointmentsByMonth(
  year: number,
  monthZeroBased: number
): Promise<Appointment[]> {
  const monthStr = String(monthZeroBased + 1).padStart(2, '0');
  const startDate = `${year}-${monthStr}-01`;
  const lastDay = new Date(year, monthZeroBased + 1, 0).getDate();
  const endDate = `${year}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

  if (!isSupabaseConfigured || !supabase) {
    return readDemoAppointments()
      .filter(
        (a) => a.appointment_date >= startDate && a.appointment_date <= endDate
      )
      .sort((a, b) => b.appointment_date.localeCompare(a.appointment_date));
  }

  const { data, error } = await supabase
    .from('appointments')
    .select('*')
    .gte('appointment_date', startDate)
    .lte('appointment_date', endDate)
    .order('appointment_date', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(`Erro ao carregar atendimentos: ${error.message}`);
  }

  return (data || []).map((row) => ({
    ...row,
    total_price: Number(row.total_price),
    deposit_amount: Number(row.deposit_amount),
  })) as Appointment[];
}

export async function updateAppointmentStatus(
  id: string,
  status: AppointmentStatus
): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const next = readDemoAppointments().map((a) =>
      a.id === id ? { ...a, status, updated_at: new Date().toISOString() } : a
    );
    writeDemoAppointments(next);
    return;
  }

  const { error } = await supabase
    .from('appointments')
    .update({ status })
    .eq('id', id);

  if (error) {
    throw new Error(`Erro ao atualizar status: ${error.message}`);
  }
}

export async function deleteAppointment(id: string): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    const next = readDemoAppointments().filter((a) => a.id !== id);
    writeDemoAppointments(next);
    return;
  }

  const { error } = await supabase.from('appointments').delete().eq('id', id);
  if (error) {
    throw new Error(`Erro ao excluir atendimento: ${error.message}`);
  }
}

// ============================================================================
// STUDIO SETTINGS
// ============================================================================

export async function fetchStudioSettings(): Promise<StudioSettings> {
  if (!isSupabaseConfigured || !supabase) {
    return readDemoSettings();
  }

  const { data, error } = await supabase
    .from('studio_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) {
    throw new Error(`Erro ao carregar configurações: ${error.message}`);
  }

  if (!data) return INITIAL_STUDIO_SETTINGS;
  return data as StudioSettings;
}

export async function saveStudioSettings(
  updates: Partial<Omit<StudioSettings, 'id'>>
): Promise<StudioSettings> {
  if (!isSupabaseConfigured || !supabase) {
    const merged: StudioSettings = {
      ...readDemoSettings(),
      ...updates,
      id: 1,
      updated_at: new Date().toISOString(),
    };
    writeDemoSettings(merged);
    return merged;
  }

  const { data, error } = await supabase
    .from('studio_settings')
    .upsert({ id: 1, ...updates }, { onConflict: 'id' })
    .select('*')
    .single();

  if (error) {
    throw new Error(`Erro ao salvar configurações: ${error.message}`);
  }

  return data as StudioSettings;
}
