---
name: tech-base
description: Shared engineering knowledge for every Barber Agência tech-team role — what the product is, how the codebase is organized (Next.js App Router route groups per persona, src/features modules, Supabase with RLS, wa-gateway), conventions, deploy, and the GitHub ticket flow. Load before any tech-* role skill and before touching code in ~/Documents/trabalho/barberagencia.
---

# Barber Agência — tech base

Repo: `~/Documents/trabalho/barberagencia` (GitHub `deviego/barberagencia`, git over SSH). Product truth for copy, plans and promises lives in skill `barber-agencia-base`: load it too.

## The product in one paragraph
A white-label, multi-tenant SaaS for barbershops. The end client books, subscribes to a cut plan (balance or **plano fixo** with a weekly fixed slot) and joins the walk-in **fila** through the shop's own link `/b/<slug>`. The owner (`/admin`) runs agenda, comanda, finance, clients, plans, products, WhatsApp notices and the queue (totem + TV board). The platform master (`/master`) onboards shops, records manual SaaS payments and reports. Distributors (`/distributor`) sell products to shops (orders). There's also a network view (`/rede`, still mock) and an affiliate program (partners). SaaS plans: Personal / Essencial / Advance (`src/lib/entitlements.ts`).

## Team (Maestri canvas, under the CTO)
PM → PO → Tech Lead → Dev Frontend / Dev Backend / Specialist → Reviewer (+ Security) → QA → PO accepts → Diego merges and deploys. Skills: `tech-product-manager`, `tech-product-owner`, `tech-product-analyst`, `tech-tech-lead`, `tech-dev-frontend`, `tech-dev-backend`, `tech-specialist`, `tech-reviewer`, `tech-qa`, `tech-security`. Org chart: `.claude/team/README.md`.

## Non-negotiables (all roles)
1. **Tenant isolation.** Shop A never sees shop B. RLS on every table, a server-side tenant check, and justified service-role use only.
2. **Product truth.** No false claims in UI or landing: no result numbers, no free trial, no SMS/AI bot/NF-e/API/card billing promises (`barber-agencia-base/references/provas.md`).
3. **WhatsApp is unofficial (Baileys).** No bulk sending, ever.
4. **LGPD.** No real customer data in git, fixtures, issues, logs or chat. Never paste secrets; use variable names.
5. **Only Diego merges to `main`, applies migrations to prod and deploys.** Agents work on branches and open PRs. They never push `main` and never force-push.
6. Run `maestri list` to find teammates, and read the **"Operations Hub"** note before starting work.

## References
| File | Read when |
|---|---|
| `references/architecture.md` | Before any code task: routes, modules, data layer, auth, tenant, gateway, known risks |
| `references/conventions.md` | Before a branch, commit, migration or PR; deploy and staging |
| `references/github-flow.md` | Creating or moving tickets, opening or reviewing PRs |
