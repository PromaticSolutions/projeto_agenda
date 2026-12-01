-- Timely — Promatic Solutions
-- Migração 0031: campanhas de WhatsApp do salão.
-- Rode depois de 0001..0030. Só ACRESCENTA.
--
-- Uma campanha é uma mensagem (com foto opcional) para uma lista de clientes.
-- Cada destinatária vira uma linha em `message_outbox` com kind 'campanha' —
-- a mesma fila e o mesmo disparador dos lembretes, que já sabem tentar de
-- novo, desistir e registrar o erro. O espaçamento entre envios (para o
-- WhatsApp não banir o número) é decidido ao enfileirar, em `scheduled_for`.
--
-- `add value` não pode ser USADO na mesma transação em que foi criado. Nada
-- abaixo usa o valor novo, então o arquivo roda inteiro no SQL Editor.

alter type message_outbox_kind add value if not exists 'campanha';

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  studio_id uuid not null references studios(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- O texto com as etiquetas ({nome}…); o de cada cliente, já preenchido,
  -- fica na linha da fila.
  message text not null check (char_length(message) between 1 and 1500),
  image_url text,
  -- Quem escolheu: todas, uma seleção, ou o filtro de sumidas (com os dias).
  audience text not null check (audience in ('todas', 'selecionadas', 'sumidas')),
  audience_days integer check (audience_days between 1 and 3650),
  recipients integer not null default 0 check (recipients >= 0),
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists campaigns_studio_idx on campaigns (studio_id, created_at desc);

alter table campaigns enable row level security;

-- A dona lê e cria as campanhas do próprio estúdio. Escrita na fila é pela
-- service_role, como o resto de `message_outbox`.
drop policy if exists "owner reads own campaigns" on campaigns;
create policy "owner reads own campaigns" on campaigns
  for select using (studio_id in (select id from studios where owner_id = auth.uid()));

grant select on campaigns to authenticated;

alter table message_outbox
  add column if not exists campaign_id uuid references campaigns(id) on delete cascade;

-- A mesma cliente não recebe a mesma campanha duas vezes (clique duplo,
-- número repetido no cadastro).
create unique index if not exists message_outbox_campaign_phone_uniq
  on message_outbox (campaign_id, to_phone)
  where campaign_id is not null;

comment on table campaigns is
  'Campanhas de WhatsApp do salão (0031). Os envios ficam em message_outbox com kind campanha.';
