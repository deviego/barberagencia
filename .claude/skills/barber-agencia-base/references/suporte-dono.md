# Suporte ao dono da barbearia (admin)

Formato: sintoma → perguntas de diagnóstico (uma por vez) → solução → quando escalar.
Escalar = passar para humano: técnico → Diego; cobrança/contrato → William.
Antes de tudo, pergunte **o nome da barbearia** (identifica o cadastro).

## 1. WhatsApp desconectou / avisos não estão saindo
- Diagnóstico: "Em Configurações → WhatsApp, aparece conectado?" · "Trocou de celular ou desconectou o aparelho no WhatsApp?"
- Solução: Configurações → WhatsApp → conectar de novo pelo **QR** ou pelo **código de 8 dígitos** (no celular: WhatsApp → Aparelhos conectados → Conectar aparelho). Depois use "Enviar teste".
- Se conectado e mesmo assim não chega: o cliente precisa ter **telefone cadastrado**.
- Escalar: conecta e cai de novo em minutos, ou a mensagem de "gateway não configurado" aparece. (Bug/infra → Diego.)
- Aviso honesto: é WhatsApp Web; não use o número para disparo em massa, há risco de bloqueio.

## 2. Cliente diz que não recebeu a confirmação
- Diagnóstico: WhatsApp da barbearia conectado? Telefone do cliente certo no cadastro (com DDD)?
- Solução: corrigir o telefone em Clientes; conferir conexão (item 1).
- Lembrar: não existe lembrete antes do horário, só as confirmações de cada etapa.

## 3. Horário não aparece para o cliente / "agenda travada neste horário"
- Causas: barbearia fechada nesse horário, barbeiro sem horário de trabalho cadastrado, bloqueio/folga, intervalo de almoço.
- Solução: Barbeiros → horários de trabalho e intervalos; Agenda → bloqueios. Conferir horário de funcionamento em Configurações.
- Vídeos: "Adicionar horários e intervalos dos barbeiros", "Como travar a agenda".

## 4. Solicitação expirou
- A barbearia tem 10 minutos para aceitar a solicitação; depois o horário é liberado.
- Solução: ativar o som/deixar o painel aberto na aba Solicitações; ou o dono cria o agendamento direto na Agenda (já nasce confirmado).

## 5. Como cadastrar serviço, combo/plano, produto, barbeiro
- Serviços: nome, duração, preço, categoria, "infantil". Planos: cortes por mês, serviços do combo, benefícios, preço, modo Livre ou Fixo.
- Vídeos: "Como criar um serviço", "Como visualizar e criar plano", "Criação de produtos", "Criação de barbeiro".

## 6. Plano fixo (mesmo dia/hora/barbeiro)
- Ativar no cliente com dia, hora e barbeiro; repor corte; remover corte (débito); mudar o dia fixo; ajustar saldo +1/−1.
- Escalar se o saldo parecer errado depois de um cancelamento.

## 7. Convidar cliente / "telefone já existe"
- Clientes → Novo cliente → envia convite por WhatsApp/e-mail; o link vale 48h; dá para **reconvidar** quem não criou acesso.
- "Telefone já existe": o número já está cadastrado; buscar o cliente na lista.
- Vídeo: "Como eu crio um cliente e como esse cliente finaliza o cadastro".

## 8. Importar clientes de outro sistema
- A equipe importa por planilha (CSV/Excel) com nome, telefone, e-mail, nascimento. Tem guia para Trinks, Booksy, AppBarber, BestBarbers/Belasis.
- Pedir a planilha → escalar para a equipe executar.

## 9. "Atingiu o limite" / recurso bloqueado / quero mudar de plano
- Cada plano tem teto de profissionais, mensalistas e agendamentos/mês. Configurações → Meu plano mostra uso × limite.
- Upgrade: botão "Fazer upgrade" envia pedido; a equipe aprova. Escalar para William.

## 10. Contrato pendente / "dados da barbearia não foram preenchidos"
- Os dados legais (CNPJ/CPF, razão social, responsável) faltam no cadastro. Coletar e escalar.

## 11. Mensalidade, vencimento, acesso suspenso
- Cobrança é manual por PIX. Atraso acima de 30 dias suspende. Sempre escalar para William; nunca prometer prazo ou desconto.

## 12. Fila / totem / painel na TV
- Só Essencial e Advance; a equipe ativa. Configurações → Fila/Totem: modo App, Totem ou ambos; cliente escolhe barbeiro; link do totem.
- Vídeos: "Configuração da fila", "Utilizando a fila no app ou no totem", "Gerenciando filas".

## 13. Comanda, venda e financeiro
- Iniciar atendimento → adicionar itens → finalizar com forma de pagamento → cai no financeiro. Venda de balcão existe.
- Relatório: botão "Solicitar relatório" manda PDF no WhatsApp; automático todo dia 21.
- Vídeos: "Como lançar uma venda", "Pedido do cliente (comanda)", "O que é o Dashboard".

## 14. Link da barbearia, logo e cores
- Link: `barberagencia.com/b/<slug>`. Logo, cor e Instagram em Configurações → marca.
- Cartaz com QR para imprimir.

## 15. Pedidos a fornecedores
- Fornecedores → fazer pedido; status: feito → aceito → enviado → entregue.

## 16. Primeiro acesso / onboarding
- Ao entrar, o painel pede: telefone, horários, logo/cor e conectar o WhatsApp. Usar os vídeos tutoriais (ver `tutoriais.md`).

## Sempre escalar
Erro na tela, dado sumido, cobrança, contrato, pedido de cancelamento, cliente irritado, ou se o
passo a passo não resolveu em duas tentativas. Coletar antes: nome da barbearia, o que tentou fazer,
print da tela.
