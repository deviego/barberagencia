# Argumento por sistema detectado

Use quando o campo `sistema-atual` vier preenchido (Captação ou conversa). Os nomes da primeira coluna são
os mesmos que a Captação grava. A abertura é **uma linha, uma pergunta**, depois da abertura personalizada
do SDR (não substitui). Nunca fale mal do sistema; o card tem o resto.

| Sistema detectado | Argumento de abertura (1 linha) | Card |
|---|---|---|
| AppBarber | Vi que vocês agendam pelo AppBarber. Seu mensalista consegue deixar o horário da semana toda marcado, ou é um de cada vez? | 1. AppBarber |
| Minha Agenda Digital | Vi que vocês usam a Minha Agenda. Ela cuida só da agenda ou também da mensalidade dos clientes? | 5. Minha Agenda Digital |
| Trinks | Vi que vocês estão na Trinks. Estão no mensal ou fecharam semestral ou anual? | 2. Trinks |
| Booksy | Vi seu perfil no Booksy. Seus clientes fixos agendam por lá também, ou só quem te descobre? | 3. Booksy |
| BestBarbers | Vi que vocês usam a BestBarbers. Estão no plano grátis ou no App Exclusivo? | 4. BestBarbers |
| Belasis | Vi que vocês usam a Belasis. Na rotina da barbearia, o que ela resolve melhor pra você hoje? | Sem card (tudo "?" na pesquisa). Use as perguntas do card 5 e a migração por planilha |
| Avec | Vi que vocês usam a Avec. Seu cliente agenda pelo app da Avec ou pelo link da barbearia? | 6. Avec |
| CashBarber | Vi que vocês estão no CashBarber. Vocês usam a mentoria do pacote, ou é mais o sistema mesmo? | 7. CashBarber |
| Barb | Vi um link de agenda aí no perfil. Qual sistema vocês usam pra agendar? | Descobrir antes. `barb.page.link` é link do Firebase, não um sistema; se for Barbapp → card 9 |
| Fresha | Vi que vocês agendam pela Fresha. Hoje as mensagens pro cliente saem por lá ou pelo seu WhatsApp? | Sem card. Argumentos da pesquisa (seção 7): preço em real e fixo, sem taxa por cliente novo, sem cobrança por mensagem, marca própria; use o card 3 (marketplace) como modelo |
| Simples Agenda | Vi que vocês usam a Simples Agenda. Vocês vendem mensalidade pros clientes ou é tudo avulso? | 9. Baratos |
| Agenda pelo WhatsApp | Vi que o agendamento aí é pelo WhatsApp. Quando lota no sábado, quem fica respondendo o zap? | Sem card. Objeção "Já uso o WhatsApp" em `../barber-agencia-base/references/objecoes.md`; Personal se 1 a 3 barbeiros |
| Site próprio de agendamento | Vi que vocês têm um site de agendamento. Ele cuida também da mensalidade e da comanda, ou só da agenda? | Card 9 (lógica de "só agenda"); migração por planilha se o site exportar |
| não identificado | Hoje o agendamento aí é por onde? | Nenhum até descobrir. Grave `sistema-atual` e volte a esta tabela |

Fora da lista da Captação, mas podem aparecer na conversa: **WebBarber** → card 8 (e card 9);
**Barbapp** → card 9.

## Lembretes

- Fila e painel na TV só entram se o porte pedir Essencial (4+ barbeiros ou fila no sábado). Personal não tem fila.
- Aviso no WhatsApp não é argumento para fechar o Personal.
- Migração: clientes, produtos e serviços por planilha, feita pela nossa equipe. Planos a gente monta no setup.
- Se o lead tem contrato ativo, pergunte quando vence e grave `vencimento-concorrente`.
