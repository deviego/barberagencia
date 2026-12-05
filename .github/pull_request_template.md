Closes #

## What and why
<!-- One paragraph. Link the story's AC. -->

## How to test
<!-- Steps for QA on preview/staging, with a test shop slug. -->

## Checklist
- [ ] `npm run typecheck` passes (CI). No ESLint config or test runner yet: say how you verified
- [ ] Every query is scoped to the tenant; service-role use (if any) is justified below
- [ ] New/changed table → new `supabase/schema-NN-*.sql` with RLS (old migrations untouched) + how to apply/rollback
- [ ] UI has loading / empty / error / plan-gated states and works at 360px
- [ ] pt-BR copy matches the product truth (no false claims, prices = planos-e-precos.md)
- [ ] No secrets or real customer data in the diff or fixtures
- [ ] Security review requested if this touches SQL, RLS, auth, billing or the WhatsApp gateway

## Screenshots
