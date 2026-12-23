-- schema-75: comanda antes do atendimento, para cliente AGUARDANDO na fila.
-- Aditiva e re-executável. Não muda senha, posição nem status da fila ao abrir a comanda.
--
--   1. open_queue_comanda(p_entry_id): cria (ou devolve) a comanda CONFIRMED da senha
--      WAITING, sem service_started_at, sem barbeiro (não ocupa a agenda) e sem
--      lançar o serviço. A senha continua WAITING.
--   2. start_queue_entry: se a senha já tem comanda pré-atendimento, reusa a mesma
--      (mantém produtos já lançados), inicia o atendimento e só então lança o
--      serviço / consome o plano. Sem comanda prévia, o caminho é o da schema-55.
--   3. leave_queue e remove_queue_entry: ao sair/remover senha WAITING, cancela a
--      comanda pré-atendimento ainda não iniciada (status CANCELLED), no mesmo
--      padrão de cancelamento de agendamento. Sem cobrança órfã.
--
-- Erros estáveis: QUEUE_FORBIDDEN, QUEUE_ENTRY_NOT_FOUND, QUEUE_ENTRY_NOT_WAITING,
-- QUEUE_SERVICE_NOT_IN_TENANT, QUEUE_BARBER_NOT_IN_TENANT, QUEUE_PLAN_NONE,
-- QUEUE_PLAN_FIXED.
--
-- Não rode daqui contra produção: aplique este arquivo no banco.
--
-- Rollback (nesta ordem):
--   1. reaplicar start_queue_entry da schema-55 e leave_queue da schema-16;
--   2. drop function if exists public.open_queue_comanda(uuid);
--      drop function if exists public.remove_queue_entry(uuid);
--      drop function if exists public._cancel_waiting_queue_comanda(uuid);
--   3. comandas já abertas/canceladas permanecem (histórico).

