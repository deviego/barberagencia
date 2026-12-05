-- schema-67: plano fixo com frequência (#214, story #209). Aditiva e re-executável; nada é apagado.
--
--   1. client_subscriptions.fixed_every_weeks (1 a 4, padrão 1 = toda semana) e fixed_anchor_date
--      (data do primeiro horário, que define as semanas de atendimento). Planos atuais ficam
--      "toda semana" pelo padrão e as reservas atuais não mudam.
--   2. _fixed_first_local(): primeira ocorrência futura (hora local) na cadência: a partir da
--      data-âncora, de 7*N em 7*N dias; sem âncora, a próxima ocorrência do dia/hora (como hoje).
--   3. ensure_fixed_reservations e add_fixed_makeup (cópia da schema-33): o passo de 7 dias vira
--      7*N, alinhado à âncora. Semanas de folga não geram reserva; o débito ("Remover um corte")
--      só alcança reservas geradas, então também não cai em semana de folga.
--   4. activate_fixed_plan com frequência e âncora (cópia da schema-59 + 2 parâmetros), com as
--      validações (FIXED_EVERY_WEEKS_INVALID, FIXED_ANCHOR_WEEKDAY, FIXED_ANCHOR_PAST). Mudar
--      frequência ou âncora cancela só as reservas fixas futuras não atendidas nem debitadas (regra
--      da schema-59) e gera as novas; o passado não muda. A versão de 6 parâmetros continua e
--      passa a chamar a nova com "toda semana" (código anterior ao deploy segue funcionando).
--
-- Rollback (nesta ordem):
--   1. voltar o código para a chamada de 6 parâmetros;
--   2. reaplicar ensure_fixed_reservations e add_fixed_makeup da schema-33 e activate_fixed_plan
--      (6 parâmetros) da schema-59;
--   3. drop function if exists public.activate_fixed_plan(uuid, uuid, int, int, uuid, uuid, int, date);
--      drop function if exists public._fixed_first_local(int, int, int, date);
--   4. as duas colunas podem ficar (planos a cada N semanas voltariam a gerar toda semana). Não apagar.

-- 1) Colunas -------------------------------------------------------------------------------------
alter table public.client_subscriptions add column if not exists fixed_every_weeks smallint not null default 1;
alter table public.client_subscriptions add column if not exists fixed_anchor_date date;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'client_subscriptions_fixed_every_weeks_check') then
    alter table public.client_subscriptions
      add constraint client_subscriptions_fixed_every_weeks_check check (fixed_every_weeks between 1 and 4);
  end if;
end $$;

-- 2) Primeira ocorrência futura na cadência ----------------------------------------------------------
create or replace function public._fixed_first_local(
  p_weekday int, p_start_min int, p_every_weeks int, p_anchor date
) returns timestamp language plpgsql stable set search_path = public as $$
declare
  v_now  timestamp := timezone('America/Sao_Paulo', now());
  v_step interval  := make_interval(days => 7 * greatest(1, coalesce(p_every_weeks, 1)));
  v_base timestamp;
  v_k    int;
begin
  if p_anchor is null then
    v_base := date_trunc('day', v_now)
              + (((p_weekday - extract(dow from v_now)::int) + 7) % 7) * interval '1 day'
              + p_start_min * interval '1 minute';
    if v_base <= v_now then v_base := v_base + v_step; end if;
    return v_base;
  end if;
  v_base := p_anchor::timestamp + p_start_min * interval '1 minute';
  if v_base <= v_now then
    v_k := floor(extract(epoch from (v_now - v_base)) / extract(epoch from v_step))::int + 1;
    v_base := v_base + v_k * v_step;
  end if;
  while v_base <= v_now loop v_base := v_base + v_step; end loop;
  return v_base;
end $$;
revoke all on function public._fixed_first_local(int, int, int, date) from public, anon, authenticated;

