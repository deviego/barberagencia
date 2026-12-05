# Análise de conversas: respostas automáticas e histórico da prospecção (27/10/2026)

Fonte: banco do MarcFlow (sessão comercial `barber agencia`), lido só com SELECT, mais `prospeccao.log` e
`relatorios/*-vacuo.md`. Período: 69 aberturas frias de 21/10 16h55 a 27/10 16h12 (BRT), mais o resgate
da Itiban. Mensagens lidas até 27/10 ~16h15 BRT. Horários em Brasília. Barbearias identificadas só pelo
nome; pessoas viraram "o dono", "a recepção", "a assistente".

Status: **proposta**. Nada aqui foi aplicado nas skills, nos fluxos ou no banco. Marque cada item.

Relatório anterior: `references/propostas/2026-10-22-analise.md`. O que mudou desde ele está na seção 3.6.

---

## 1. Resumo em 5 linhas

1. **Quase metade das aberturas cai primeiro num robô: 33 de 69 (48%). 22 delas trazem o link da ferramenta de agenda** (12 ferramentas; AppBarber é a mais comum, com 5). Hoje a nossa 2ª mensagem sai 4 a 10 segundos depois e, em 7 casos, pergunta "vocês marcam pelo WhatsApp ou app?" logo abaixo do link que o robô acabou de mandar.
2. **Robô não é beco sem saída: 9 dos 22 com link (41%) tiveram gente depois**, 7 delas sem precisar de follow-up. Duas das três conversas quentes (Barba Ruiva, Barbearia 89) começaram num robô com link.
3. **Resposta humana: 29 de 69 (42%)**, mediana de 18 min. Mas 19 dos 29 recusaram. Os motivos são "já tenho sistema e está bom" (9) e "ordem de chegada, não preciso" (5). Preço apareceu uma vez (B2B, contra os R$ 29,90 do MaApp).
4. **O que puxou interesse foi a fila, no perfil híbrido** (horário marcado na semana e ordem de chegada no sábado): B2B e Barbearia 89. A pergunta do horário fixo do mensalista, que era a principal para quem usa AppBarber ou MaApp, foi desmentida em 2 de 3 respostas ("deixa até para o próximo ano", "no site temos essa função").
5. **As 3 mudanças de maior impacto:** (P1) trocar a 2ª mensagem quando o robô responde por uma mensagem que cita a ferramenta e apresenta a fila; (P2) abrir pela fila e pela pergunta do sábado, e aposentar o horário fixo como argumento contra AppBarber e MaApp; (P3) responder humano em até 15 min e reagir ao sinal de compra, não à objeção (LF esperou 17 h pelo preço, WF esperou 49 h, e a B2B quase foi encerrada no meio de um "a fila a gente teria interesse").

---

## 2. Dados

### 2.1 Funil por variante (minha releitura das mensagens)

| Variante (abertura) | Abordados | Qualquer resposta | Robô primeiro | Robô com link | **Humano** | Avançou* |
|---|---|---|---|---|---|---|
| sistema: "procurei no Google e não achei agendamento online" | 10 | 8 | 4 | 2 | **6 (60%)** | 1 (LF pediu preço) |
| sistema: "vi que vocês agendam pelo X" | 3 | 2 | 2 | 2 | **1** | 1 parcial (Testoni: a recepção repassou ao dono) |
| fila: "sábado aí deve encher / como organizam quem chegou primeiro?" | 17 | 14 | 11 | 7 | **8 (47%)** | 1 (Barbearia 89, em andamento) |
| dossiê (detalhe do Google) | 15 | 10 | 6 | 3 | **6 (40%)** | 1 (Barba Ruiva pediu valores e demo) |
| fundador: "já fui barbeiro… quem cuida da agenda?" | 13 | 7 | 4 | 2 | **5 (38%)** | 1 (B2B, proposta especial) |
| avaliações (nota do Google) | 11 | 8 | 6 | 6 | **3 (27%)** | 0 |
| **Total frio** | **69** | **49 (71%)** | **33 (48%)** | **22 (32%)** | **29 (42%)** | **4 + 1 parcial** |

\*Avançou = pediu preço, vídeo ou demo, contou uma dor ou passou para o dono.
Todas as células têm n < 15, exceto fila e dossiê. **Amostra pequena: leia como tendência.**

Comparação com o relatório de 22/10: lá "fila" teve 0 de 9 humanos. Agora tem 8 de 17, mas 4 desses 8
responderam negando a premissa ("trabalhamos com horário marcado", "por agendamento"). A abertura da fila
só serve para quem atende por chegada ou é híbrido.

### 2.2 O banco diverge da releitura

