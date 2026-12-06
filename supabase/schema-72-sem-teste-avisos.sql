-- schema-72: fim do teste de 15 dias, campanha com envio e lembrete de horário.
-- Re-executável. Não faz UPDATE nem DELETE em tenants, contratos, clientes ou agendamentos.
-- Colunas novas nascem com default (opt-out desligado, lembrete desligado). Quem já está
-- no meio de um trial_ends_at futuro continua com a data gravada; o aplicativo e as
-- funções abaixo deixam de tratar essa data como liberação de plano.
--
-- Rollback (não apaga dado de campanha já enviado):
--   reaplicar plan_barber_limit da schema-15 e quick_queue_join da schema-54;
--   drop table public.campaign_deliveries;
--   drop table public.appointment_reminders;
--   alter table public.clients drop column if exists marketing_opt_out;
--   alter table public.tenant_settings drop column if exists appointment_reminder_enabled;
--   alter table public.tenant_settings drop column if exists appointment_reminder_lead_min;

-- 1) Teto de profissionais vale sempre (a schema-15 pulava o teto durante o teste). --------
create or replace function public.plan_barber_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_plan text; v_max int; v_count int;
begin
  select saas_plan into v_plan from public.tenants where id = new.tenant_id;

  v_max := case v_plan
             when 'personal' then 3
             when 'essencial' then 5
             when 'advance' then 8
             else 8
           end;

  select count(*) into v_count
    from public.barbers
   where tenant_id = new.tenant_id and active = true;

  if v_count >= v_max then
    raise exception 'Limite de profissionais do plano atingido (%). Faça upgrade para adicionar mais.', v_max
      using errcode = 'check_violation';
  end if;

  return new;
end $$;

-- 2) Fila rápida: Personal não entra nem com trial_ends_at no futuro.
--    Cópia da quick_queue_join da schema-54; só a condição de plano mudou.
create or replace function public.quick_queue_join(
  p_tenant_id         uuid,
  p_device_hash       text,
  p_service_id        uuid,
  p_price_cents       int,
  p_barber_id         uuid,
  p_window_seconds    int,
  p_join_per_device   int,
  p_active_per_device int,
  p_tenant_active_cap int,
  p_device_ttl_days   int
) returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day      date := (timezone('America/Sao_Paulo', now()))::date;
  v_dev      public.quick_queue_devices%rowtype;
  v_key      text;
  v_own      boolean;
  v_ticket   int;
  v_con      text;
begin
  if p_tenant_id is null or p_service_id is null or p_price_cents is null
     or p_device_hash is null or p_device_hash !~ '^[0-9a-f]{64}$'
     or coalesce(p_window_seconds, 0) < 1 or coalesce(p_join_per_device, 0) < 1
     or coalesce(p_active_per_device, 0) < 1 or coalesce(p_tenant_active_cap, 0) < 1
     or coalesce(p_device_ttl_days, 0) < 1 then
    return 'INVALID';
  end if;

  -- Plano com fila (Essencial/Advance e qualquer valor que não seja personal, como o app).
  -- trial_ends_at não entra na conta.
  if not exists (
    select 1 from public.tenants t
      left join public.tenant_settings ts on ts.tenant_id = t.id
     where t.id = p_tenant_id and t.queue_enabled and t.quick_queue_enabled
       and coalesce(t.kind, 'BARBERSHOP') = 'BARBERSHOP'
       and t.saas_plan is distinct from 'personal'
       and coalesce(ts.queue_mode, 'APP') <> 'TOTEM'
  ) then
    return 'CLOSED';
  end if;

  select d.* into v_dev from public.quick_queue_devices d
    join public.clients c on c.id = d.client_id and c.tenant_id = p_tenant_id
   where d.tenant_id = p_tenant_id and d.token_hash = p_device_hash and d.expires_at > now();
  if not found then
    return 'NO_CLIENT';
  end if;

  if not public.rate_limit_hit('qq_join', v_dev.id::text, p_window_seconds, p_join_per_device) then
    perform public.quick_queue_record_limit(p_tenant_id, 'JOIN_RATE');
    return 'RATE_LIMIT';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('queue_ticket:' || p_tenant_id::text || ':' || v_day::text, 0));

  select public.br_phone_key(c.phone) into v_key from public.clients c where c.id = v_dev.client_id;
  select bool_or(e.device_id is not distinct from v_dev.id and e.client_id = v_dev.client_id) into v_own
    from public.queue_entries e
    join public.clients c2 on c2.id = e.client_id
   where e.tenant_id = p_tenant_id and e.day = v_day and e.status in ('WAITING', 'IN_SERVICE')
     and (e.client_id = v_dev.client_id or (v_key is not null and public.br_phone_key(c2.phone) = v_key));
  if v_own is not null then
    if v_own then
      update public.quick_queue_devices
         set last_used_at = now(), expires_at = now() + make_interval(days => p_device_ttl_days)
       where id = v_dev.id;
      return 'EXISTING';
    end if;
    perform public.quick_queue_record_limit(p_tenant_id, 'PHONE_BUSY');
    return 'PHONE_BUSY';
  end if;

  if not exists (
    select 1 from public.services s
     where s.id = p_service_id and s.tenant_id = p_tenant_id and s.active
       and round(s.price_brl * 100)::int = p_price_cents
  ) then
    return 'SERVICE_CHANGED';
  end if;

  if p_barber_id is not null and not exists (
    select 1 from public.barbers b
      join public.tenant_settings ts on ts.tenant_id = b.tenant_id and ts.queue_pick_barber
     where b.id = p_barber_id and b.tenant_id = p_tenant_id and b.active and b.accepts_queue
  ) then
    return 'SERVICE_CHANGED';
  end if;

  if (select count(*) from public.queue_entries
       where tenant_id = p_tenant_id and day = v_day and device_id = v_dev.id
         and status in ('WAITING', 'IN_SERVICE')) >= p_active_per_device then
    perform public.quick_queue_record_limit(p_tenant_id, 'DEVICE_ACTIVE');
    return 'DEVICE_LIMIT';
  end if;

  if (select count(*) from public.queue_entries
       where tenant_id = p_tenant_id and day = v_day and source = 'QUICK_QUEUE'
         and status in ('WAITING', 'IN_SERVICE')) >= p_tenant_active_cap then
    perform public.quick_queue_record_limit(p_tenant_id, 'TENANT_ACTIVE');
    return 'TENANT_CAP';
  end if;

  select coalesce(max(ticket_number), 0) + 1 into v_ticket
    from public.queue_entries where tenant_id = p_tenant_id and day = v_day;

  begin
    insert into public.queue_entries
      (tenant_id, client_id, ticket_number, service_id, barber_id, day, source, phone_verified, device_id)
    values
      (p_tenant_id, v_dev.client_id, v_ticket, p_service_id, p_barber_id, v_day, 'QUICK_QUEUE', false, v_dev.id);
  exception when unique_violation then
    get stacked diagnostics v_con = constraint_name;
    if v_con = 'uq_queue_active_client_day' then
      perform public.quick_queue_record_limit(p_tenant_id, 'PHONE_BUSY');
      return 'PHONE_BUSY';
    end if;
    raise;
  end;

  update public.quick_queue_devices
     set last_used_at = now(), expires_at = now() + make_interval(days => p_device_ttl_days)
   where id = v_dev.id;
  return 'OK';