-- 3) Geração de reservas e reposição -----------------------------------------------------------------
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
  v_step interval;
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

  -- Próxima ocorrência do weekday, no horário fixo (hora local BR), estritamente futura.
  -- #214: primeira ocorrência futura na cadência (a cada N semanas a partir da data-âncora).
  v_step := make_interval(days => 7 * greatest(1, coalesce(v_sub.fixed_every_weeks, 1)));
  v_local := public._fixed_first_local(v_sub.fixed_weekday, v_sub.fixed_start_min,
                                       v_sub.fixed_every_weeks, v_sub.fixed_anchor_date);

  loop
    -- Janela: reservas ativas + datas debitadas (estas ocupam a vaga sem gerar corte).
    select count(*) into v_have
      from public.appointments
     where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
       and consumed_from_plan = true and start_at > now()
       and (status <> 'CANCELLED' or plan_debited);
    exit when v_have >= v_cuts or v_guard > 60;
    v_guard := v_guard + 1;

    v_start := timezone('America/Sao_Paulo', v_local);

    -- Já reservado (ou debitado) nesse slot? pula a semana.
    if exists (select 1 from public.appointments
                where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
                  and start_at = v_start and (status <> 'CANCELLED' or plan_debited)) then
      v_local := v_local + v_step;
      continue;
    end if;
    -- Slot do barbeiro já ocupado (por qualquer cliente)? pula a semana.
    if exists (select 1 from public.appointments
                where barber_id = v_sub.fixed_barber_id and start_at = v_start
                  and status in ('REQUESTED','CONFIRMED','ALT_OFFERED')) then
      v_local := v_local + v_step;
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

    v_local := v_local + v_step;
  end loop;

  -- Saldo = só as reservas ativas (debitadas são CANCELLED e ficam de fora).
  update public.client_subscriptions
     set saldo_cortes = (select count(*) from public.appointments
                          where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
                            and consumed_from_plan = true and start_at > now() and status <> 'CANCELLED')
   where id = v_sub.id;

  return v_have;
end $$;

create or replace function public.add_fixed_makeup(p_client_id uuid)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  v_sub record; v_svc record; v_local timestamp; v_start timestamptz; v_appt uuid; v_guard int := 0; v_step interval;
begin
  if not public.is_admin_of_client(p_client_id) then raise exception 'forbidden'; end if;
  select s.*, c.booking_mode as plan_mode into v_sub
    from public.client_subscriptions s join public.combo_plans c on c.id = s.combo_plan_id
   where s.client_id = p_client_id and s.status = 'ACTIVE' limit 1;
  if v_sub is null or v_sub.plan_mode <> 'FIXED' then raise exception 'sem plano fixo ativo'; end if;

  select name, price_brl, duration_min into v_svc from public.services where id = v_sub.fixed_service_id;

  -- começa após a última reserva futura (ou próxima ocorrência) e acha o 1º slot livre
  select max(start_at) into v_start from public.appointments
   where client_id = p_client_id and combo_plan_id = v_sub.combo_plan_id
     and consumed_from_plan = true and start_at > now() and status <> 'CANCELLED';
  -- #214: a reposição cai no próximo horário da cadência (a cada N semanas).
  v_step := make_interval(days => 7 * greatest(1, coalesce(v_sub.fixed_every_weeks, 1)));
  if v_start is null then
    v_local := public._fixed_first_local(v_sub.fixed_weekday, v_sub.fixed_start_min,
                                         v_sub.fixed_every_weeks, v_sub.fixed_anchor_date);
  else
    v_local := timezone('America/Sao_Paulo', v_start) + v_step;
  end if;

  loop
    v_guard := v_guard + 1; exit when v_guard > 60;
    v_start := timezone('America/Sao_Paulo', v_local);
    if exists (select 1 from public.appointments
                where barber_id = v_sub.fixed_barber_id and start_at = v_start
                  and status in ('REQUESTED','CONFIRMED','ALT_OFFERED')) then
      v_local := v_local + v_step; continue;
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

