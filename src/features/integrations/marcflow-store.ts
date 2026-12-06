import "server-only";
import { randomUUID } from "crypto";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { writeDefaultBillingTerms } from "@/features/billing/terms";
import { digitosTelefone, type MarcflowStore } from "./marcflow-barbearia";

type Admin = ReturnType<typeof createSupabaseAdminClient>;

function senhaTemporaria() {
  return "Bb" + randomUUID().replace(/-/g, "").slice(0, 10) + "#7";
}

function emailJaExiste(message: string) {
  return /already|registered|exists|duplicate/i.test(message);
}

/**
 * Adaptador do service role. A senha temporária fica só aqui e não volta na resposta:
 * o acesso é o link de recuperação.
 */
export function storeMarcflow(admin: Admin): MarcflowStore {
  return {
    async contratoPorEmail(email) {
      const padrao = email.replace(/[%_\\]/g, (c) => `\\${c}`);
      const { data } = await admin
        .from("tenant_contracts")
        .select("tenant_id, plan, status, contact_email")
        .ilike("contact_email", padrao)
        .limit(1)
        .maybeSingle();
      if (!data?.tenant_id) return null;
      return {
        tenantId: String(data.tenant_id),
        email: String(data.contact_email ?? email).toLowerCase(),
        plano: String(data.plan ?? ""),
        contratoStatus: String(data.status ?? "PENDING"),
      };
    },

    async emailDoTelefone(digitos, emailDestaConta) {
      const { data: rpc } = await admin.rpc("auth_email_for_phone", { p_digits: digitos });
      const doCliente = typeof rpc === "string" ? rpc.toLowerCase() : "";
      if (doCliente && doCliente !== emailDestaConta) return doCliente;

      for (let from = 0; from < 2000; from += 400) {
        const { data: rows } = await admin
          .from("tenant_contracts")
          .select("contact_email, contact_phone")
          .not("contact_phone", "is", null)
          .range(from, from + 399);
        for (const row of rows ?? []) {
          const mail = String(row.contact_email ?? "").toLowerCase();
          if (!mail || mail === emailDestaConta) continue;
          if (digitosTelefone(String(row.contact_phone ?? "")) === digitos) return mail;
        }
        if (!rows || rows.length < 400) break;
      }
      return null;
    },

    async slugOcupado(slug) {
      const { data } = await admin.from("tenants").select("id").eq("subdomain", slug).maybeSingle();
      return !!data;
    },

    async criar(input) {
      const baseRow = {
        name: input.nome,
        subdomain: input.slug,
        saas_plan: input.plano,
        status: "ACTIVE",
        queue_enabled: input.fila,
      };
      const ins = await admin.from("tenants").insert(baseRow).select("id").single();
      const tenantId = ins.data?.id as string | undefined;
      if (ins.error || !tenantId) return { ok: false as const, erro: "falha" as const };

      await writeDefaultBillingTerms(admin, tenantId, input.plano, null);
      await admin.from("branding").insert({ tenant_id: tenantId, logo_text: input.nome.slice(0, 2).toUpperCase() });
      await admin.from("tenant_settings").upsert({ tenant_id: tenantId, phone: input.telefone }, { onConflict: "tenant_id" });

      const now = new Date().toISOString();
      await admin.from("tenant_contracts").upsert(
        {
          tenant_id: tenantId,
          plan: input.plano,
          trial_enabled: false,
          trial_started_at: now,
          trial_ends_at: now,
          status: "PENDING",
          trade_name: input.nome,
          responsible_name: input.responsavel,
          contact_email: input.email,
          contact_phone: input.telefone,
        },
        { onConflict: "tenant_id" },
      );

      const { data: created, error: uErr } = await admin.auth.admin.createUser({
        email: input.email,
        password: senhaTemporaria(),
        email_confirm: true,
        user_metadata: { full_name: input.responsavel, tenant_subdomain: input.slug, phone: input.telefone },
      });
      if (uErr || !created?.user) {
        await admin.from("tenants").delete().eq("id", tenantId);
        return { ok: false as const, erro: uErr && emailJaExiste(uErr.message) ? "email_em_uso" : "falha" };
      }

      await admin.from("memberships").update({ role: "UNIT_ADMIN" }).eq("user_id", created.user.id).eq("tenant_id", tenantId);
      return { ok: true as const, tenantId };
    },

    async link(email) {
      const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });
      const token = data?.properties?.hashed_token;
      if (error || !token) return null;
      return token;
    },
  };
}
