-- schema-73: lembrete de horário nasce ligado, 1 hora antes.
-- O lembrete fica amarrado ao start_at. Reagendar (outro horário) não reaproveita
-- o envio anterior: o job vê a diferença e manda de novo, uma vez só.
-- Re-executável. Depende da schema-72 (appointment_reminders e as colunas em tenant_settings).
-- Não altera linhas de agendamento. Não rode daqui contra produção: aplique este arquivo no banco.
--
-- Rollback:
--   alter table public.appointment_reminders drop column if exists for_start_at;
--   alter table public.tenant_settings alter column appointment_reminder_enabled set default false;
--   alter table public.tenant_settings alter column appointment_reminder_lead_min set default 120;

-- 1) Padrão novo: ligado, 60 minutos. Quem já salvou outra combinação não muda.
--    false + 120 é o padrão de fábrica da schema-72 (ninguém escolheu). Esse caso entra no padrão novo.
alter table public.tenant_settings
  alter column appointment_reminder_enabled set default true;

alter table public.tenant_settings
  alter column appointment_reminder_lead_min set default 60;

update public.tenant_settings
set appointment_reminder_enabled = true,
    appointment_reminder_lead_min = 60,
    updated_at = now()
where appointment_reminder_enabled = false
  and appointment_reminder_lead_min = 120;

-- 2) Horário coberto pelo lembrete. SENT/SENDING para outro start_at não conta.
alter table public.appointment_reminders
  add column if not exists for_start_at timestamptz;

update public.appointment_reminders r
set for_start_at = a.start_at
from public.appointments a
where r.appointment_id = a.id
  and r.for_start_at is null;

delete from public.appointment_reminders where for_start_at is null;

alter table public.appointment_reminders
  alter column for_start_at set not null;

comment on column public.appointment_reminders.for_start_at is
  'start_at para o qual este lembrete vale. Horário diferente exige outro envio.';
