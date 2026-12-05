# Produto — o que existe de verdade

Conferido no código em 21/10/2026 (`~/Documents/trabalho/barberagencia`).

## Perfis

| Perfil | Onde | Quem é |
|---|---|---|
| Cliente da barbearia | link `/b/<slug>` → app do cliente | quem corta o cabelo |
| Admin da barbearia | `/admin` | dono ou recepção |
| Distribuidor | `/distributor` | fornecedor de produtos que vende para barbearias (plano R$ 149,90, preço provisório) |
| Master | `/master` | equipe Barber Agência |

White-label: logo, cor e endereço da barbearia. O cliente final não vê a marca Barber Agência.

## App do cliente (funciona)

- Cadastro e login por **telefone ou e-mail** + senha.
- Agendar como comanda: barbeiro, vários serviços, produtos, data e horário livres; corte infantil com cadastro da criança.
- O pedido vira **solicitação**: a barbearia tem **10 minutos** para aceitar; o cliente vê a confirmação em tempo real.
- Reagendar (só antes de confirmar) e cancelar (o corte volta ao saldo do plano).
- **Meu plano**: assinar, trocar ou cancelar combo; **saldo de cortes** visível.
- Pedidos/comanda: acompanha e adiciona itens até fechar.
- Reserva de produtos para retirar no balcão.
- Fila por senha pelo app (se a barbearia usa fila).
- Pagamento **sempre no local** (PIX, cartão, dinheiro). Não há pagamento online.

## Painel do dono (funciona)

- Dashboard de faturamento.
- **Solicitações** em tempo real com som e timer de 10 min (aceitar ou liberar horário; aprovar plano; reservas).
- **Agenda** dia/semana por barbeiro: confirmar presença, iniciar, no-show, cancelar; travar horários (bloqueios, folgas).
- **Comanda ao vivo**: abre, cronometra, adiciona item, fecha com forma de pagamento → cai no financeiro. Venda de balcão.
- **Clientes**: cadastro, convite por WhatsApp/e-mail (link vale 48h), reconvite, histórico, QR do cliente, ajuste de saldo.
- **Planos/combos**: cortes por mês, vários serviços no combo, modo **Livre** ou **Fixo** (mesmo dia, hora e barbeiro toda semana, com reserva automática, repor/remover corte, mudar o dia).
- **Serviços** (duração, preço, infantil), **produtos** (foto, preço, custo, estoque), **barbeiros** (horários, intervalos, folgas, comissão, faturamento por barbeiro).
- **Financeiro**: receitas, despesas, saque do caixa, estornos, análise por forma de pagamento; botão de relatório em PDF pelo WhatsApp.
  - **Como vender (Diego, 22/10/2026):** histórico de cada cliente, relatório mensal no WhatsApp e financeiro detalhado por barbeiro, por dia e por serviço. Junto com a fila, é o pacote que o concorrente que só agenda não tem.
- **Fornecedores**: compra de distribuidores dentro da plataforma (pedido → aceito → enviado → entregue).
- **Configurações**: dados da unidade, horários, logo/cor/Instagram, **conectar WhatsApp por QR ou código de 8 dígitos**, meu plano (uso × limite), contrato (ler/assinar), fila/totem.
- **Importação da base** por planilha (CSV/Excel), com guia para migrar de **Trinks, Booksy, AppBarber e BestBarbers/Belasis**. Feita pela equipe no Master.
- Mensagens prontas para copiar (boas-vindas, ausência, clientes sumidos, confirmação).

## Fila e totem (funciona, Essencial e Advance; a equipe ativa)

Senha por ordem de chegada pelo QR na parede ou no totem do balcão; painel de chamada na TV com som;
o totem identifica o cliente pelo telefone e faz cadastro rápido. Sem impressão automática de senha.

**Como vender a fila (é o principal diferencial, confirmado pelo Diego em 22/10/2026):** funciona como senha de banco.
O cliente chega, escaneia o QR (ou se atende sozinho no totem, que emite a senha) e entra na fila. Depois
acompanha **pelo celular** (último chamado, quem está em atendimento e o próximo) ou **pela TV** que a barbearia
escolher (até 8 próximas senhas). O totem só emite a senha, não mostra o quadro.
**Não prometa "quantos faltam" nem acompanhamento pelo totem: o produto não mostra isso (conferido no código em 22/10/2026).**
O dono acompanha cada cliente que está na barbearia. Muitos apps de agenda não têm fila. Para quem trabalha por
ordem de chegada, a fila mantém a ordem e acaba com o cliente que olha da porta e vai embora.

## Avisos automáticos no WhatsApp (funciona, saem do número da própria barbearia)

Solicitação recebida · agendamento confirmado · atendimento iniciado · serviço/produto adicionado ·
atendimento finalizado (com total) · pedido/confirmação/cancelamento de plano · agendamento cancelado ·
reserva cancelada · convite de acesso · boas-vindas. Relatório mensal em PDF para o dono todo dia 21 às 9h.

Exige o WhatsApp da barbearia conectado e o cliente com telefone cadastrado.

## O que NÃO existe (nunca prometer)

- **Lembrete automático antes do horário** (não existe; a landing fala em "lembretes", não usar).
- Cobrança recorrente no cartão / pagamento online / gateway.
- SMS e código por SMS (a tela de código é só visual).
- Bot de IA para a barbearia, recuperação de cadastro abandonado.
- Disparo de campanha pelo painel (a tela grava, mas não envia).
- Nota fiscal / NF-e, venda direta, API/webhooks, integração com redes sociais.
- Gestão de rede/franquia com várias unidades (a tela é demonstração).
- Recuperação de senha para quem tem só telefone (precisa de ajuda humana).
- Teste grátis (removido em 10/2026).

Se perguntarem: "Hoje não temos isso." Pode dizer que anota como pedido.
