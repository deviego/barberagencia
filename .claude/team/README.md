# Barber Agência — team, skills and agents

Everything here is versioned so the team survives a change of machine or setup.
Claude Code loads `.claude/skills/*` and `.claude/agents/*` automatically when it runs inside this repo.

## Org chart
```
Diego (founder: decides, merges, deploys)
├── Maestro: ops orchestrator (sales, support, marketing), "Operations Hub" note
└── CTO: tech orchestrator (this team)
    ├── Product:   PM · PO · Product Analyst
    ├── Delivery:  Tech Lead → Dev Frontend · Dev Backend · Specialist
    └── Quality:   Reviewer · Security · QA
```

## Area → skills
| Area | Skill (`.claude/skills/`) | Reuses |
|---|---|---|
| Shared (tech) | `tech-base` | — |
| Shared (business) | `barber-agencia-base` | — |
| Product | `tech-product-manager`, `tech-product-owner`, `tech-product-analyst` | customer-research, churn-prevention, offers, barber-concorrentes |
| Engineering | `tech-tech-lead`, `tech-dev-frontend`, `tech-dev-backend`, `tech-specialist` | design-taste-frontend, high-end-visual-design, agents barber-dev-landing / barber-dev-importacao / barber-analista-migracao / barber-llm-seo |
| Quality | `tech-reviewer`, `tech-qa`, `tech-security` | /code-review, /simplify, /security-review, claude-in-chrome |
| Sales & support (Maestro) | `barber-vendedor`, `barber-closer`, `barber-sdr-prospeccao`, `barber-suporte`, `barber-marketing-copy`, `barber-concorrentes` | — |

Subagents (`.claude/agents/`): `barber-analista-conversas`, `barber-analista-migracao`, `barber-copy-objecoes`, `barber-criador-anuncios`, `barber-dev-importacao`, `barber-dev-landing`, `barber-llm-seo`, `barber-pesquisa-concorrentes`.

## Delivery flow
```
PM: Epic ─▶ PO: Stories (AC) ─▶ Tech Lead: Tasks ─▶ Dev FE/BE/Specialist: branch + PR
   ─▶ Reviewer (+ Security if SQL/RLS/auth/billing/WA) ─▶ QA on preview/staging
   ─▶ PO accepts ─▶ Diego merges + deploys ─▶ QA regression on prod
```
Board columns: Backlog → Ready → In Progress → In Review → QA → Done (+ Blocked). Details in `skills/tech-base/references/github-flow.md`.

## New machine
1. Clone the repo (SSH) and open Claude Code inside it. The skills and agents load from `.claude/`.
2. Optional: link the business skills globally so other projects see them too:
   `for s in .claude/skills/barber-*; do ln -sfn "$PWD/$s" ~/.claude/skills/; done`
3. `gh auth login --git-protocol ssh --scopes project,repo,workflow`.
4. Recreate the Maestri roles from `.claude/team/maestri-roles.md`.

The repo copy of the `barber-*` skills is the source of truth. Edit it here and commit.
