-- schema-69: por barbeiro, "Atende agendamento" (#262, story #219). Aditiva e re-executável.
--
--   1. barbers.accepts_booking boolean not null default true: os barbeiros atuais seguem ligados.
--      ("Atende fila" já existe: barbers.accepts_queue, schema-16.)
--   2. public.barber_accepts_booking(barber, tenant): barbeiro ativo, da barbearia e que atende
--      agendamento. Barbeiro vazio (sem preferência) passa.
--   3. Regra de acesso do CLIENTE em appointments:
--      - appts_client_insert: além do que já conferia, só com barbeiro que atende agendamento;
--      - appts_client_update: o cliente só troca para barbeiro que atende agendamento. Se o
--        barbeiro não muda (cancelar, remarcar), passa como hoje, mesmo com ele desligado.
--      A agenda do dono (appts_admin) e as funções do plano fixo (security definer) não mudam.
--
-- Rollback (na ordem):
--   drop policy + create policy de appts_client_insert e appts_client_update como em schema.sql;
--   drop function if exists public.barber_accepts_booking(uuid, uuid);
--   drop function if exists public._appointment_barber(uuid);
--   alter table public.barbers drop column if exists accepts_booking;  (só com OK do Diego)

alter table public.barbers add column if not exists accepts_booking boolean not null default true;

-- Barbeiro pode receber agendamento do cliente nesta barbearia? (null = sem preferência: passa)
create or replace function public.barber_accepts_booking(p_barber_id uuid, p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_barber_id is null
      or exists (
        select 1 from public.barbers b
         where b.id = p_barber_id and b.tenant_id = p_tenant_id
           and b.active and b.accepts_booking
      );
$$;
revoke execute on function public.barber_accepts_booking(uuid, uuid) from public, anon;
grant execute on function public.barber_accepts_booking(uuid, uuid) to authenticated, service_role;

-- Barbeiro gravado hoje no agendamento (antes da alteração em curso). Só para a regra de acesso.
create or replace function public._appointment_barber(p_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select a.barber_id from public.appointments a where a.id = p_id;
$$;
revoke execute on function public._appointment_barber(uuid) from public, anon;
grant execute on function public._appointment_barber(uuid) to authenticated, service_role;

drop policy if exists appts_client_insert on public.appointments;
create policy appts_client_insert on public.appointments
  for insert with check (
    public.owns_client(client_id)
    and tenant_id = public.auth_tenant_id()
    and public.barber_accepts_booking(barber_id, tenant_id)
  );

drop policy if exists appts_client_update on public.appointments;
create policy appts_client_update on public.appointments
  for update using (public.owns_client(client_id))
  with check (
    public.owns_client(client_id)
    and (
      barber_id is not distinct from public._appointment_barber(id)
      or public.barber_accepts_booking(barber_id, tenant_id)
    )
  );
