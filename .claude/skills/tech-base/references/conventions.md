# Conventions, deploy and staging

## Git
- `main` = production (Vercel auto-deploys on push). `staging` = Vercel Preview with a separate Supabase project (`STAGING.md`).
- Branches: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `spike/<slug>`. Git over **SSH** (`git@github.com:deviego/barberagencia.git`).
- Commits: Conventional Commits in **pt-BR**, imperative, scope in parentheses (nested/joined scopes allowed), em dash for detail. Examples from history:
  - `feat(admin/cliente): reconvidar cliente que ainda não criou acesso`
  - `fix(login): entrar por telefone funciona para conta com e-mail real`
  - `feat(fila): preço no serviço, quadro (último/atendimento/próximo), selo de plano; totem sem auto-print`
- Agents: commit on your branch, push your branch and open a PR. **Never** push `main`, force-push or merge. Diego does.

## Checks
- `npm run typecheck` (`tsc --noEmit`) is the only automated check (CI runs it on PRs).
- There is **no ESLint config** (`next lint` would prompt) and **no test runner**. For logic, add a `tsx` script with fictitious fixtures (pattern: `scripts/test-import.ts`, `npm run test:import` on the import branch). Say in the PR how you verified.
- `npm run dev` for local. `npm run build` = `prisma generate && next build`.

## Migrations (Supabase SQL)
1. Create a new file `supabase/schema-<next number>-<kebab-name>.sql`. Never edit an applied file.
2. Make it idempotent: `create table if not exists`, `create or replace function`, `drop policy if exists` + `create policy`, `alter table … add column if not exists`.
3. RLS: `alter table … enable row level security` plus read/admin policies using `auth_tenant_id()`, `is_admin()` and `owns_client()`. Revoke `anon` execute on sensitive RPCs.
4. Apply to **staging first**, then prod. Diego applies prod (no ledger, so write in the PR exactly which file to run and in what order).
5. App code should fail with a clear message if the migration isn't applied yet.

## Env vars (names only, never values)
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_APP_DOMAIN`, `NEXT_PUBLIC_MASTER_HOST`, `RESEND_API_KEY`, `NOTIFICATIONS_FROM`, `WA_SERVICE_URL`, `WA_SERVICE_TOKEN`, `REPORT_TOKEN`, `NEXT_PUBLIC_SALES_WHATSAPP`, `STAGING_DATABASE_URL` (the last three are missing from `.env.example`). `.env.local` is gitignored. Only `NEXT_PUBLIC_*` reaches the browser.

## Deploy
- App: Vercel, from `main` (`DEPLOY.md`). Preview deploys for branches and `staging`.
- WhatsApp gateway: Railway (`wa-gateway/DEPLOY-RAILWAY.md`); alternatives in `DEPLOY-ORACLE.md` and `render.yaml`.
- Release flow: PR → Reviewer (+ Security) → merge to `staging` or preview → QA → Diego merges to `main` → Vercel deploys → QA runs the regression checklist on prod (`tech-qa`).

## Code style
- Feature folders, server actions with zod validation, Server Components by default.
- Reuse `src/components/ui` primitives and `--bb-*` tokens. Tenant branding is applied through CSS vars (`lib/tenant/branding-style.ts`).
- Dates: store UTC, display America/Sao_Paulo. Phones: country code 55, digits only.
