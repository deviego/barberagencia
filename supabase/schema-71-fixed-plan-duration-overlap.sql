-- schema-71: plano fixo respeita duração do serviço ao achar horário livre.
-- Re-executável. Depende de schema-70 (booked_ranges) e das funções em schema-33.
--
-- Antes: add_fixed_makeup / ensure_fixed_reservations só olhavam start_at = v_start.
-- Agora: o slot fixo só é usado se [v_start, v_start + duração do serviço) não cruzar
-- nenhum agendamento ativo do barbeiro (mesma regra da agenda modular).
--
-- Rollback: reaplicar add_fixed_makeup e ensure_fixed_reservations da schema-33.

-- Helper: barbeiro ocupado no intervalo [p_start, p_start + p_need_min)
create or replace function public.barber_interval_busy(
  p_barber_id uuid,
  p_start timestamptz,
  p_need_min int
) returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select exists (
    select 1
      from public.booked_ranges(
        p_barber_id,
        p_start,
        p_start + make_interval(mins => greatest(coalesce(p_need_min, 30), 1)),
        null
      ) r
     where r.starts_at < p_start + make_interval(mins => greatest(coalesce(p_need_min, 30), 1))
       and r.ends_at > p_start
  );
$$;

grant execute on function public.barber_interval_busy(uuid, timestamptz, int) to authenticated;

