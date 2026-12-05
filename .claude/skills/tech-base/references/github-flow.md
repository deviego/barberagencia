# GitHub flow — tickets, board, PRs

Repo: `deviego/barberagencia` (git over **SSH**: `git@github.com:deviego/barberagencia.git`).
Board: GitHub Project v2 **"Barber Agência — Produto"** (owner `deviego`).

## Ticket types (labels `type:*`)
| Type | Who creates | Template | Contains |
|---|---|---|---|
| `type:epic` | Product Manager | Epic | problem, persona, goal, success metric, stories checklist |
| `type:story` | Product Owner | Story | As a / I want / so that, Given/When/Then AC, plan gating, copy |
| `type:task` | Tech Lead | Task | parent story, approach, files, migration y/n, owner role |
| `type:bug` | QA / anyone | Bug | steps, expected, actual, persona, plan, test tenant, severity |
| `type:spike` | Tech Lead / Specialist | Task (label spike) | question, time-box, finding doc path |

Other labels: `area:frontend|backend|db|security|infra|product`, `prio:p0` (now) … `prio:p3` (someday), `role:pm|po|analyst|tech-lead|frontend|backend|specialist|reviewer|qa|security`, `blocked`.

## Board columns (Status field)
`Backlog` → `Ready` → `In Progress` → `In Review` → `QA` → `Done` (+ `Blocked`)

| Move | Who | Gate |
|---|---|---|
| → Backlog | auto when added | — |
| Backlog → Ready | PO | AC written, plan gating stated, Tech Lead has seen it |
| Ready → In Progress | dev picking it up | branch created, assignee set |
| In Progress → In Review | auto when the PR opens (`project-flow.yml`) | PR links `Closes #N` |
| In Review → QA | auto when the PR merges | Reviewer approved (+ Security when needed), CI green |
| QA → Done | QA + PO | all AC pass with evidence, PO accepted |
| any → Blocked | anyone | comment says what blocks and who can unblock |

## Branches and PRs
- Branch from `main`: `feat/<slug>`, `fix/<slug>`, `chore/<slug>`, `spike/<slug>`.
- One story = one branch = one PR (big stories may have one PR per task).
- The PR body uses `.github/pull_request_template.md` and **must** contain `Closes #<issue>`.
- Commits are Conventional Commits in pt-BR with a scope, e.g. `feat(fila): ...`, `fix(login): ...`.
- **Only Diego merges to `main` and deploys.** Agents never push to `main` and never force-push.

## Useful gh commands
```
gh issue create --template story.yml            # or: --title ... --label type:story --body-file ...
gh issue list --label type:story --state open
gh project item-list <number> --owner deviego --format json
gh project item-add <number> --owner deviego --url <issue-url>
gh pr create --fill --body-file .github/pull_request_template.md
gh pr diff N ; gh pr review N --approve|--request-changes|--comment -b "..."
gh pr checks N
```