-- Cancela a comanda pré-atendimento de uma senha, se o serviço ainda não começou.
-- Não devolve corte: o plano só é consumido em start_queue_entry.
create or replace function public._cancel_waiting_queue_comanda(p_appointment_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_appointment_id is null then
    return;
  end if;
  update public.appointments
     set status = 'CANCELLED'
   where id = p_appointment_id
     and status = 'CONFIRMED'
     and service_started_at is null
     and consumed_from_plan = false;
end $$;
revoke execute on function public._cancel_waiting_queue_comanda(uuid) from public, anon, authenticated;

-- Abre (ou reabre) a comanda da senha que ainda espera. Não inicia o atendimento.
create or replace function public.open_queue_comanda(p_entry_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.queue_entries%rowtype;
  v_appt  public.appointments%rowtype;
  v_id    uuid;
begin
  select * into v_entry from public.queue_entries where id = p_entry_id for update;
  if not found then
    raise exception 'QUEUE_ENTRY_NOT_FOUND';
  end if;
  if not public.is_admin_of_client(v_entry.client_id) then
    raise exception 'QUEUE_FORBIDDEN';
  end if;
  if v_entry.status <> 'WAITING' then
    raise exception 'QUEUE_ENTRY_NOT_WAITING';
  end if;

  if v_entry.appointment_id is not null then
    select * into v_appt from public.appointments where id = v_entry.appointment_id for update;
    if found
       and v_appt.tenant_id = v_entry.tenant_id
       and v_appt.client_id = v_entry.client_id
       and v_appt.status = 'CONFIRMED'
       and v_appt.service_started_at is null then
      return v_appt.id;
    end if;
  end if;

  insert into public.appointments
    (tenant_id, client_id, barber_id, service_id, start_at, status, service_started_at)
  values
    (v_entry.tenant_id, v_entry.client_id, null, v_entry.service_id, now(), 'CONFIRMED', null)
  returning id into v_id;

  update public.queue_entries
     set appointment_id = v_id
   where id = v_entry.id
     and status = 'WAITING';

  return v_id;
end $$;
revoke execute on function public.open_queue_comanda(uuid) from public, anon;
grant execute on function public.open_queue_comanda(uuid) to authenticated;

-- Cliente sai da fila: senha LEFT e comanda pré-atendimento cancelada.
create or replace function public.leave_queue(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.queue_entries%rowtype;
begin
  select * into v_entry
    from public.queue_entries
   where id = p_entry_id
     and public.owns_client(client_id)
     and status = 'WAITING'
   for update;
  if not found then
    return;
  end if;

  perform public._cancel_waiting_queue_comanda(v_entry.appointment_id);

  update public.queue_entries
     set status = 'LEFT', ended_at = now()
   where id = v_entry.id
     and status = 'WAITING';
end $$;
revoke execute on function public.leave_queue(uuid) from public, anon;
grant execute on function public.leave_queue(uuid) to authenticated;

-- Admin remove a senha (não veio / desistiu): mesmo cancelamento da comanda prévia.
create or replace function public.remove_queue_entry(p_entry_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry public.queue_entries%rowtype;
begin
  select * into v_entry from public.queue_entries where id = p_entry_id for update;
  if not found then
    raise exception 'QUEUE_ENTRY_NOT_FOUND';
  end if;
  if not public.is_admin_of_client(v_entry.client_id) then
    raise exception 'QUEUE_FORBIDDEN';
  end if;
  if v_entry.status <> 'WAITING' then
    raise exception 'QUEUE_ENTRY_NOT_WAITING';
  end if;

  perform public._cancel_waiting_queue_comanda(v_entry.appointment_id);

  update public.queue_entries
     set status = 'LEFT', ended_at = now()
   where id = v_entry.id
     and status = 'WAITING';
end $$;
revoke execute on function public.remove_queue_entry(uuid) from public, anon;
grant execute on function public.remove_queue_entry(uuid) to authenticated;

-- Inicia o atendimento. Reusa a comanda prévia da senha, se houver.
create or replace function public.start_queue_entry(
  p_entry_id   uuid,
  p_use_plan   boolean,
  p_barber_id  uuid,
  p_service_id uuid
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entry   public.queue_entries%rowtype;
  v_barber  uuid;
  v_service uuid;
  v_plan    record;
  v_svc     record;
  v_appt    uuid;
  v_now     timestamptz := now();
  v_reuse   boolean := false;
begin
  select * into v_entry from public.queue_entries where id = p_entry_id for update;
  if not found then
    raise exception 'QUEUE_ENTRY_NOT_FOUND';
  end if;
  if not public.is_admin_of_client(v_entry.client_id) then
    raise exception 'QUEUE_FORBIDDEN';
  end if;

  if v_entry.status = 'IN_SERVICE' and v_entry.appointment_id is not null then
    return v_entry.appointment_id;
  end if;
  if v_entry.status <> 'WAITING' then
    raise exception 'QUEUE_ENTRY_NOT_WAITING';
  end if;

  v_service := coalesce(p_service_id, v_entry.service_id);
  v_barber  := coalesce(p_barber_id, v_entry.barber_id);
  if v_service is not null then
    select name, price_brl, duration_min into v_svc from public.services
     where id = v_service and tenant_id = v_entry.tenant_id;
    if not found then
      raise exception 'QUEUE_SERVICE_NOT_IN_TENANT';
    end if;
  end if;
  if v_barber is not null and not exists (
    select 1 from public.barbers b where b.id = v_barber and b.tenant_id = v_entry.tenant_id and b.active
  ) then
    raise exception 'QUEUE_BARBER_NOT_IN_TENANT';
  end if;

  if v_entry.appointment_id is not null then
    select a.id into v_appt
      from public.appointments a
     where a.id = v_entry.appointment_id
       and a.tenant_id = v_entry.tenant_id
       and a.client_id = v_entry.client_id
       and a.status = 'CONFIRMED'
       and a.service_started_at is null
     for update;
    if found then
      v_reuse := true;
    end if;
  end if;

  if coalesce(p_use_plan, false) then
    select s.combo_plan_id, c.booking_mode into v_plan
      from public.client_subscriptions s
      join public.combo_plans c on c.id = s.combo_plan_id
     where s.client_id = v_entry.client_id and s.status = 'ACTIVE'
     limit 1;
    if not found then
      raise exception 'QUEUE_PLAN_NONE';
    end if;
    if not public._queue_plan_mode_allowed(v_plan.booking_mode) then
      raise exception 'QUEUE_PLAN_FIXED';
    end if;

    if v_reuse then
      update public.appointments
         set barber_id          = v_barber,
             service_id         = null,
             combo_plan_id      = v_plan.combo_plan_id,
             start_at           = v_now,
             status             = 'CONFIRMED',
             consumed_from_plan = true,
             service_started_at = v_now
       where id = v_appt;
    else
      insert into public.appointments
        (tenant_id, client_id, barber_id, service_id, combo_plan_id, start_at, status,
         consumed_from_plan, service_started_at)
      values
        (v_entry.tenant_id, v_entry.client_id, v_barber, null, v_plan.combo_plan_id, v_now, 'CONFIRMED',
         true, v_now)
      returning id into v_appt;
    end if;

    perform public.consume_cut(v_entry.client_id);
  else
    if v_reuse then
      update public.appointments
         set barber_id          = v_barber,
             service_id         = v_service,
             start_at           = v_now,
             status             = 'CONFIRMED',
             service_started_at = v_now
       where id = v_appt;
    else
      insert into public.appointments
        (tenant_id, client_id, barber_id, service_id, start_at, status, service_started_at)
      values
        (v_entry.tenant_id, v_entry.client_id, v_barber, v_service, v_now, 'CONFIRMED', v_now)
      returning id into v_appt;
    end if;

    if v_service is not null and not exists (
      select 1 from public.appointment_items
       where appointment_id = v_appt and kind = 'service' and ref_id = v_service
    ) then
      insert into public.appointment_items
        (appointment_id, tenant_id, kind, ref_id, name, price_brl, qty, duration_min, covered_by_plan)
      values
        (v_appt, v_entry.tenant_id, 'service', v_service, coalesce(v_svc.name, 'Serviço'),
         coalesce(v_svc.price_brl, 0), 1, coalesce(v_svc.duration_min, 0), false);
    end if;
  end if;

  update public.queue_entries
     set status            = 'IN_SERVICE',
         appointment_id    = v_appt,
         barber_id         = v_barber,
         service_id        = v_service,
         started_at        = v_now,
         called_at         = v_now,
         plan_confirmed_by = case when coalesce(p_use_plan, false) then auth.uid() end,
         plan_confirmed_at = case when coalesce(p_use_plan, false) then v_now end
   where id = v_entry.id;

  return v_appt;
end $$;

revoke execute on function public.start_queue_entry(uuid, boolean, uuid, uuid) from public, anon;
grant execute on function public.start_queue_entry(uuid, boolean, uuid, uuid) to authenticated;