-- ---- add_fixed_makeup -----------------------------------------------------------------
create or replace function public.add_fixed_makeup(p_client_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_sub record; v_svc record; v_local timestamp; v_start timestamptz; v_appt uuid; v_guard int := 0;
  v_need int := 30;
begin
  if not public.is_admin_of_client(p_client_id) then raise exception 'forbidden'; end if;
  select s.*, c.booking_mode as plan_mode into v_sub
    from public.client_subscriptions s join public.combo_plans c on c.id = s.combo_plan_id
   where s.client_id = p_client_id and s.status = 'ACTIVE' limit 1;
  if v_sub is null or v_sub.plan_mode <> 'FIXED' then raise exception 'sem plano fixo ativo'; end if;

  select name, price_brl, duration_min into v_svc from public.services where id = v_sub.fixed_service_id;
  v_need := greatest(coalesce(v_svc.duration_min, 30), 1);

  select max(start_at) into v_start from public.appointments
   where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
     and consumed_from_plan = true and start_at > now() and status <> 'CANCELLED';
  if v_start is null then
    v_local := timezone('America/Sao_Paulo', now());
    v_local := date_trunc('day', v_local)
             + (((v_sub.fixed_weekday - extract(dow from v_local)::int) + 7) % 7) * interval '1 day'
             + v_sub.fixed_start_min * interval '1 minute';
    if timezone('America/Sao_Paulo', v_local) <= now() then v_local := v_local + interval '7 days'; end if;
  else
    v_local := timezone('America/Sao_Paulo', v_start) + interval '7 days';
  end if;

  loop
    v_guard := v_guard + 1; exit when v_guard > 60;
    v_start := timezone('America/Sao_Paulo', v_local);
    if public.barber_interval_busy(v_sub.fixed_barber_id, v_start, v_need) then
      v_local := v_local + interval '7 days'; continue;
    end if;
    insert into public.appointments
      (tenant_id, client_id, barber_id, service_id, combo_plan_id, start_at, status, consumed_from_plan)
    values
      (v_sub.tenant_id, p_client_id, v_sub.fixed_barber_id, v_sub.fixed_service_id, v_sub.combo_plan_id, v_start, 'CONFIRMED', true)
    returning id into v_appt;
    insert into public.appointment_items
      (appointment_id, tenant_id, kind, ref_id, name, price_brl, qty, covered_by_plan, duration_min, added_later)
    values
      (v_appt, v_sub.tenant_id, 'service', v_sub.fixed_service_id, coalesce(v_svc.name,'Corte'),
       coalesce(v_svc.price_brl,0), 1, true, coalesce(v_svc.duration_min,30), false);
    return v_start;
  end loop;
  raise exception 'nenhum horário livre encontrado';
end $$;

-- ---- ensure_fixed_reservations ------------------------------------------------------------
create or replace function public.ensure_fixed_reservations(p_client_id uuid)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_sub record;
  v_svc record;
  v_cuts int;
  v_have int;
  v_now_local timestamp;
  v_local timestamp;
  v_start timestamptz;
  v_appt uuid;
  v_guard int := 0;
  v_need int := 30;
begin
  if not (public.owns_client(p_client_id) or public.is_admin_of_client(p_client_id)) then
    raise exception 'forbidden';
  end if;

  select s.*, c.cuts as plan_cuts, c.booking_mode as plan_mode
    into v_sub
    from public.client_subscriptions s
    join public.combo_plans c on c.id = s.combo_plan_id
   where s.client_id = p_client_id and s.status = 'ACTIVE'
   limit 1;

  if v_sub is null or v_sub.plan_mode <> 'FIXED'
     or v_sub.fixed_weekday is null or v_sub.fixed_start_min is null
     or v_sub.fixed_barber_id is null or v_sub.fixed_service_id is null then
    return 0;
  end if;

  v_cuts := greatest(1, coalesce(v_sub.plan_cuts, 1));
  select name, price_brl, duration_min into v_svc from public.services where id = v_sub.fixed_service_id;
  v_need := greatest(coalesce(v_svc.duration_min, 30), 1);

  v_now_local := timezone('America/Sao_Paulo', now());
  v_local := date_trunc('day', v_now_local)
             + (((v_sub.fixed_weekday - extract(dow from v_now_local)::int) + 7) % 7) * interval '1 day'
             + v_sub.fixed_start_min * interval '1 minute';
  if timezone('America/Sao_Paulo', v_local) <= now() then
    v_local := v_local + interval '7 days';
  end if;

  loop
    select count(*) into v_have
      from public.appointments
     where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
       and consumed_from_plan = true and start_at > now()
       and (status <> 'CANCELLED' or plan_debited);
    exit when v_have >= v_cuts or v_guard > 60;
    v_guard := v_guard + 1;

    v_start := timezone('America/Sao_Paulo', v_local);

    -- Já reservado (ou debitado) nesse slot exato deste cliente? pula a semana.
    if exists (select 1 from public.appointments
                where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
                  and start_at = v_start and (status <> 'CANCELLED' or plan_debited)) then
      v_local := v_local + interval '7 days';
      continue;
    end if;
    -- Barbeiro ocupado em qualquer parte do intervalo do serviço? pula a semana.
    if public.barber_interval_busy(v_sub.fixed_barber_id, v_start, v_need) then
      v_local := v_local + interval '7 days';
      continue;
    end if;

    insert into public.appointments
      (tenant_id, client_id, barber_id, service_id, combo_plan_id, start_at, status, consumed_from_plan)
    values
      (v_sub.tenant_id, p_client_id, v_sub.fixed_barber_id, v_sub.fixed_service_id, v_sub.combo_plan_id, v_start, 'CONFIRMED', true)
    returning id into v_appt;

    insert into public.appointment_items
      (appointment_id, tenant_id, kind, ref_id, name, price_brl, qty, covered_by_plan, duration_min, added_later)
    values
      (v_appt, v_sub.tenant_id, 'service', v_sub.fixed_service_id, coalesce(v_svc.name,'Corte'),
       coalesce(v_svc.price_brl,0), 1, true, coalesce(v_svc.duration_min,30), false);

    v_local := v_local + interval '7 days';
  end loop;

  update public.client_subscriptions
     set saldo_cortes = (select count(*) from public.appointments
                          where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
                            and consumed_from_plan = true and start_at > now() and status <> 'CANCELLED')
   where id = v_sub.id;

  return v_have;
end $$;