| Campo | Banco | Releitura |
|---|---|---|
| `respondeuEm` preenchido (frios) | 28 | 49 com alguma resposta, 29 com gente |
| `respostaRobo = 1` | 9 | 33 robôs |
| `status = PERDIDO` | 4 | 19 recusas humanas |
| Trezentos Barber Shop | RESPONDEU | Só um evento vazio (reação). Ninguém respondeu |
| Barbearia Sempre Jovem | ABORDADO | O log diz ENVIADO, mas **não há nenhuma mensagem no banco** |
| Studio Magno | ABORDADO | O dono respondeu e recusou |
| `sistemaDetectado` | Vazio ou errado em 11 dos 22 com link (Octoppus e Dan Corts como "Agenda pelo WhatsApp"; Cascade, 89, Renovado's, WF, Andrade, Bigode, Ben-Hur, Studio K e Do Villas vazios) | O link estava na resposta do robô |

O painel de variantes do MarcFlow subestima as respostas e não enxerga a ferramenta. P8 trata disso.

### 2.3 Foco 1: respostas automáticas

**Tipos de robô (33):**

| Tipo | Qtde | Exemplos | Humano depois |
|---|---|---|---|
| Boas-vindas com link de agenda | 20 | AppBarber, Booksy, InBarber, Dotto VIP, Salonsoft… | 8 |
| Menu numérico | 2 | Carvalle (com link do Barbercode), Nilberto | 1 (Carvalle, só depois do follow-up) |
| Assistente com IA | 5 | Gajo, Ben-Hur, Neres, Altair, LF (a assistente da LF também mandou link) | 2 (Gajo recusou; LF) |
| "Agradece seu contato", sem link | 4 | Studio Magno, Don Guillermo, BLACK BARBER, Tavares | 2 |
| Mensagem automática com regra da casa | 1 | Cesar's ("atendimento por ordem de chegada") | 0 |
| Cadastro ("qual seu nome?") | 1 | Burgos | 0 |
| Recusa embutida no robô ("marketing ou app: NÃO TEMOS INTERESSE") | 1 | GOOD Barber Shop (link do app da BestBarbers) | opt-out |

(Uma robô de IA também mandou link, por isso a soma de "com link" dá 22.)

**Por ferramenta (22 aberturas frias com link no robô; + Itiban, resgate):**

| Ferramenta | Domínio visto | Casos | Barbearias | Humano depois | Card de concorrente |
|---|---|---|---|---|---|
| AppBarber | sites.appbarber.com.br, barb.page.link, appbarber.com.br/download | **5** (+ Itiban) | Prime Executive, Barba Ruiva, Berken, Royal & Co, Testoni | **4** (Barba Ruiva quente; Berken e Royal recusaram; Testoni repassou ao dono) | Card 1 |
| Booksy | booksy.com, bit.ly (Studio A) | 2 | Mr. Finger, Studio A | 0 | Card 3 |
| agendaservico | agendaservico.com | 2 | Octoppus, Bigode e Bigodinho | 0 | Sem card (lógica do card 9) |
| MaApp | maapp.com.br | 1 (+ B2B mandou o link à mão) | LF Barber | 1 (pediu preço, depois "no momento não") | Sem card |
| InBarber | chat.inbarberapp.com | 1 | Cascade | 1 (o dono: "já temos um sistema") | Sem card |
| Dotto VIP | dottovip.com.br | 1 | Barbearia 89 | 1 (em andamento) | Sem card |
| Salonsoft | agendeonline.salonsoft.com.br | 1 | Renovado's | 0 (abordada hoje 16h12) | Sem card |
| Barbercode | app.barbercode.com.br | 1 | Carvalle | 1 (a esposa do dono e depois o dono, que recusou) | Sem card |
| tuaagenda | tuaagenda.app | 1 | WF Studio | 1 ("por agendamento"; a nossa resposta saiu 49 h depois) | Sem card |
| CashBarber | cashbarber.com.br | 1 | Sir Mustache (rede, 3 unidades) | 0 | Card 7 |
| BestBarbers | link da loja de apps | 1 | GOOD Barber Shop | opt-out | Card 4 |
| appagendai | appagendai.com | 1 | Andrade | 0 | Sem card |
| wlbookings | wlbookings.com | 1 | Ben-Hur | 0 (a IA prometeu repassar ao dono) | Sem card |
| topsalao | topsalao.com | 1 | Dan Corts | 0 | Sem card |
| barbeariagendamento | barbeariagendamento.com.br | 1 | Studio K | 0 | Sem card |
| App próprio | barbeariadovillas.com | 1 | Do Villas | 0 | Sem card |
| Trinks | — | 0 | — | — | Card 2 |

Sistemas que **gente** citou sem robô: Minha Agenda (Studio Ramos), MaApp (B2B), CashBarber (Lando),
app próprio (Don Guillermo, Milenitos), site próprio (Bagatoli). Pesquisei InBarber, Dotto VIP e MaApp na
web e não achei preço nem lista de recursos confiável. Por isso as mensagens desses três não comparam
nada: só apresentam o nosso e perguntam.

**Robô e depois gente:**

| Grupo | n | Humano depois | Sem precisar de follow-up | Avançou |
|---|---|---|---|---|
| Robô com link | 22 | 9 (41%) | 7 | 2 (Barba Ruiva, 89) + 1 parcial (Testoni) |
| Robô sem link | 11 | 4 (36%) | 2 | 0 |
| Sem robô | 36 | 16 (44%) | 11 | 2 (B2B, LF) |

A chance de achar gente atrás do robô é parecida com a de quem não tem robô. **O robô atrasa a conversa,
mas não a mata.** O que a gente perde é a 2ª mensagem, que hoje sai cega.

**O que a 2ª mensagem fez depois do robô:**
- Em 7 casos, perguntou como marcam horário logo abaixo do link da agenda: Studio K, Octoppus, Andrade, Bigode, Carvalle, Renovado's e LF. Na LF, a abertura ainda dizia "não achei agendamento online", e a assistente respondeu com o link do MaApp em 4 segundos.
- Na GOOD, saiu mesmo com o robô dizendo "NÃO TEMOS INTERESSE".
- Em 6 casos, perguntou "como organizam quem chegou primeiro?" para barbearia que agenda por link: Sir Mustache, Berken, WF, Royal, Studio A e Dan Corts. Berken e WF responderam "trabalhamos com horário marcado".
- Os follow-ups que **citaram o robô ou a ferramenta** (Studio K, Tavares, Royal, Mr. Finger, Carvalle, Ben-Hur, Cascade) tiveram 3 respostas: uma recusa (Royal), a esposa do dono que depois recusou por ele (Carvalle) e a IA prometendo repassar (Ben-Hur). Os outros ficaram em silêncio.

**Menu com "falar com atendente":** só um caso testado (Carvalle). Apertamos "9" às 18h45 de uma
terça. O menu avisou que a ação expira em 12 h e ninguém apareceu. A gente só foi atendido 3 dias depois,
com um follow-up em texto ("escolhi falar com um atendente… deixo a mensagem pro dono"). Na Nilberto, o
robô pediu "escolha uma das opções acima", mas o menu não chegou ao banco (provavelmente era mensagem com
botões). Ver a regra em P1.4.

### 2.4 Foco 2: tempo, horário, quem responde

**Tempo até a 1ª resposta humana (21 casos sem follow-up):** mediana de **18 min**. 5 em até 2 min,
11 em até 30 min, 5 depois de 1 h e 1 no dia seguinte (Barba Ruiva, por áudio). Depois de um follow-up
(8 casos), a resposta veio em 16 s a 40 min, exceto um opt-out 8 h depois.

**Horário do envio (BRT):**

| Janela | Abordados | Humanos | Obs. |
|---|---|---|---|
| 21/10, 16h55–18h47 (pico do atendimento) | 39 | 16 (41%) | Primeira leva, SC |
| 8h–10h | 15 | 7 (47%) | Leva de 22/10 às 8h: 6 de 10 |
| 12h–14h | 8 | 3 | SP |
| 14h–16h30 | 5 | 3 | SP. Fora das janelas oficiais do playbook (8–10, 12–14, 20–22), mas funcionou |
| 20h–22h | 2 | 0 | Os dois caíram em robô |

Hipótese: 8h–10h continua sendo a melhor janela. O começo da tarde em SP (14h–16h) merece um teste
maior antes de virar regra.

**Região:** SC 22 de 49 (45%) humanos; Grande SP 7 de 20 (35%). Em SP há mais robôs com IA (Neres,
Altair) e mais redes ("unidade", "nossas unidades": Be King, Neres, Altair, Império, Mister Dom, Trezentos).

**Quem respondeu (29 humanos):** cerca de 15 donos ou sócios; 7 recepções, funcionários ou familiares
(Testoni, Império, Be King, Milenitos, Don Guillermo, Carvalle pela esposa e, provavelmente, Berken);
7 sem como saber. Todos os avanços vieram de dono (B2B, Barba Ruiva, LF), exceto a Testoni, onde a
recepção levou o assunto ao dono.

**Tipo de barbearia:**

| Perfil | Humanos | Resultado |
|---|---|---|
| Só ordem de chegada (Nolli, Lofty, Silva, Georg, Dom Scheffer, Black Barbearia) | 6 | 0 avanços. Todos "funciona bem / não preciso", mesmo depois da fila explicada (Dom Scheffer, Black Barbearia) |
| Só agenda com sistema e satisfeitos (Sr.Nk, Studio Magno, Gajo, Lando, Berken, Milenitos, Império, Don Guillermo, LF, Cascade, Studio Ramos, WF, Bagatoli) | 13 | 1 avanço (LF pediu preço) e depois "no momento não" |
| **Híbrido: horário marcado na semana e chegada no sábado** (B2B, Barbearia 89) | 2 | **2 avanços** |
| Não gosta de agenda online (Conceito Único) | 1 | Recusa |

---

## 3. Diagnóstico

### 3.1 Onde as conversas morrem (29 humanos)

| Desfecho | Qtde | Barbearias |
|---|---|---|
| Recusa | 19 | Já tem sistema e está bom: Sr.Nk, Studio Magno, Gajo, Lando, Berken, Milenitos, Império, Don Guillermo, LF. Ordem de chegada: Nolli, Silva, Georg, Dom Scheffer, Black Barbearia. Outros: Premium ("tá tranquilo"), Conceito Único (não gosta de agenda online), Carvalle e Royal ("não quero / não temos interesse"), Novelletto (opt-out: "Para, não quero") |
| Parou depois de uma mensagem nossa | 7 | Bagatoli (pitch de módulos), WF (pitch 49 h depois), Studio Ramos (5ª pergunta seguida), Lofty (pergunta da espera), Cascade ("qual sistema?", e a gente já sabia pelo robô), Be King (pedimos o contato do dono à recepção), Barba Ruiva (follow-up de segunda sem propor horário de demo) |
| Quente ou em andamento | 3 | B2B (vídeos enviados, vai falar com o sócio), Barbearia 89 (último a falar fomos nós, hoje 16h12), Testoni (a recepção repassou ao dono) |

Em todas as 7 conversas que pararam, **a última mensagem foi nossa**. Em 4 delas a nossa mensagem era
um bloco de módulos terminado em "Teria interesse em conhecer?": Bagatoli, WF, Cascade antes do "qual
sistema?" e Barba Ruiva antes da demo. Esse fecho rende "não" ou silêncio quando o dono ainda não disse
o que pega no dia a dia dele. Rendeu quando veio depois de uma dor ou de uma pergunta dele: a B2B
perguntou "como funciona o sistema de filas?".

**Follow-ups:** 37 aberturas frias sem resposta humana receberam o follow-up 1. Vieram 8 respostas (22%):
6 recusas, 1 opt-out e 1 silêncio depois do pitch (Bagatoli). **Nenhum avanço.** O follow-up serve para
fechar o ciclo e limpar a base, não para gerar demanda.

### 3.2 Erros de execução

1. **2ª mensagem cega depois do robô** (8 casos, ver 2.3). É o erro mais frequente e o mais barato de corrigir.
2. **Afirmação falsa na abertura:** "não achei agendamento online" foi para a LF (MaApp), a GOOD (app da BestBarbers) e a Don Guillermo (app próprio). Foram 3 das 10 vezes em que essa abertura saiu.
3. **Fila oferecida a quem só agenda:** 5 respostas negaram a premissa (Bagatoli: "horário marcado e assim ninguém fica em fila"; Berken; WF; Lando; Be King).
4. **Demora com humano:** LF perguntou o preço às 18h31 e recebeu a resposta às 11h14 do dia seguinte, quando já estava frio ("no momento não"). WF respondeu às 8h17 de 22/10 e a nossa resposta saiu às 9h41 de 24/10.
5. **Encerrar em cima de sinal de compra:** a B2B mandou, no mesmo minuto, "não temos interesse em mudar a agenda" e "mas o sistema de filas a gente teria interesse". A gente respondeu à primeira frase com uma despedida e o link do site. Ele precisou perguntar duas vezes "quanto seria somente a fila?".
6. **Prova social inventada** (fere a regra 2 de `tecnicas-de-venda.md` e o `provas.md`):
   - Testoni (follow-up): "Uma coisa que muita barbearia que já usa app nos conta…"
   - Berken: "temos alguns clientes que estão migrando [do AppBarber] para a nossa plataforma por perceber que entregamos uma modularidade maior" (sic, com erros de digitação). Não há cliente vindo do AppBarber em `provas.md`.
7. **Mensagens duplicadas nossas:** despedida em dobro na Black Barbearia e na Carvalle; abertura em dobro na Space Hebrom; follow-up 2 em dobro na Lofty (o log registra a falha de gravação).
8. **"Fico no aguardo"** (proibido em `tom-de-voz.md`): Testoni e Carvalle.
9. **Pergunta cuja resposta já tínhamos:** na Cascade, "qual vocês usam hoje?" depois de o robô mandar o link do InBarber. Na Barba Ruiva, o follow-up de segunda voltou a perguntar sobre o sábado em vez de propor o horário da demo que estava combinada.
10. **Conversa com IA da barbearia em loop:** na Neres, mandamos 3 mensagens para a assistente, que devolveu o telefone da própria barbearia (o mesmo número).
11. **Preço antes de saber o porte:** na Barba Ruiva, os dois planos foram mandados antes do número de barbeiros, e foi preciso corrigir um mal-entendido ("sobre o valor, não é isso não"). Não perdeu a venda, mas embolou.
12. **Robô respondendo ao nosso follow-up** (Octoppus, Cascade, Burgos): esperado, mas o vácuo não pode contar isso como resposta.

### 3.3 Objeções reais (frases dos donos)

| Objeção | Qtde | Exemplo | Como foi tratada | Técnica que faltou |
|---|---|---|---|---|
| Já tenho sistema e está bom | 9 | "Já temos aplicativo e não temos intenção de mudar" (Studio Magno); "Hoje ele me atende muito bem" (Lando, CashBarber); "Não estamos pretendendo trocar o nosso sistema" (Don Guillermo) | Saída educada com o site. Certo, mas sem gancho | AAA com uma pergunta do **sábado** (fila), não do mensalista. E perguntar quando vence o contrato |
| Ordem de chegada, não preciso | 5 | "12 anos no mesmo local no atendimento por ordem de chegada, super felizes" (Black Barbearia) | Fila explicada a 2 (Dom Scheffer, Black). 0 avanços | Hipótese: quem é só chegada e está feliz não compra agora. Encerrar bem e não insistir |
| Preço contra ferramenta barata | 1 | "Esse valor fica um pouco fora do nosso orçamento, hoje pagamos no nosso sistema 29,90" (B2B) | Ancoragem no valor + entrada facilitada. Não resolveu; virou exceção do Diego | Responder com o que a ferramenta de R$ 29,90 não substitui (a fila) e perguntar o que pesa. **A exceção de R$ 19,90 não pode ser oferecida a mais ninguém** |
| A fila é geral ou por barbeiro? | 1 | "Clientes que gostam de cortar só com um barbeiro… não teria como fazer uma fila pra cada barbeiro?" (B2B) | Respondido por áudio | Não está em `produto.md`. Pendência D2 |
| Esse assunto é com o dono | 3 | "Ele que é responsável por esta parte, irei repassar" (Testoni); "Irei passar pro meu marido" (Carvalle) | Pedimos contato ou repasse. 1 de 3 avançou | Deixar um recado de 1 linha pronto para a recepção encaminhar |
| Não gosto de agenda online | 1 | "Tenho sistema para tudo, porém não habilito essa opção" (Conceito Único) | — | — |

### 3.4 Técnicas testadas: o que se validou e o que não

| Técnica | Onde | Vezes | Resultado | Veredito |
|---|---|---|---|---|
| **Fila explicada depois que o dono pergunta ou menciona o sábado** (Challenger + mecanismo) | B2B, Barbearia 89, Barba Ruiva | 3 | B2B: "Como funciona o sistema de filas?" → "No sábado atendemos por ordem de chegada" → pediu vídeo. Barba Ruiva pediu valores e demo | **Validou** (n pequeno) |
| **Preço direto quando perguntam** (regra 8) | B2B, Barba Ruiva, Lando; LF com 17 h de atraso | 4 | B2B e Barba Ruiva continuaram a conversa. LF esfriou | **Validou**, desde que seja rápido |
| **Vídeo curto** (compromisso pequeno) | B2B | 1 | Pediu o vídeo e repassou ao sócio | Promissor |
| **Pitch direto de módulos + "Teria interesse em conhecer?"** (pedido do Diego) | Bagatoli, Cascade, Lando, WF, Berken, LF, Don Guillermo, Carvalle, Ben-Hur, Testoni, Dom Scheffer, Barba Ruiva, 89, B2B | 14 | 2 avanços (Barba Ruiva: "Bora!"; Testoni foi para o dono), 7 "não", 4 silêncios, 1 em aberto (89) | **Funciona quando a fila vem primeiro e há gancho do sábado.** Bloco de 6 módulos sem dor rende "não" |
| **Pergunta do horário fixo do mensalista** (card AppBarber, SPIN-P) | Sr.Nk, B2B, Itiban, Testoni + 9 follow-ups | 13 | Desmentida por Sr.Nk ("deixa até para o próximo ano") e B2B ("no site temos essa função"); confirmada pela Itiban ("Não mano"); 9 sem resposta | **Não validou como abertura.** Usar só como 2ª pergunta e sem afirmar que o outro não tem |
| AAA para ordem de chegada ("raiz" + espera no sábado) | Lofty, Dom Scheffer, Black Barbearia | 3 | 0 avanços | Não validou (n = 3) |
| Pedir o dono à recepção | Testoni, Império, Be King, Neres | 4 | 1 repasse (Testoni) | Parcial |
| Menu "falar com atendente" | Carvalle | 1 | Ninguém veio em 12 h. O follow-up em texto trouxe gente | Inconclusivo |
| Prova social real (Max Estilo, Oliveira 01) | Barba Ruiva | 1 | A conversa seguiu | Ok |
| Migração sem custo como gancho | ~10 | ~10 | Nenhuma resposta citou a migração | Neutro: argumento de fechamento, não de abertura |
| Entrada facilitada (50% + 15 dias) | B2B | 1 | Não quebrou a objeção de preço | Inconclusivo |
| Follow-up que cita o robô | 7 | 7 | 1 recusa, 1 recusa pelo dono via esposa, 1 promessa da IA | Fraco |

### 3.5 O que funcionou (manter)

- **Barbearia 89:** o robô (Dotto VIP) pedia "profissional de preferência", o dono respondeu por áudio que trabalha com agenda e ordem de chegada, e a nossa resposta ("as duas coisas rodam no mesmo app") acertou o perfil.
- **Itiban (resgate):** "quando vence o contrato?" → "uns seis meses" → retorno agendado para 22/03.
- **Saída educada com o link do site:** ninguém ficou irritado. Don Guillermo: "Perfeito, muito obrigada! Tenha uma excelente semana!".
- **Honestidade sobre o que não temos:** com a Lando (CashBarber), "cobrança automática no cartão a gente não tem, prefiro te falar logo". O dono respondeu "bem legal a proposta de vocês".

### 3.6 O que mudou desde o relatório de 22/10

| Proposta de 22/10 | O que se vê nas conversas |
|---|---|
| P1: responder preço na hora | Aplicada na Barba Ruiva, na B2B e na Lando. Na LF saiu 17 h depois, já frio |
| P2: roteiro de ordem de chegada | Aplicada (fila explicada à Dom Scheffer, à Black Barbearia e à Lofty). 0 avanços. Proponho rebaixar a prioridade (P5) |
| P3: abertura por perfil | **Não aplicada.** A abertura "fila" foi para 7 barbearias com link de agenda, e "não achei agendamento online" para 3 que tinham agenda |
| P4: no máximo 2 perguntas de situação | Respeitada na maioria. A Studio Ramos foi antes da regra |
| P5: regras de execução | Parcial. Seguem duplicatas e a 2ª mensagem cega |
| P8: corrigir a medição | **Não aplicada** (ver 2.2) |
| D3: acompanhar a vez pelo celular | Resolvida em `produto.md` (último chamado, em atendimento e próximo; nunca "quantos faltam") |

---

## 4. Trechos anonimizados

**B2B Barbearia** (o sinal de compra veio junto da objeção)
> Dono: Nao temos interesse em mudar o sistema de agendamentos pois ja atende perfeitamente… / Mas o sistema de filas a gente teria interesse
> Nós: Tranquilo, faz todo sentido manter o que já funciona… Se um dia o sábado apertar e quiserem testar a fila, é só chamar / Deixo o site aqui
> Dono: Quanto seria somente a fila?

**LF Barber** (2ª mensagem cega e preço atrasado)
> Nós: Procurei a LF Barber no Google e não achei agendamento online
> Assistente: Oii, você pode já agendar pelo link: online.maapp.com.br/… (4 s depois)
> Nós: Hoje o pessoal marca horário com vocês como?
> …
> Dono (18h31): Quanto é o seu e o que tem?
> Nós (11h14 do dia seguinte): Opa, desculpa a demora…
> Dono: No momento não, obrigado

**Bagatoli** (fila para quem agenda)
> Nós: Quando lota, quem chega sem marcar espera do lado de fora ou já tem uma ordem?
> Dono: Na verdade temos o agendamento pelo site / Horário marcado e assim ninguém fica em fila esperando

**Carvalle** (o menu "9" não trouxe ninguém; o texto trouxe)
> Nós: 9
> Robô: Em alguns instantes um dos nossos atendentes vai entrar em contato… Essa ação expira em 12 horas
> (3 dias depois) Nós: Escolhi falar com um atendente no menu, mas acho que ficou corrido aí, então deixo a mensagem pro dono…
> Esposa do dono: Irei passar pro meu marido assim que possível

**Sr.Nk** (horário fixo desmentido)
> Nós: E os mensalistas de vocês conseguem deixar o horário da semana toda já marcado, ou é um agendamento de cada vez?
> Dono: Deixa até para o próximo ano se quiser

**Barbearia 89 Taboão** (robô da Dotto VIP e depois o dono por áudio)
> Robô: Se não respondermos de imediato, envie: dia, horário, serviço, profissional de preferência… ou agende pelo link dottovip.com.br/…
> (1 h depois, áudio do dono: agenda e ordem de chegada)
> Nós: Então vocês são bem o perfil que a gente atende: agendamento e ordem de chegada juntos…

---

## 5. Propostas prontas para aprovar

Crivo aplicado em toda a copy: `tom-de-voz.md` (1 a 3 linhas, uma pergunta por mensagem, reação antes),
critérios do `humanizer` (sem "solução", "plataforma", "otimizar"; sem prova inventada) e regras duras de
`tecnicas-de-venda.md`. Toda afirmação de produto bate com `produto.md` e `planos-e-precos.md`. Fila,
totem e TV são do **Essencial**, por isso preço só aparece com o Essencial. Ninguém promete "quantos
faltam": o cliente vê **quem está em atendimento e quem é o próximo**. Nenhuma mensagem compara recurso de
concorrente marcado como [não encontrado] nos battle cards. `/` separa mensagens. Todas com até ~300
caracteres por mensagem.

Variáveis: `{barbearia}` = nome curto; `{ferramenta}` = nome tirado do domínio (tabela em P1.1).

### P1. Responder ao robô com a ferramenta dele (Foco 1) ⭐ maior impacto

**O que muda:** quando chega resposta automática **antes** da 2ª mensagem da abertura, a 2ª mensagem
pré-escrita é cancelada. No lugar dela vai **uma** mensagem curta, escolhida pela ferramenta, depois de
3 a 10 min (não 4 s: resposta instantânea a robô entrega que somos robô também). Se o robô chegar depois
da 2ª mensagem, a de ferramenta vira o follow-up 1, 24 h depois, em vez do genérico.

**Técnica:** $100M Leads (personalizar com fato verdadeiro), Challenger (um ângulo novo, a fila, sem atacar),
compromisso pequeno (vídeo).
**Por quê:** 22 de 69 aberturas trazem a ferramenta de graça. Em 8 delas a gente respondeu como se não
tivesse lido. 41% desses robôs têm gente atrás, e duas das três conversas quentes saíram daí.
**Como medir:** % de humano e % de avanço nas aberturas com robô e link, contra a base de 41% e 2 de 22.

#### P1.1 Mapa de domínios (para o fluxo gravar `sistemaDetectado`)

| Domínio no robô | {ferramenta} | Bloco de mensagens |
|---|---|---|
| sites.appbarber.com.br, appbarber.com.br, barb.page.link | AppBarber | A |
| booksy.com | Booksy | B |
| maapp.com.br | MaApp | C |
| cashbarber.com.br | CashBarber | D |
| trinks.com | Trinks | E |
| chat.inbarberapp.com | InBarber | F |
| dottovip.com.br | Dotto VIP | F |
| agendeonline.salonsoft.com.br | Salonsoft | F |
| barbercode.com.br | Barbercode | F |
| agendaservico.com, appagendai.com, tuaagenda.app, topsalao.com, wlbookings.com, barbeariagendamento.com.br, bit.ly e outros | "o link de vocês" | F |
| bestbarbers.app | BestBarbers | Card 4. Se o robô tiver recusa, **nada** |
| Link próprio (dominio da barbearia, "baixar-app") | "o app de vocês" | F |

#### Bloco A: AppBarber (5 casos + Itiban)

Não usar o horário fixo como argumento: o dono do Sr.Nk desmentiu. Não dizer que o AppBarber não tem
fila (está [não encontrado] no card 1).

**A1, fila primeiro**
> Vi pelo link que a agenda de vocês roda no AppBarber 👊 Sou o Diego, já fui barbeiro e hoje tenho um sistema pra barbearia.
> / O nosso principal é a fila: quem chega sem marcar pega a senha no QR da parede ou no totem do balcão, vê pelo celular quem é o próximo e a TV chama com som.
> / Junto vem app com o nome da {barbearia}, histórico de cada cliente, relatório mensal e financeiro por barbeiro, dia e serviço. A migração é sem custo. Tem interesse em ver?

**A2, pergunta do sábado** (acha o perfil híbrido, que foi o único que avançou)
> Vi que o agendamento aí é pelo AppBarber, show 👊 Aqui é o Diego, da Barber Agência.
> / A gente tem agenda também, mas o diferencial é a fila: senha no QR ou no totem, o cliente vê pelo celular quem tá na vez e a TV chama. E ainda histórico do cliente, relatório mensal e financeiro por barbeiro.
> / No sábado vocês também atendem quem chega sem marcar?

**A3, preço e vídeo**
> Vi que vocês agendam pelo AppBarber 👊 Sou o Diego, da Barber Agência, sistema feito por quem já foi barbeiro.
> / No Essencial vem agenda, fila por QR com totem e TV, app com o nome da {barbearia}, histórico do cliente, relatório mensal e financeiro por barbeiro. Na promoção de fim de ano sai R$ 89,90 nos 2 primeiros meses, depois R$ 189,90.
> / A migração da base e o setup são sem custo. Te mando um vídeo curto da fila funcionando?

#### Bloco B: Booksy (2 casos)

Pode dizer que o cliente agenda no app do Booksy, que é um marketplace ([verificado] no card 3). Não diga
que o Booksy não tem fila.

**B1, marca própria**
> Vi que vocês agendam pelo Booksy 👊 Aqui é o Diego, da Barber Agência.
> / Aqui o cliente da casa agenda num app só da {barbearia}, com a sua logo. E quem chega sem marcar pega senha no QR ou no totem, com a TV chamando a vez. Tem também histórico, relatório mensal e financeiro por barbeiro.
> / O perfil no Booksy pode continuar trazendo cliente novo. Tem interesse em ver como fica?

**B2, pergunta do card**
> Vi o link do Booksy de vocês 👊 Sou o Diego, já fui barbeiro e hoje tenho um sistema pra barbearia.
> / O diferencial é a fila: o cliente pega a senha no QR ou no totem, vê pelo celular quem é o próximo e a TV chama com som. Junto vem app com o nome da {barbearia}, histórico do cliente e financeiro por barbeiro.
> / Dos clientes que marcam aí, a maioria é da casa ou gente nova?

#### Bloco C: MaApp (LF; B2B mandou o link à mão)

O MaApp tem horário recorrente (a B2B confirmou). Quem usa costuma pagar pouco (a B2B paga R$ 29,90).
Comece pelo sábado.

**C1, sábado** (curta, foi o caminho da B2B)
> Vi pelo link que a agenda aí é no MaApp, show 👊 Aqui é o Diego, da Barber Agência.
> / No sábado vocês atendem por ordem de chegada também, ou é tudo marcado?

Se ele disser que atende por chegada, use a explicação da fila que funcionou na B2B:
> Funciona tipo senha de banco 👊 O cliente chega, escaneia o QR na parede ou pega a senha no totem e entra na fila.
> / Ele acompanha pelo celular quem tá sendo atendido e quem é o próximo, e a TV chama as senhas com som. E tudo cai no mesmo painel da agenda e do financeiro.
> / Quantos barbeiros vocês têm aí?

**C2, direta**
> Vi que vocês agendam pelo MaApp 👊 Aqui é o Diego, da Barber Agência.
> / O que a gente tem de diferente é a fila: QR na parede ou totem no balcão, o cliente acompanha pelo celular quem é o próximo e a TV chama com som. Funciona junto com a agenda, no mesmo painel.
> / E vem app com o nome da {barbearia}, histórico do cliente, relatório mensal e financeiro por barbeiro, dia e serviço. Teria interesse em ver?

**Resposta a "pago R$ 29,90 no meu"** (sem desconto e sem citar a exceção da B2B)
> Faz sentido comparar 👊 Se vocês precisam só de agenda, o de vocês resolve.
> / O que o Essencial traz a mais é a fila com totem e TV, o app com o nome da {barbearia} e o financeiro por barbeiro. Na promoção sai R$ 89,90 nos 2 primeiros meses, sem custo de setup e de migração.
> / O que pesa mais aí: a agenda ou quem chega sem marcar no sábado?

Se ele pedir "só a fila" → **passa para o Diego**. O agente não oferece valor nenhum.

#### Bloco D: CashBarber (Sir Mustache é rede e vai para o Diego; a Lando citou na conversa)

> Vi que vocês estão no CashBarber 👊 Aqui é o Diego, da Barber Agência. Cobrança automática no cartão a gente não tem, prefiro falar logo.
> / O que a gente tem é fila por QR com totem e TV, app com o nome da {barbearia}, histórico do cliente, relatório mensal e financeiro por barbeiro, dia e serviço. A migração é sem custo.
> / Hoje o clube é a maior parte do faturamento aí, ou ainda tem muito avulso?

#### Bloco E: Trinks (nenhum caso ainda; texto pronto a partir do card 2)

**E1**
> Vi que vocês agendam pela Trinks 👊 Aqui é o Diego, da Barber Agência.
> / Aqui o cliente abre um app só da {barbearia}, sem outros salões do lado, e quem chega sem marcar pega senha no QR ou no totem, com a TV chamando a vez. Tem também histórico, relatório mensal e financeiro por barbeiro.
> / Vocês estão no plano mensal da Trinks ou fecharam semestral ou anual?

**E2** (se ele tiver contrato): "Quando vence?" → gravar `vencimento-concorrente` e voltar 2 semanas antes, como na Itiban.

#### Bloco F: outras agendas por link (InBarber, Dotto VIP, Salonsoft, Barbercode, agendaservico, appagendai, tuaagenda, topsalao, wlbookings…; 13 casos)

Sem card e sem dado confiável sobre esses sistemas. Não compare nada: apresente o nosso e pergunte.

**F1, direta**
> Vi que vocês agendam pelo {ferramenta} 👊 Sou o Diego, já fui barbeiro e hoje tenho um sistema pra barbearia que vai além da agenda.
> / O principal é a fila: quem chega sem marcar pega a senha no QR ou no totem, vê pelo celular quem é o próximo e a TV chama com som. E tem app com o nome da {barbearia}, histórico do cliente, relatório mensal e financeiro por barbeiro, dia e serviço.
> / A migração da base é sem custo. Tem interesse em conhecer?

**F2, híbrido** (quando o robô fala em encaixe ou "profissional de preferência", como na Barbearia 89)
> Vi pelo link que a agenda aí é no {ferramenta} 👊 Aqui é o Diego, da Barber Agência.
> / A gente junta agenda e ordem de chegada no mesmo app com o nome da {barbearia}: o cliente marca horário ou pega senha no QR, e a TV chama a vez. No painel você vê histórico, relatório mensal e financeiro por barbeiro.
> / Aí vocês atendem também quem chega sem marcar?

**F3, vídeo** (a mais curta)
> Vi que vocês já usam o {ferramenta} pra agendar 👊
> / Tenho um vídeo curto da nossa fila funcionando: senha no QR ou no totem e a TV chamando a vez, junto com agenda e financeiro por barbeiro. Te mando?

#### P1.2 Robô sem link

**Robô com regra "ordem de chegada"** (Cesar's)
> Vi na mensagem de vocês que é por ordem de chegada, barbearia raiz 💈
> / A fila que a gente tem mantém essa ordem: o cliente pega a senha no QR ou no totem, vê pelo celular quem é o próximo e a TV chama com som.
> / No sábado o pessoal espera aí dentro ou dá uma volta?

**"Agradece seu contato / deixe sua mensagem"** (Studio Magno, Don Guillermo, Berken fechada): mande o
recado inteiro, porque gente lê depois. Na Berken, o dono respondeu 52 min depois de um "estamos
fechados, deixe sua mensagem".
> Não é pra agendar não 😄 Sou o Diego, da Barber Agência, sistema pra barbearia com fila por QR e TV, app com o nome da {barbearia} e financeiro por barbeiro.
> / Quem cuida dessa parte aí, é o dono?

#### P1.3 Assistente com IA (Gajo, Ben-Hur, Neres, Altair, LF)

**Uma** mensagem e pronto. Se a IA disser que não repassa, pare (Neres, 3 tentativas perdidas). Duas das
cinco IAs repassaram de fato (Gajo, Ben-Hur).
> Não é pra agendar 🙂 Pode deixar um recado pro dono? Sou o Diego, da Barber Agência: sistema com fila por QR e TV, app com o nome da {barbearia} e financeiro por barbeiro. Ele pode me chamar aqui.

#### P1.4 Quando escolher "falar com atendente" num menu

Dado: 1 caso (Carvalle), sem humano em 12 h. **Hipótese, para testar.** Escolha a opção só se tudo abaixo for verdade:
1. O menu tem a opção explícita ("falar com atendente", "humano", "outros assuntos").
2. Estamos dentro do horário da barbearia e fora do pico: terça a sexta, 9h–11h ou 14h–16h. Nunca no sábado nem à noite, porque a ação costuma expirar (a da Carvalle expirava em 12 h).
3. É uma barbearia do ICP (média ou grande, sem ser rede).
4. É a primeira vez. Escolha uma vez só.

Como fazer: digite a opção, espere a confirmação do menu e mande **logo em seguida** o recado de P1.2
("Não é pra agendar não…"), porque o atendente vai abrir a conversa e ver só um "9". Se ninguém aparecer
em 24 h, siga com o follow-up 1 de P1.

Não escolha a opção quando o menu só tem agendamento, endereço e horário (mande o recado em texto livre).
Também não responda a robô de cadastro ("qual seu nome?", Burgos), para não virar cliente na base deles.

#### P1.5 Regras de fluxo

1. Se o robô tem recusa explícita ("não temos interesse", "marketing ou app") → nenhuma mensagem e `OPT_OUT` (GOOD).
2. Robô de rede ou com várias unidades → Diego (Sir Mustache, Be King, Neres).
3. Resposta do robô ao nosso follow-up não conta como resposta, nem para o vácuo nem para o `respondeuEm`.
4. **A exceção de R$ 19,90 (só fila) é da B2B.** O guarda do MarcFlow deve bloquear "19,90" e "só a fila" em qualquer outro contato.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P2. Abrir pela fila e pelo sábado; o horário fixo vira 2ª pergunta ⭐

**O que muda:**
- Para quem tem app de agenda, a 1ª pergunta passa a ser **"No sábado vocês também atendem quem chega sem marcar?"**. Se a resposta for sim, explique a fila (texto da B2B, bloco C1). Se for "só horário marcado", apresente o resto (histórico, relatório, financeiro) e encerre bem se não houver dor.
- O horário fixo do mensalista sai da abertura e dos follow-ups de AppBarber e MaApp. Só entra se o dono falar de mensalista, e como pergunta.
- Atualizar `argumentos-por-sistema.md` (AppBarber, MaApp) com essa ordem. Na hora de aplicar, valem os textos de P1.

**Técnica:** SPIN (uma pergunta de situação que já qualifica a dor) e Challenger.
**Por quê:** o híbrido foi 2 de 2 avanços. O horário fixo foi desmentido em 2 de 3 respostas. A fila
oferecida a quem só agenda gerou 5 negativas de premissa.
**Como medir:** % de "sim, no sábado é por chegada" e, desses, % que pedem vídeo, preço ou demo.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P3. Responder gente em até 15 min e reagir ao sinal de compra ⭐

**O que muda (regras do agente e do Diego):**
1. **Humano respondeu na janela → resposta em até 15 min.** Lead que perguntou preço, pediu vídeo ou disse "teria interesse" → avisar o Diego na hora, porque áudio dele converte (vale também para quem responde por áudio).
2. **Quando vier objeção e sinal de compra juntos, responda ao sinal.** Ex.: "Não quero trocar a agenda / mas a fila a gente teria interesse" → "Show, então vamos falar da fila 👊 Vocês têm quantos barbeiros?" e passa para o Diego se ele pedir "só a fila".
3. **Demo combinada → o follow-up propõe horário, não faz outra pergunta.** Recuperação da Barba Ruiva, para o Diego mandar (de preferência em áudio):
   > Opa, bom dia! Ficou combinado da gente ver a fila funcionando 👊
   > / Consigo te mostrar em 20 minutos pelo vídeo. Fica melhor hoje às 14h ou amanhã às 9h?
4. **Não perguntar o que o robô já respondeu** (Cascade). Se o robô mostrou a ferramenta e o dono diz "já temos sistema", responda: "Ah, o {ferramenta}, vi pelo link 👊 No sábado vocês também atendem quem chega sem marcar?".
5. **Nunca mandar mensagem duplicada.** Travar o reenvio quando o envio anterior está pendente (Black Barbearia, Carvalle, Space Hebrom, Lofty).

**Técnica:** C.L.O.S.E.R. (C: clarificar o motivo dele), compromisso pequeno, regra 8.
**Por quê:** LF esfriou depois de 17 h de espera pelo preço; WF esperou 49 h; a B2B quase foi encerrada.
**Como medir:** tempo médio de resposta a humano (meta: 15 min na janela); zero duplicatas.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P4. Escolher a abertura pelos dados da Captação (repete o P3 de 22/10, que não foi aplicado)

**O que muda:**

| Sinal no Lead | Abertura |
|---|---|
| `linkReserva` ou `sistemaDetectado` com ferramenta | "Vi que vocês agendam pelo {ferramenta}" + pergunta do sábado (P2). **Nunca** "não achei agendamento online" |
| Sem link, conferido no Google e no Instagram | "Procurei e não achei agendamento online" (6 de 10 humanos; a melhor taxa) |
| "Ordem de chegada" no nome, no Google ou no robô | Fila com AAA (texto P1.2), uma vez só |
| Rede ou várias unidades | Diego |
| Sem sinal | "fundador" |

Aposentar a abertura "avaliações", com elogio da nota do Google: 3 de 11 humanos e 0 avanços. É a mais
fraca pela segunda leva seguida.
**Técnica:** $100M Leads e regra 1 (só fato verdadeiro).
**Por quê:** 3 afirmações falsas de "não achei" e 7 aberturas "fila" para quem agenda por link.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P5. Recepção → dono: recado de 1 linha para repassar

**O que muda:** quando quem responde não decide, entregue uma frase pronta para encaminhar, em vez de só
pedir o contato. Na Testoni, deixar o que fazemos claro foi o que fez a recepção levar o assunto ao dono.
> Tranquilo, obrigado! Pode encaminhar pro dono essa mensagem aqui? 👊
> / "Diego, da Barber Agência: sistema com fila por QR, totem e TV, app com o nome da {barbearia} e financeiro por barbeiro. Se tiver interesse, me chama aqui."

Para ordem de chegada pura e satisfeita (Nolli, Black Barbearia, Silva, Georg): **uma** pergunta AAA, e
encerrar com o site se ele repetir. Não mandar follow-up de fila depois disso (0 de 6 avançaram).
**Como medir:** % de repasses que viram resposta do dono em até 72 h.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P6. Follow-up com algo novo (no máximo 2)

O follow-up genérico do sábado rendeu 8 respostas em 37 e nenhum avanço. Proposta:
- **Follow-up 1 (48 h):** a mensagem de ferramenta de P1 que ainda não foi usada (F3, com o vídeo, é a mais leve).
- **Follow-up 2 (+96 h), encerramento com o site** (aprovado em `tom-de-voz.md`):
  > Fecho por aqui pra não encher 🙏 Se um dia quiser ver a fila funcionando, é só chamar.
  > / Deixo o nosso site pra você dar uma olhada com calma: https://www.barberagencia.com

**Como medir:** % de resposta humana ao follow-up 1 com vídeo contra os 22% do follow-up genérico.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P7. Ajustes em `tom-de-voz.md` e nas regras do agente

Acrescentar em "Não faça":
- "Dizer que outras barbearias migraram ou 'nos contam' alguma coisa. Só vale o que está em `provas.md`." (Testoni, Berken)
- "Responder ao robô em segundos. Espere alguns minutos e leia o que ele mandou." (P1)
- "Encerrar quando o dono ainda está mostrando interesse." (B2B)

Reforçar: "fico no aguardo" segue proibido (apareceu 2 vezes).

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P8. Medição no MarcFlow (para o dev; repete o P8 de 22/10)

1. `respostaRobo`: classificar pelas assinaturas desta análise (domínio de agenda, "agradece seu contato", "mensagem automática", "assistente virtual", "digite o número", "escolha uma das opções", "seja bem-vindo"). A releitura achou 33 robôs; o banco marca 9.
2. `sistemaDetectado`: preencher a partir do domínio do link (tabela P1.1) e também a partir do `linkReserva` (Renovado's já tinha Salonsoft na Captação).
3. `respondeuEm`: ignorar eventos vazios (Trezentos) e marcar humano tardio (Studio Magno).
4. Investigar a Sempre Jovem: está ENVIADO no log e sem mensagem no banco.
5. Ao recusar, o lead passa para `PERDIDO` com motivo (hoje são 4 no banco contra 19 recusas reais).

`[ ] aprovar  [ ] ajustar  [ ] recusar`

### P9. Oferta "módulo fila" — SUGESTÃO PARA APROVAÇÃO (não usar em conversa)

A B2B mostrou que existe quem quer só a fila e já paga uma agenda barata. É 1 caso. A exceção dela é
individual e **não pode ser oferecida a outros**. Se o Diego quiser testar isso como oferta pública, é
preciso decidir preço, o que entra, se cabe no plano Personal e as regras em `condicoes-aprovadas.md`.
Até lá, pedido de "só fila" vai para o Diego.

`[ ] aprovar  [ ] ajustar  [ ] recusar`

---

## 6. Pendências para o Diego

| # | Decisão | O que trava |
|---|---|---|
| D1 | Responder hoje a Barba Ruiva (demo combinada e follow-up sem resposta) e a Barbearia 89 (último a falar fomos nós, 27/10 16h12) | As 2 conversas quentes |
| D2 | A fila permite escolher barbeiro ou ter uma fila por barbeiro? (pergunta da B2B, respondida por áudio, não documentada em `produto.md`) | Resposta padrão para o perfil híbrido |
| D3 | Existe um vídeo curto padrão da fila para o agente mandar? (A B2B recebeu 3 vídeos: "Utilizando a fila no app ou no totem", "Gerenciando filas", "Pedido do cliente".) Qual mandar primeiro? | F3, A3 e P6 |
| D4 | Fila só, como oferta pública: sim ou não? | P9 |
| D5 | Prospecção de 14h–16h em SP: manter fora das janelas oficiais? (3 de 5 humanos) | Janela da próxima leva |
| D6 | Berken e Testoni receberam prova social inventada. Precisa corrigir com alguém? (Berken recusou; Testoni está esperando o dono) | Credibilidade se o dono da Testoni chamar |

## 7. Próximo teste sugerido

- **Leva de 40, 8h–10h**, com abertura escolhida pelo perfil (P4).
- **Teste A/B só nas aberturas que caírem em robô com link:** metade recebe F1 ou A1 (direta), metade recebe A2, C1 ou F2 (pergunta do sábado). Espera de 3 a 10 min depois do robô.
- **Medir:** humano depois do robô (base: 41%); "sim, no sábado é por chegada"; pedido de vídeo, preço ou demo; tempo de resposta nosso a humano (meta: 15 min); zero 2ª mensagem cega, zero duplicatas, zero prova inventada.
- **Menu "falar com atendente":** testar P1.4 em todos os menus com essa opção (provavelmente 3 a 5 por leva) e medir humano em 24 h.
- Rodar a análise de novo 72 h depois da leva.

---

Fontes externas consultadas (27/10/2026) para InBarber, Dotto VIP e MaApp: as buscas não trouxeram
página oficial com preço ou recursos. Por isso nenhuma mensagem compara esses sistemas.
