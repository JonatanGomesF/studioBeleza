export type ServiceCategory =
  | 'Extensão de Cílios'
  | 'Sobrancelhas'
  | 'Outros'
  | 'Pacotes Mensais';

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'Extensão de Cílios',
  'Sobrancelhas',
  'Outros',
  'Pacotes Mensais',
];

export interface StudioService {
  id: string;
  name: string;
  category: ServiceCategory;
  application_price: number;
  maintenance_price: number | null;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export type ProcedureType = 'aplicacao' | 'manutencao' | 'unico';

export type AppointmentStatus =
  | 'pendente'
  | 'sinal_pago'
  | 'concluido'
  | 'cancelado';

export interface Appointment {
  id: string;
  service_id: string | null;
  service_name: string;
  category: ServiceCategory;
  procedure_type: ProcedureType;
  client_name: string;
  client_whatsapp: string;
  appointment_date: string; // YYYY-MM-DD
  appointment_shift: string; // Manhã | Tarde | Noite | HH:mm
  total_price: number;
  deposit_amount: number;
  status: AppointmentStatus;
  notes: string | null;
  accepted_protocol: boolean;
  created_at: string;
  updated_at?: string;
}

export interface StudioSettings {
  id: number;
  studio_name: string;
  whatsapp_number: string;
  pix_key: string;
  pix_holder_name: string;
  instagram_handle: string;
  address: string;
  updated_at?: string;
}

export type SubscriptionStatus = 'active' | 'trial' | 'expired';

export interface UserSubscription {
  user_id: string;
  email: string;
  display_name: string | null;
  status: SubscriptionStatus;
  trial_ends_at: string | null;
  paid_at: string | null;
  subscription_expires_at: string | null;
  amount_paid: number | null;
  mp_payment_id: string | null;
  mp_qr_code: string | null;
  mp_qr_code_base64: string | null;
  created_at?: string;
  updated_at?: string;
}