end $$;

revoke execute on function public.quick_queue_join(uuid, text, uuid, int, uuid, int, int, int, int, int)
  from public, anon, authenticated;
grant execute on function public.quick_queue_join(uuid, text, uuid, int, uuid, int, int, int, int, int)
  to service_role;

-- 3) Descadastro de campanha. Default false = a linha antiga não é reescrita à mão;
--    o default preenche quem já existe. Aviso transacional (confirmação, lembrete) ignora esta coluna.
alter table public.clients
  add column if not exists marketing_opt_out boolean not null default false;

-- 4) Entrega de campanha (uma linha por cliente, para não repetir o lote). ---------------
create table if not exists public.campaign_deliveries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  client_id uuid not null references public.clients(id) on delete cascade,
  channel text not null check (channel in ('whatsapp', 'email')),
  recipient text not null,
  status text not null check (status in ('SENT', 'SKIPPED', 'FAILED')),
  created_at timestamptz not null default now(),
  unique (campaign_id, client_id)
);
create index if not exists campaign_deliveries_tenant_idx on public.campaign_deliveries (tenant_id);

alter table public.campaign_deliveries enable row level security;
revoke all on table public.campaign_deliveries from anon;
drop policy if exists campaign_deliveries_admin on public.campaign_deliveries;
create policy campaign_deliveries_admin on public.campaign_deliveries
  for all using (tenant_id = public.auth_tenant_id() and public.is_admin())
  with check (tenant_id = public.auth_tenant_id() and public.is_admin());
grant select, insert, update, delete on public.campaign_deliveries to authenticated;
grant select, insert, update, delete on public.campaign_deliveries to service_role;

-- 5) Lembrete de horário, desligado até a barbearia ligar. --------------------------------
alter table public.tenant_settings
  add column if not exists appointment_reminder_enabled boolean not null default false;
alter table public.tenant_settings
  add column if not exists appointment_reminder_lead_min int not null default 120;

create table if not exists public.appointment_reminders (
  appointment_id uuid primary key references public.appointments(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  lead_min int not null,
  status text not null check (status in ('SENDING', 'SENT', 'FAILED')),
  sent_at timestamptz not null default now()
);
create index if not exists appointment_reminders_tenant_idx on public.appointment_reminders (tenant_id);

alter table public.appointment_reminders enable row level security;
drop policy if exists appointment_reminders_admin_read on public.appointment_reminders;
create policy appointment_reminders_admin_read on public.appointment_reminders
  for select using (tenant_id = public.auth_tenant_id() and public.is_admin());
revoke all on table public.appointment_reminders from anon, authenticated;
grant select on table public.appointment_reminders to authenticated;
grant select, insert, update, delete on table public.appointment_reminders to service_role;
