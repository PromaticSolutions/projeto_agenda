# Campanhas — desenho (aprovado em 01/12/2026)

## Por quê
O salão quer avisar e chamar clientes de volta pelo WhatsApp sem mandar uma a
uma. Avisos e lembretes de retorno; nada de marketing pesado.

## O que é
Módulo **Campanhas** no painel do salão (menu Automação), com três abas:

1. **Criar campanha** — nome interno, mensagem com etiquetas ({nome}, {link},
   {salao}), foto opcional (comprimida no navegador, guardada uma vez no bucket
   `studio-media`), destinatárias: todas ou escolhidas numa lista com busca.
   Prévia do balão do WhatsApp ao lado.
2. **Chamar clientes** — filtro "sem vir há mais de 30/45/60/90 dias" (regra
   `isLapsed` de `client-stats.ts`) e ideias de mensagem prontas. Escolher uma
   ideia leva para Criar com a mensagem e as clientes já marcadas.
3. **Enviadas** — andamento (na fila, enviadas, falhas), cancelar o que não
   saiu, e o resultado: quantas marcaram horário em até 7 dias depois de
   receber.

## Decisões do usuário
- Desconto é só texto: o sistema não aplica cupom.
- Sem opção de "SAIR" — campanhas são avisos.
- Aba Enviadas com resultado; foto guardada uma vez, comprimida.

## Como (escolha: fila existente)
Os envios entram em `message_outbox` com `kind = 'campanha'` e `campaign_id`,
e o disparador do cron (`sendDueMessages`) manda. Alternativas descartadas:
enviar tudo numa Server Action (trava e estoura o tempo da Vercel) e enviar
pelo navegador (exige aba aberta).

Proteção do número (proposta aceita):
- intervalo aleatório de 20 a 60 s entre mensagens, calculado ao enfileirar;
- no máximo 200 por dia por salão;
- só entre 9h e 20h (Brasília); fora disso, fica para as 9h do dia seguinte;
- no disparador, no máximo 1 mensagem de campanha por salão por rodada — o
  resto é adiado, para o cron de 5 em 5 minutos não virar rajada;
- campanha não expira como lembrete (que vence em 2 h).

Migração 0031: tabela `campaigns`, `message_outbox.campaign_id`, valor
`campanha` no enum, índice único (campaign_id, to_phone).

## Fora do escopo
Cupom de verdade, opt-out, agendar campanha para data futura, IA escrevendo a
mensagem (vem com o módulo de Branding e a cobrança de IA).
