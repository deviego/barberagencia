-- schema-70: horários ocupados pela DURAÇÃO do serviço + aceite automático de solicitações.
-- Re-executável. Depende de appointments, appointment_items e tenant_settings.
--
-- 1) booked_ranges: devolve [start_at, start_at + duração) por agendamento ativo do barbeiro.
--    Duração = soma de duration_min * qty dos itens kind=service; se zero, usa 30 min.
--    p_exclude_appointment_id: ignora o próprio horário ao remarcar.
-- 2) tenant_settings.auto_accept_appointments: se true, novas solicitações nascem CONFIRMED.
--
-- Rollback:
--   drop function if exists public.booked_ranges(uuid, timestamptz, timestamptz, uuid);
--   alter table public.tenant_settings drop column if exists auto_accept_appointments;

-- 1) Intervalos ocupados pela duração do atendimento ---------------------------------------------
create or replace function public.booked_ranges(
  p_barber_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_exclude_appointment_id uuid default null
) returns table (starts_at timestamptz, ends_at timestamptz)
  language sql
  stable
  security definer
  set search_path = public
as $$
  select
    a.start_at as starts_at,
    a.start_at + make_interval(mins => greatest(
      coalesce((
        select sum(ai.duration_min * ai.qty)::int
          from public.appointment_items ai
         where ai.appointment_id = a.id
           and ai.kind = 'service'
      ), 0),
      30
    )) as ends_at
  from public.appointments a
  where a.barber_id = p_barber_id
    and a.start_at < p_to
    and a.start_at + make_interval(mins => greatest(
      coalesce((
        select sum(ai.duration_min * ai.qty)::int
          from public.appointment_items ai
         where ai.appointment_id = a.id
           and ai.kind = 'service'
      ), 0),
      30
    )) > p_from
    and a.status in ('REQUESTED', 'CONFIRMED', 'ALT_OFFERED')
    and (p_exclude_appointment_id is null or a.id <> p_exclude_appointment_id);
$$;

grant execute on function public.booked_ranges(uuid, timestamptz, timestamptz, uuid) to authenticated;

-- 2) Aceite automático de solicitações ------------------------------------------------------------
alter table public.tenant_settings
  add column if not exists auto_accept_appointments boolean not null default false;

comment on column public.tenant_settings.auto_accept_appointments is
  'Se true, novas solicitações de agendamento nascem CONFIRMED (sem timer de 10 min).';
