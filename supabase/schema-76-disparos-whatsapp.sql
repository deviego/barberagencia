-- schema-76: pacote Disparos (R$ 19,90) — lembrete sob demanda e disparo em massa.
-- Não mexe no lembrete automático de 1 hora (appointment_reminders / tenant_settings).
-- Re-executável. Não rode daqui contra produção: aplique este arquivo no banco.
--
-- A barbearia só insere uma solicitação (status requested). Quem marca active ou
-- canceled é o painel master (service_role), depois de confirmar o pagamento.
-- Sem linha active, as tabelas de envio recusam insert (RLS).
--
-- Rollback:
--   drop trigger if exists tenant_addon_requests_guard on public.tenant_addon_requests;
--   drop function if exists public.guard_tenant_addon_request();
--   drop function if exists public.tenant_addon_is_active(uuid, text);
--   drop table if exists public.whatsapp_broadcast_deliveries;
--   drop table if exists public.whatsapp_broadcasts;
--   drop table if exists public.manual_reminder_dispatches;
--   drop table if exists public.tenant_addon_requests;

-- ---------------------------------------------------------------------------
-- 1) Solicitação / direito do pacote. Uma linha aberta (requested ou active)
--    por barbearia. Cancelada libera um novo pedido.
-- ---------------------------------------------------------------------------
create table if not exists public.tenant_addon_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  addon_key text not null default 'whatsapp_disparos' check (addon_key = 'whatsapp_disparos'),
  status text not null check (status in ('requested', 'active', 'canceled')),
  price_brl numeric(10, 2) not null default 19.90 check (price_brl = 19.90),
  requested_at timestamptz not null default now(),
  requested_by uuid,
  activated_at timestamptz,
  activated_by uuid,
  paid_at timestamptz,
  canceled_at timestamptz,
  canceled_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists tenant_addon_requests_one_open_idx
  on public.tenant_addon_requests (tenant_id, addon_key)
  where status in ('requested', 'active');

create index if not exists tenant_addon_requests_status_idx
  on public.tenant_addon_requests (status, requested_at desc);

comment on table public.tenant_addon_requests is
  'Pacote Disparos (R$ 19,90). requested = pedido aguardando pagamento. active = pago e liberado. canceled = recusado ou desligado. Sem ativação automática.';

alter table public.tenant_addon_requests enable row level security;

drop policy if exists tenant_addon_requests_admin_read on public.tenant_addon_requests;
create policy tenant_addon_requests_admin_read on public.tenant_addon_requests
  for select to authenticated
  using (tenant_id = public.auth_tenant_id() and public.is_admin());

drop policy if exists tenant_addon_requests_admin_insert on public.tenant_addon_requests;
create policy tenant_addon_requests_admin_insert on public.tenant_addon_requests
  for insert to authenticated
  with check (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and addon_key = 'whatsapp_disparos'
    and status = 'requested'
    and price_brl = 19.90
    and activated_at is null
    and activated_by is null
    and paid_at is null
    and canceled_at is null
    and canceled_by is null
  );

-- Sem policy de update/delete: o JWT da barbearia não muda o status.
revoke all on table public.tenant_addon_requests from anon, authenticated;
grant select, insert on table public.tenant_addon_requests to authenticated;
grant select, insert, update, delete on table public.tenant_addon_requests to service_role;

-- Trava extra: mesmo que alguém ganhe UPDATE no futuro, o papel da barbearia
-- não ativa nem cancela. service_role e o SQL do master passam.
create or replace function public.guard_tenant_addon_request()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_role text := coalesce(current_setting('request.jwt.claim.role', true), '');
begin
  new.updated_at := now();
  if v_role in ('authenticated', 'anon') or current_user in ('authenticated', 'anon') then
    if tg_op = 'UPDATE' or tg_op = 'DELETE' then
      raise exception 'A barbearia não altera o pacote Disparos. A ativação é da Barber Agência.'
        using errcode = '42501';
    end if;
    if new.status is distinct from 'requested'
       or new.addon_key is distinct from 'whatsapp_disparos'
       or new.price_brl is distinct from 19.90
       or new.activated_at is not null
       or new.activated_by is not null
       or new.paid_at is not null
       or new.canceled_at is not null
       or new.canceled_by is not null
    then
      raise exception 'Só é possível solicitar o pacote. A ativação é da Barber Agência.'
        using errcode = '42501';
    end if;
    new.requested_by := auth.uid();
    if new.requested_at is null then
      new.requested_at := now();
    end if;
  end if;
  return new;
end $$;

drop trigger if exists tenant_addon_requests_guard on public.tenant_addon_requests;
create trigger tenant_addon_requests_guard
  before insert or update on public.tenant_addon_requests
  for each row execute function public.guard_tenant_addon_request();

revoke all on function public.guard_tenant_addon_request() from public;
grant execute on function public.guard_tenant_addon_request() to authenticated, service_role;

