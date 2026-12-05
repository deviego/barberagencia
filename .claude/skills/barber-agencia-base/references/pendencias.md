# Pendências para o Diego decidir

Enquanto não decidido, o atendimento segue a coluna "Regra provisória".

| # | Divergência | Regra provisória |
|---|---|---|
| 1 | Avisos automáticos de WhatsApp: a tabela comercial diz "só Essencial+", o código manda em todos os planos. | Não usar aviso automático como argumento para fechar o Personal. |
| 2 | Landing promete "lembretes automáticos" e "−72% de faltas"; não existe lembrete antes do horário nem medição. | Nunca falar em lembrete prévio nem em percentual. Corrigir a landing. |
| 3 | Landing/entitlements listam "bot IA", "recuperação de cadastro", "campanhas", "NF-e", "venda direta", "API", "rede" — não existem. | Não vender. Corrigir a tabela de planos. |
| 4 | Advance custa "a partir de R$ 249,90" mas entrega quase o mesmo que o Essencial. | Só indicar para 6–8 profissionais ou mensalistas ilimitados. |
| 5 | Teste grátis removido do código (out/2026), mas a documentação ainda cita 15 dias e as abordagens antigas ofereciam. | Não oferecer teste. Leads que receberam promessa de teste → humano decide. Atualizar `DOCUMENTACAO.md`. |
| 6 | Ofertas fora da tabela usadas nas conversas (Essencial por R$ 129,90 com contrato de 1 ano; cupom de indicação; "valor especial"). | IA nunca oferece. Definir se existe política oficial de desconto/contrato anual. |
| 7 | `entitlements.ts` guarda o Personal só como R$ 69,90 (preço promocional); a fatura pode sair errada a partir do 4º mês. | Combinar o valor por escrito no fechamento. Corrigir no código. |
| 8 | Templates de e-mail do Supabase estão com a marca da Barbearia Oliveira 01. | Corrigir para white-label. |
| 9 | Número comercial também enviou notificações de teste do sistema. | Usar outro número para testes. |
| 10 | Credenciais enviadas em texto em grupos do WhatsApp. | Trocar as senhas expostas. |
