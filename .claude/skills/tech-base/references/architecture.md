# Architecture (checked 2026-11-06)

Stack: Next 15.5 App Router, React 19, TS strict, Tailwind (`--bb-*` tokens), Supabase (`@supabase/ssr`, supabase-js), zod, react-hook-form, TanStack Query, recharts, xlsx/papaparse, qrcode. Node ≥ 20. Path alias `@/*` → `src/*`. UI copy, routes and commits are in pt-BR.

## Route groups (`src/app`)
| Path | User | Notes |
|---|---|---|
| `(admin)/admin` | Shop owner/staff (`UNIT_ADMIN`+); MASTER in "acting as" | `(panel)/` dashboard, agenda, barbeiros, clientes, config, fila, financeiro, fornecedores, marketing-place, pedidos, produtos, servicos, solicitacoes, suporte. Guard `isUnitAdmin`; `tenant.kind==="DISTRIBUTOR"` → `/distributor` |
| `(master)/master` | Platform owner | barbearias (+`[id]/importar`), billing, distribuidores, onboarding, parceiros, planos-saas, relatorios, temas. Guard `isMaster` |
| `(network)/rede` | `NETWORK_ADMIN`+ | entitlement `network.multiUnit`; **mock data** |
| `(distributor)/distributor` | Distributor tenant | clientes, config, extrato, pedidos, produtos; own login |
| `(legal)` | Public | termos, privacidade |
| `b/[slug]` | Public shop link | sets cookie `bb_tenant` → `/client`; `fila/` → `/client/fila`; `painel/` TV board (public); `totem/` kiosk (secret token) |
| `client` | End client | `(app)/` agendar, agendamentos, reagendar, fila, meu-plano, pedidos, produtos, perfil, suporte…; `(guest)/` login, cadastro, otp, recuperar/redefinir-senha |
| `convite/[token]` | Invited client | RPC `invite_info` |
| `api/master/report` | Gateway cron or MASTER | `x-report-token` (constant-time) or MASTER session |
| `/` | Public | marketing landing (`features/landing`, `features/seo`) |

## Feature modules (`src/features/<name>/`)
Pattern: `actions.ts` ("use server" mutations), `data.ts` (server reads), `components/`, `nav.ts`.
admin (whole shop panel; `crud-actions.ts` generic whitelist save/delete; `whatsapp-actions.ts`) · auth (`signInWithIdentifier` phone-or-email, `registerClientAccount`, view-as-client) · billing (manual SaaS payments) · client (end-client app) · contract (digital contract + PDF) · distributor · import (competitor CSV/XLSX wizard; v2 pipeline on `feat/importacao-concorrentes`) · landing · messages (WA templates) · orders (shop → distributor) · partners (affiliates, `?ref=`) · plan (gating UI, upgrade requests) · platform (master stats, tenants, acting tenant, reports) · queue (fila, totem, TV board) · seo.
Shared UI: `src/components/ui`, `nav/`, `gate.tsx` (entitlement gate), `theme/`, `brand/`.

## Auth, session and tenant
- **Per-area cookies** (`lib/supabase/area.ts`): `sb-cli` (`/client`), `sb-stf` (admin/master/rede), `sb-dst` (`/distributor`). Middleware sets header `x-bb-area`.
- `lib/supabase/server.ts` uses the anon key + user JWT (RLS applies). Acting tenant cookie `bb_act_tenant` → header `x-act-tenant`, which the DB honors only for MASTER.
- `lib/supabase/admin.ts` `createSupabaseAdminClient()` = **service role, bypasses RLS**, server-only.
- `lib/auth/session.ts` `getSessionUser()` picks the highest-ranked membership (CLIENT < UNIT_ADMIN < NETWORK_ADMIN < MASTER).
- Phone login: phone-only accounts use the synthetic email `c{digits}@cliente.barberagencia.app`. `auth_email_for_phone` RPC resolves phone → email.
- `lib/tenant/resolve.ts` `getCurrentTenant()`: membership tenant → cookie `bb_tenant` slug (service-role lookup) → neutral tenant. No subdomain routing yet.
- Middleware: redirects vercel.app → barberagencia.com, public prefixes (`/b`, `/convite`, legal, `/api/master/report`…), and login redirects per area. **Role checks live in layouts and actions**, not middleware. Security headers are in `next.config.mjs`.
- RBAC `lib/rbac.ts`; plans and limits `lib/entitlements.ts`, `lib/plan/effective.ts` (trial → `gated`).

