# Campos do contato e etapas do CRM (contrato entre skills, IA e fluxos do MarcFlow)

## Campos (chave → tipo → o que guarda)

| Chave | Tipo | Conteúdo |
|---|---|---|
| `barbearia` | TEXT | Nome da barbearia |
| `cidade` | TEXT | Cidade/UF |
| `e-dono` | TEXT | `sim` / `nao` — se quem fala decide |
| `contato-dono` | TEXT | Nome/telefone do dono, quando quem fala não decide |
| `profissionais` | NUMBER | Quantos profissionais atendem |
| `como-agenda` | TEXT | Caderno, WhatsApp, Instagram, app… |
| `sistema-atual` | TEXT | Nome do concorrente, se usa |
| `vencimento-concorrente` | DATE | Quando acaba o contrato com o concorrente |
| `dor` | TEXT | Maior dor, nas palavras dele |
| `plano-indicado` | TEXT | `personal` / `essencial` / `advance` |
| `demo-data` | DATETIME | Data e hora da demonstração |
| `origem` | TEXT | `prospeccao-ativa`, `instagram-organico`, `indicacao`, `landing-direto`, `whatsapp-direto`, `meta-ads`, `google-ads`, `outro` |
| `indicado-por` | TEXT | Parceiro que indicou |
| `instagram` | TEXT | @ da barbearia |
| `observacao` | TEXT | Gancho personalizado para a abertura (algo real do perfil) |
| `motivo-perda` | TEXT | `preco`, `fora-do-icp`, `usa-concorrente`, `sem-resposta`, `nao-e-o-momento`, `falta-funcionalidade`, `outro` |
| `suporte-tema` | TEXT | Tema do chamado (whatsapp, agenda, cliente, plano, cobranca, bug, outro) |
| `nota-atendimento` | NUMBER | 1 a 5 na pesquisa de satisfação |

O primeiro nome vem do WhatsApp (`{primeiro-nome}`); confirme se parecer apelido.

## Etapas do quadro de Vendas (etiquetas)

`Novo` → `Em atendimento` → `Qualificado` → `Demo agendada` → `Proposta` → `Fechado` / `Perdido`

Cliente que fechou entra no quadro de **Onboarding** (`Dados pendentes` → `Barbearia criada` → `Ativo`).
Suporte usa o status do atendimento (Fila → Em atendimento → Resolvido).