create or replace function public.tenant_addon_is_active(p_tenant uuid, p_key text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select exists (
    select 1
    from public.tenant_addon_requests r
    where r.tenant_id = p_tenant
      and r.addon_key = p_key
      and r.status = 'active'
  );
$$;

revoke all on function public.tenant_addon_is_active(uuid, text) from public;
grant execute on function public.tenant_addon_is_active(uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Lembrete sob demanda. Não grava em appointment_reminders.
-- ---------------------------------------------------------------------------
create table if not exists public.manual_reminder_dispatches (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  recipient text not null check (char_length(recipient) between 1 and 32),
  message text not null check (char_length(message) between 1 and 2000),
  status text not null check (status in ('SENT', 'FAILED')),
  created_at timestamptz not null default now(),
  check (appointment_id is not null or client_id is not null)
);

create index if not exists manual_reminder_dispatches_tenant_created_idx
  on public.manual_reminder_dispatches (tenant_id, created_at desc);

create index if not exists manual_reminder_dispatches_quota_idx
  on public.manual_reminder_dispatches (tenant_id, created_at desc)
  where status in ('SENT', 'FAILED');

create index if not exists manual_reminder_dispatches_appt_idx
  on public.manual_reminder_dispatches (tenant_id, appointment_id, created_at desc);

create index if not exists manual_reminder_dispatches_client_idx
  on public.manual_reminder_dispatches (tenant_id, client_id, created_at desc);

alter table public.manual_reminder_dispatches enable row level security;

drop policy if exists manual_reminder_dispatches_admin on public.manual_reminder_dispatches;
create policy manual_reminder_dispatches_admin on public.manual_reminder_dispatches
  for select to authenticated
  using (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
  );

drop policy if exists manual_reminder_dispatches_admin_insert on public.manual_reminder_dispatches;
create policy manual_reminder_dispatches_admin_insert on public.manual_reminder_dispatches
  for insert to authenticated
  with check (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
  );

revoke all on table public.manual_reminder_dispatches from anon, authenticated;
grant select, insert on table public.manual_reminder_dispatches to authenticated;
grant select, insert, update, delete on table public.manual_reminder_dispatches to service_role;

-- ---------------------------------------------------------------------------
-- 3) Disparo em massa. audience_key trava a lista confirmada no lote.
-- ---------------------------------------------------------------------------
create table if not exists public.whatsapp_broadcasts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  message text not null check (char_length(message) between 1 and 800),
  filter_key text not null check (filter_key in ('todos', 'assinantes', 'inativos_60', 'escolhidos')),
  audience_key text not null check (char_length(audience_key) between 1 and 20000),
  recipient_count int not null check (recipient_count >= 0),
  created_by uuid,
  created_at timestamptz not null default now()
);

create index if not exists whatsapp_broadcasts_tenant_created_idx
  on public.whatsapp_broadcasts (tenant_id, created_at desc);

create table if not exists public.whatsapp_broadcast_deliveries (
  id uuid primary key default gen_random_uuid(),
  broadcast_id uuid not null references public.whatsapp_broadcasts(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  recipient text not null check (char_length(recipient) between 1 and 32),
  status text not null check (status in ('SENT', 'FAILED')),
  created_at timestamptz not null default now(),
  unique (broadcast_id, client_id)
);

create index if not exists whatsapp_broadcast_deliveries_tenant_created_idx
  on public.whatsapp_broadcast_deliveries (tenant_id, created_at desc);

create index if not exists whatsapp_broadcast_deliveries_quota_idx
  on public.whatsapp_broadcast_deliveries (tenant_id, created_at desc)
  where status in ('SENT', 'FAILED');

create index if not exists whatsapp_broadcast_deliveries_broadcast_idx
  on public.whatsapp_broadcast_deliveries (broadcast_id);

alter table public.whatsapp_broadcasts enable row level security;
alter table public.whatsapp_broadcast_deliveries enable row level security;

drop policy if exists whatsapp_broadcasts_admin_read on public.whatsapp_broadcasts;
create policy whatsapp_broadcasts_admin_read on public.whatsapp_broadcasts
  for select to authenticated
  using (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
  );

drop policy if exists whatsapp_broadcasts_admin_insert on public.whatsapp_broadcasts;
create policy whatsapp_broadcasts_admin_insert on public.whatsapp_broadcasts
  for insert to authenticated
  with check (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
  );

drop policy if exists whatsapp_broadcast_deliveries_admin_read on public.whatsapp_broadcast_deliveries;
create policy whatsapp_broadcast_deliveries_admin_read on public.whatsapp_broadcast_deliveries
  for select to authenticated
  using (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
  );

drop policy if exists whatsapp_broadcast_deliveries_admin_insert on public.whatsapp_broadcast_deliveries;
create policy whatsapp_broadcast_deliveries_admin_insert on public.whatsapp_broadcast_deliveries
  for insert to authenticated
  with check (
    tenant_id = public.auth_tenant_id()
    and public.is_admin()
    and public.tenant_addon_is_active(tenant_id, 'whatsapp_disparos')
    and exists (
      select 1 from public.whatsapp_broadcasts b
      where b.id = broadcast_id and b.tenant_id = tenant_id
    )
  );

revoke all on table public.whatsapp_broadcasts from anon, authenticated;
revoke all on table public.whatsapp_broadcast_deliveries from anon, authenticated;
grant select, insert on table public.whatsapp_broadcasts to authenticated;
grant select, insert on table public.whatsapp_broadcast_deliveries to authenticated;
grant select, insert, update, delete on table public.whatsapp_broadcasts to service_role;
grant select, insert, update, delete on table public.whatsapp_broadcast_deliveries to service_role;