## Data layer
- **Runtime is 100% supabase-js.** `prisma/schema.prisma` and `lib/db/scoped.ts` are stale and unused. Never run `prisma migrate`/`db push` against prod.
- Migrations are hand-written idempotent SQL in `supabase/`, **applied manually** (SQL Editor or Diego's local untracked `dbadmin.mjs`) with no ledger table. Order: `schema.sql`, `seed.sql`, named files (`schema-tenant`, `-unit`, `-wa`, `-actas`, `-fixed-plan`…), then `schema-2…31` (11 and 12 are missing). Staging bootstrap: `scripts/bootstrap-staging.mjs` (refuses prod URLs).
- RLS helpers (SECURITY DEFINER): `auth_tenant_id()`, `auth_role()`, `is_admin()`, `owns_client(cid)`. Policies `*_read` (`tenant_id = auth_tenant_id()`) and `*_admin` (`… and is_admin()`). Service-role-only tables (RLS on, no policies): `wa_sessions`, `saas_payments`. Code also adds `.eq("tenant_id", …)` manually.
- Main tables: tenants, branding, tenant_settings, tenant_contracts, profiles, memberships, barbers, working_hours, schedule_blocks, services, products, combo_plans (+services), clients, children, client_subscriptions (saldo_cortes, fixed_*), client_invites, appointments (+appointment_items = comanda), plan_requests, plan_upgrade_requests, product_reservations, queue_entries, sales (+items), payments, financial_entries, campaigns, notification_log, audit_log, saas_payments, partners, distributor_customers, orders (+items), wa_sessions.
- Key RPCs: `consume_cut`, `return_cut`, `assign_combo`, `activate_fixed_plan`, `ensure_fixed_reservations`, `add_fixed_makeup`, `cancel_future_plan_appointments`, `invite_info`, `auth_email_for_phone`. Realtime is used in the confirmation view and the admin shell. Storage: `avatars`, `products`, logos.

## Billing and plans
- Plans in `lib/entitlements.ts` (limits for subscribers, professionals and appointments per month, plus feature flags). The barber limit is also enforced by a DB trigger (schema-15). The plan lives in `tenants.saas_plan`.
- SaaS billing is **manual** (schema-23). MASTER records a payment, which extends `tenant_contracts.paid_until` and sets the status to ACTIVE. Stripe env vars exist, but there is no Stripe code. End clients pay at the shop.
- Plano fixo: `combo_plans.booking_mode='FIXED'` plus `client_subscriptions.fixed_*`. `ensure_fixed_reservations` keeps a rolling window (America/Sao_Paulo). It supports makeup sessions, removing a cut (`plan_debited`) and `forfeit_on_noshow`.

## Notifications and WhatsApp
- `src/server/notifications/`: `whatsapp.ts` → `${WA_SERVICE_URL}/sessions/{tenantId}/send` (header `x-wa-token`, skips silently if not configured), `resend.ts` email, `notify.ts` orchestrator (service role).
- `wa-gateway/`: standalone Node 22 service (express + Baileys). One session per tenant, credentials in `wa_sessions`, watchdog reconnect. Endpoints `/sessions/:tenantId/{connect,pair,status,send,check,logout}` and `/health`, plus the monthly report cron. It runs on Railway (prod); `render.yaml` is an alternative but uses the free plan, which sleeps.

## Known risks (audit targets)
1. Service role is used in about 25 files (queue ×13, partners, orders, platform, plan, billing, contract, distributor, import, admin, auth, notify, resolve). Tenant safety there depends on manual filters.
2. `/b/[slug]/painel` shows client first names and ticket numbers publicly via service role.
3. `auth_email_for_phone` is not tenant-scoped: the same phone at two shops resolves to the oldest account.
4. One tenant per user: a client of two shops sees only one.
5. MASTER can act as any tenant through `x-act-tenant`, so keep MASTER memberships tight.
6. Billing is not enforced: `paid_until`/`SUSPENDED` don't gate access.
7. Prisma drift (see above). 8. No migration ledger, plus numbering gaps.
9. No tests, no ESLint config, mock data still in some screens, CSP allows `unsafe-inline`/`unsafe-eval`.
10. Baileys can get a shop's number banned.
