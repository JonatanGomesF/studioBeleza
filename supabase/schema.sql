-- ============================================================================
-- ESTÚDIO RAMALHO — BELEZA & ESTÉTICA
-- Script SQL completo para Supabase (Tabelas, Triggers, RLS e Seed Inicial)
-- Execute no SQL Editor do seu projeto Supabase.
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. FUNÇÃO AUXILIAR DE UPDATED_AT
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. TABELA: services (Catálogo de Serviços)
-- ----------------------------------------------------------------------------
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null check (
    category in ('Extensão de Cílios', 'Sobrancelhas', 'Outros', 'Pacotes Mensais')
  ),
  application_price numeric(10, 2) not null check (application_price >= 0),
  maintenance_price numeric(10, 2) check (maintenance_price is null or maintenance_price >= 0),
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_services_category_sort
  on public.services (category, sort_order, name);

drop trigger if exists trg_services_updated_at on public.services;
create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. TABELA: appointments (Agendamentos & Atendimentos)
-- ----------------------------------------------------------------------------
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete set null,
  service_name text not null,
  category text not null check (
    category in ('Extensão de Cílios', 'Sobrancelhas', 'Outros', 'Pacotes Mensais')
  ),
  procedure_type text not null default 'aplicacao' check (
    procedure_type in ('aplicacao', 'manutencao', 'unico')
  ),
  client_name text not null,
  client_whatsapp text not null,
  appointment_date date not null,
  appointment_shift text not null,
  total_price numeric(10, 2) not null check (total_price >= 0),
  deposit_amount numeric(10, 2) not null check (deposit_amount >= 0),
  status text not null default 'pendente' check (
    status in ('pendente', 'sinal_pago', 'concluido', 'cancelado')
  ),
  notes text,
  accepted_protocol boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_appointments_date_status
  on public.appointments (appointment_date desc, status);