-- 4) Ativar / mudar o horário fixo com frequência ------------------------------------------------
create or replace function public.activate_fixed_plan(
  p_client_id uuid, p_combo_id uuid, p_weekday int, p_start_min int, p_barber_id uuid, p_service_id uuid,
  p_every_weeks int, p_anchor_date date
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  t_id uuid; sub_id uuid; v_mode text; v_service uuid;
  v_old record; v_old_mode text;
  v_anchor date; v_today date := (timezone('America/Sao_Paulo', now()))::date;
begin
  if not public.is_admin_of_client(p_client_id) then raise exception 'forbidden'; end if;
  select tenant_id into t_id from public.clients where id = p_client_id;
  select booking_mode into v_mode from public.combo_plans where id = p_combo_id and tenant_id = t_id;
  if v_mode is null then raise exception 'combo inválido'; end if;
  if v_mode <> 'FIXED' then raise exception 'combo não é de horário fixo'; end if;
  if p_weekday is null or p_start_min is null or p_barber_id is null then
    raise exception 'defina dia, horário e barbeiro';
  end if;
  -- #214: frequência de 1 a 4 semanas; data-âncora no dia escolhido e não no passado.
  if p_every_weeks is null or p_every_weeks < 1 or p_every_weeks > 4 then
    raise exception 'FIXED_EVERY_WEEKS_INVALID';
  end if;
  if p_anchor_date is not null then
    if extract(dow from p_anchor_date)::int <> p_weekday then raise exception 'FIXED_ANCHOR_WEEKDAY'; end if;
    if p_anchor_date < v_today then raise exception 'FIXED_ANCHOR_PAST'; end if;
  end if;
  -- Barbeiro precisa ser da mesma barbearia (senão a reserva ocuparia a agenda de outra).
  if not exists (select 1 from public.barbers where id = p_barber_id and tenant_id = t_id) then
    raise exception 'barbeiro inválido';
  end if;

  -- Serviço vem do plano (ou do parâmetro, ou o 1º serviço ativo como último recurso).
  v_service := coalesce(
    p_service_id,
    (select service_id from public.combo_plans where id = p_combo_id),
    (select id from public.services where tenant_id = t_id and active = true order by price_brl limit 1)
  );
  if v_service is null then raise exception 'cadastre ao menos um serviço para ativar o plano'; end if;
  if not exists (select 1 from public.services where id = v_service and tenant_id = t_id) then
    raise exception 'serviço inválido';
  end if;

  -- Trava a assinatura durante a troca.
  select s.id, s.combo_plan_id, s.fixed_weekday, s.fixed_start_min, s.fixed_barber_id, s.fixed_service_id,
         s.fixed_every_weeks, s.fixed_anchor_date
    into v_old
    from public.client_subscriptions s
   where s.client_id = p_client_id
   limit 1
   for update;
  sub_id := v_old.id;

  -- Data-âncora: a informada; sem ela, mantém a atual se dia e hora não mudaram (re-salvar não
  -- muda a cadência); senão, a próxima ocorrência do dia/hora escolhidos.
  v_anchor := coalesce(
    p_anchor_date,
    case when v_old.fixed_anchor_date is not null
          and v_old.fixed_weekday is not distinct from p_weekday
          and v_old.fixed_start_min is not distinct from p_start_min
         then v_old.fixed_anchor_date end,
    (public._fixed_first_local(p_weekday, p_start_min, 1, null))::date
  );

  if sub_id is null then
    insert into public.client_subscriptions
      (tenant_id, client_id, combo_plan_id, saldo_cortes, status, fixed_weekday, fixed_start_min, fixed_barber_id, fixed_service_id,
       fixed_every_weeks, fixed_anchor_date)
    values (t_id, p_client_id, p_combo_id, 0, 'ACTIVE', p_weekday, p_start_min, p_barber_id, v_service,
            p_every_weeks, v_anchor)
    returning id into sub_id;
  else
    -- Plano fixo anterior substituído (outro plano, ou o mesmo em outro horário): as reservas
    -- futuras dele saem da agenda antes de criar as do plano/horário novo.
    select booking_mode into v_old_mode from public.combo_plans where id = v_old.combo_plan_id;
    if v_old_mode = 'FIXED' and (
         v_old.combo_plan_id is distinct from p_combo_id
      or v_old.fixed_weekday is distinct from p_weekday
      or v_old.fixed_start_min is distinct from p_start_min
      or v_old.fixed_barber_id is distinct from p_barber_id
      or v_old.fixed_service_id is distinct from v_service
      or v_old.fixed_every_weeks is distinct from p_every_weeks
      or (v_old.fixed_anchor_date is distinct from v_anchor
          -- Plano semanal de antes da 67 (sem âncora) re-salvo sem data: a âncora nova é a
          -- próxima ocorrência, mesma cadência de antes; as reservas ficam como estão.
          and not (v_old.fixed_anchor_date is null and p_anchor_date is null
                   and p_every_weeks = 1 and coalesce(v_old.fixed_every_weeks, 1) = 1))
    ) then
      perform public._cancel_future_plan_reservations(t_id, p_client_id, v_old.combo_plan_id);
    end if;

    update public.client_subscriptions
       set combo_plan_id = p_combo_id, status = 'ACTIVE',
           fixed_weekday = p_weekday, fixed_start_min = p_start_min,
           fixed_barber_id = p_barber_id, fixed_service_id = v_service,
           fixed_every_weeks = p_every_weeks, fixed_anchor_date = v_anchor
     where id = sub_id;
  end if;

  perform public.ensure_fixed_reservations(p_client_id);
  return sub_id;
end $$;

revoke execute on function public.activate_fixed_plan(uuid, uuid, int, int, uuid, uuid, int, date) from public, anon;
grant execute on function public.activate_fixed_plan(uuid, uuid, int, int, uuid, uuid, int, date) to authenticated;

-- Versão de 6 parâmetros (código anterior): mesma regra, "toda semana", âncora automática.
create or replace function public.activate_fixed_plan(
  p_client_id uuid, p_combo_id uuid, p_weekday int, p_start_min int, p_barber_id uuid, p_service_id uuid
) returns uuid language plpgsql security definer set search_path = public as $$
begin
  return public.activate_fixed_plan(p_client_id, p_combo_id, p_weekday, p_start_min, p_barber_id, p_service_id, 1, null);
end $$;