drop trigger if exists trg_appointments_updated_at on public.appointments;
create trigger trg_appointments_updated_at
  before update on public.appointments
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TABELA: studio_settings (Configurações do Estúdio — Singleton id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.studio_settings (
  id integer primary key default 1 check (id = 1),
  studio_name text not null default 'Estúdio Ramalho — Beleza & Estética',
  whatsapp_number text not null default '5511999999999',
  pix_key text not null default '',
  pix_holder_name text not null default 'Estúdio Ramalho',
  instagram_handle text not null default '@estudioramalho',
  address text not null default 'Atendimento com hora marcada',
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_studio_settings_updated_at on public.studio_settings;
create trigger trg_studio_settings_updated_at
  before update on public.studio_settings
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. TABELA: subscriptions (Controle de Assinaturas Pix & Painel Master)
-- ----------------------------------------------------------------------------
create table if not exists public.subscriptions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text,
  status text not null default 'expired' check (
    status in ('active', 'trial', 'expired')
  ),
  trial_ends_at timestamptz,
  paid_at timestamptz,
  subscription_expires_at timestamptz,
  amount_paid numeric(10, 2),
  mp_payment_id text,
  mp_qr_code text,
  mp_qr_code_base64 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_subscriptions_email
  on public.subscriptions (lower(email));

drop trigger if exists trg_subscriptions_updated_at on public.subscriptions;
create trigger trg_subscriptions_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- Trigger automático: todo novo usuário criado no Auth entra na tabela subscriptions
-- ganhando automaticamente 3 dias de teste grátis (exceto o e-mail Master jonatan.jc1919@gmail.com)
create or replace function public.handle_new_user_subscription()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(new.email, ''));
  v_name text := coalesce(
    new.raw_user_meta_data ->> 'display_name',
    new.raw_user_meta_data ->> 'full_name',
    split_part(v_email, '@', 1)
  );
  v_is_master boolean := (v_email = 'jonatan.jc1919@gmail.com');
  v_status text := case when v_is_master then 'active' else 'trial' end;
  v_trial_ends_at timestamptz := case
    when v_is_master then null
    else now() + interval '3 days'
  end;
begin
  insert into public.subscriptions (user_id, email, display_name, status, trial_ends_at)
  values (new.id, v_email, v_name, v_status, v_trial_ends_at)
  on conflict (user_id) do update
    set email = excluded.email,
        display_name = coalesce(public.subscriptions.display_name, excluded.display_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_subscription on auth.users;
create trigger on_auth_user_created_subscription
  after insert on auth.users
  for each row execute function public.handle_new_user_subscription();

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------
alter table public.services enable row level security;
alter table public.appointments enable row level security;
alter table public.studio_settings enable row level security;
alter table public.subscriptions enable row level security;

-- Helper: verifica se o usuário autenticado tem acesso ativo/trial válido ou é Master
create or replace function public.has_valid_studio_access()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from auth.users u
    left join public.subscriptions s on s.user_id = u.id
    where u.id = auth.uid()
      and (
        lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com'
        or (
          s.status = 'active'
          and (s.subscription_expires_at is null or s.subscription_expires_at > now())
        )
        or (
          s.status = 'trial'
          and s.trial_ends_at is not null
          and s.trial_ends_at > now()
        )
      )
  );
$$;

-- SERVICES: Leitura pública somente ativos; Painel autenticado com acesso válido tem CRUD total
drop policy if exists "Public can read active services" on public.services;
create policy "Public can read active services"
  on public.services
  for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Studio admin full access on services" on public.services;
create policy "Studio admin full access on services"
  on public.services
  for all
  to authenticated
  using (public.has_valid_studio_access())
  with check (public.has_valid_studio_access());

-- STUDIO_SETTINGS: Leitura pública; Painel autenticado com acesso válido pode editar
drop policy if exists "Public can read studio settings" on public.studio_settings;
create policy "Public can read studio settings"
  on public.studio_settings
  for select
  to anon, authenticated
  using (true);

drop policy if exists "Studio admin can manage settings" on public.studio_settings;
create policy "Studio admin can manage settings"
  on public.studio_settings
  for all
  to authenticated
  using (public.has_valid_studio_access())
  with check (public.has_valid_studio_access());

-- APPOINTMENTS: Inserção pública para clientes solicitarem agendamento;
-- Leitura, edição e exclusão apenas pelo painel autenticado com acesso válido
drop policy if exists "Public can create appointments" on public.appointments;
create policy "Public can create appointments"
  on public.appointments
  for insert
  to anon, authenticated
  with check (
    accepted_protocol = true
    and status in ('pendente', 'sinal_pago')
    and total_price >= 0
    and deposit_amount >= 0
  );

drop policy if exists "Studio admin full access on appointments" on public.appointments;
create policy "Studio admin full access on appointments"
  on public.appointments
  for all
  to authenticated
  using (public.has_valid_studio_access())
  with check (public.has_valid_studio_access());

-- SUBSCRIPTIONS: Usuário autenticado lê apenas a própria assinatura;
-- Escritas administrativas e confirmação Pix acontecem nas rotas /api/* com SUPABASE_SERVICE_ROLE_KEY
drop policy if exists "Users can read own subscription" on public.subscriptions;
create policy "Users can read own subscription"
  on public.subscriptions
  for select
  to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 6.1. GRANTS EXPLÍCITOS (Necessários para Publishable Key / roles anon e authenticated)
-- ----------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

grant select on table public.services to anon;
grant select, insert, update, delete on table public.services to authenticated, service_role;

grant select on table public.studio_settings to anon;
grant select, insert, update, delete on table public.studio_settings to authenticated, service_role;

grant insert on table public.appointments to anon;
grant select, insert, update, delete on table public.appointments to authenticated, service_role;

grant select on table public.subscriptions to authenticated;
grant all on table public.subscriptions to service_role;

grant execute on function public.has_valid_studio_access() to anon, authenticated, service_role;

-- Backfill de usuários já cadastrados em auth.users para subscriptions (3 dias de teste grátis)
insert into public.subscriptions (user_id, email, display_name, status, trial_ends_at)
select
  u.id,
  lower(coalesce(u.email, '')),
  coalesce(
    u.raw_user_meta_data ->> 'display_name',
    u.raw_user_meta_data ->> 'full_name',
    split_part(lower(coalesce(u.email, '')), '@', 1)
  ),
  case
    when lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' then 'active'
    else 'trial'
  end,
  case
    when lower(coalesce(u.email, '')) = 'jonatan.jc1919@gmail.com' then null
    else now() + interval '3 days'
  end
from auth.users u
where u.email is not null
on conflict (user_id) do nothing;

-- ----------------------------------------------------------------------------
-- 7. SEED INICIAL (Configurações + 14 Serviços do Estúdio Ramalho)
-- ----------------------------------------------------------------------------
insert into public.studio_settings (
  id,
  studio_name,
  whatsapp_number,
  pix_key,
  pix_holder_name,
  instagram_handle,
  address
)
values (
  1,
  'Estúdio Ramalho — Beleza & Estética',
  '5511999999999',
  'estudioramalho@pix.com.br',
  'Estúdio Ramalho',
  '@estudioramalho',
  'Atendimento com hora marcada'
)
on conflict (id) do nothing;

-- Insere os 14 serviços iniciais apenas se a tabela estiver vazia
do $$
begin
  if not exists (select 1 from public.services limit 1) then
    insert into public.services (name, category, application_price, maintenance_price, description, is_active, sort_order)
    values
      -- 1. Extensão de Cílios
      ('Volume Brasileiro', 'Extensão de Cílios', 130.00, 75.00, 'Fios em formato Y para um olhar marcante, leve e de alta retenção.', true, 1),
      ('Volume Egípcio', 'Extensão de Cílios', 150.00, 80.00, 'Fios tecnológicos em 3D/W que entregam preenchimento elegante e macio.', true, 2),
      ('Fox Eyes', 'Extensão de Cílios', 150.00, 80.00, 'Efeito delineado alongado nos cantos externos para um olhar sofisticado.', true, 3),
      ('Fio a Fio', 'Extensão de Cílios', 120.00, 70.00, 'Técnica clássica que valoriza o formato natural com efeito rímel delicado.', true, 4),
      ('Manutenção Semanal', 'Extensão de Cílios', 35.00, null, 'Reposição rápida semanal para manter seus cílios sempre impecáveis.', true, 5),
      ('Remoção', 'Extensão de Cílios', 30.00, null, 'Remoção química segura e suave que preserva a saúde dos fios naturais.', true, 6),
      ('Lash Lifting', 'Extensão de Cílios', 90.00, null, 'Curvatura, hidratação e alinhamento dos cílios naturais com efeito duradouro.', true, 7),

      -- 2. Sobrancelhas
      ('Design Personalizado', 'Sobrancelhas', 35.00, null, 'Mapeamento facial sob medida para harmonizar o desenho das sobrancelhas.', true, 8),
      ('Design com Henna', 'Sobrancelhas', 45.00, null, 'Design estratégico com aplicação de henna para efeito preenchido e natural.', true, 9),
      ('Brow Lamination', 'Sobrancelhas', 90.00, null, 'Alinhamento dos fios para sobrancelhas encorpadas, modernas e modeladas.', true, 10),

      -- 3. Outros
      ('Buço', 'Outros', 10.00, null, 'Depilação delicada com acabamento suave para peles sensíveis.', true, 11),
      ('Spa Labial', 'Outros', 25.00, null, 'Esfoliação suave e hidratação profunda para lábios macios e revitalizados.', true, 12),

      -- 4. Pacotes Mensais
      ('2 Design Personalizados', 'Pacotes Mensais', 65.00, null, 'Incluso 01 buço no pacote', true, 13),
      ('2 Design com Henna', 'Pacotes Mensais', 85.00, null, 'Incluso 01 buço no pacote', true, 14);
  end if;
end $$;
