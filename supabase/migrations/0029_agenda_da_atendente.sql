-- Agenda Online — Promatic Solutions
-- Quatro mudanças na agenda da atendente, que só fazem sentido juntas porque
-- todas mexem na linha de `bookings`. Rode depois de 0028.
--
--   1. status "faltou"
--   2. preço e tempo de preparo GRAVADOS no agendamento
--   3. tempo de preparo por serviço
--   4. link para a cliente cancelar ou remarcar sozinha

-- =========================================================
-- 1. Faltou
-- =========================================================
-- A cliente que não veio e nunca foi cancelada contava como atendimento
-- realizado: entrava no faturamento, no ticket médio e na "última visita".
-- `faltou` continua OCUPANDO o horário (a exclusion constraint só ignora
-- `cancelado`) — o horário passou, e ninguém mais poderia ter usado.
--
-- `add value` não pode ser USADO na mesma transação em que foi criado. Nada
-- abaixo usa, então o arquivo inteiro roda de uma vez no SQL Editor.
alter type booking_status add value if not exists 'faltou';

-- =========================================================
-- 3. Tempo de preparo por serviço (vem antes do 2, que o lê)
-- =========================================================
-- Minutos livres que o serviço exige DEPOIS de terminar: limpar a maca,
-- esterilizar o material, trocar a toalha. A página pública não oferece
-- horário que comece dentro desse intervalo.
alter table services
  add column if not exists buffer_min integer not null default 0
    check (buffer_min between 0 and 120);

comment on column services.buffer_min is
  'Tempo de preparo depois do atendimento, em minutos. Ver 0029.';

-- =========================================================
-- 2. Preço e tempo de preparo gravados no agendamento
-- =========================================================
-- Até aqui o valor de um atendimento saía da tabela de preços ATUAL: mudar o
-- preço reescrevia o faturamento do passado, e serviço apagado deixava de
-- contar. Agora o preço é fotografado na hora em que o agendamento nasce.
--
-- O tempo de preparo é fotografado pelo mesmo motivo: a disponibilidade lê o
-- intervalo de cada agendamento existente sem precisar de join, e mudar o
-- preparo de um serviço hoje não estica os horários já marcados.
alter table bookings
  add column if not exists price_cents integer check (price_cents >= 0),
  add column if not exists buffer_min integer not null default 0
    check (buffer_min between 0 and 120);

-- O histórico ganha o preço de HOJE — é o melhor dado que existe. O que já
-- tinha mudado de preço antes desta migração continua estimado.
update bookings b
set price_cents = s.price_cents
from services s
where s.id = b.service_id
  and b.price_cents is null;

alter table bookings alter column price_cents set not null;

comment on column bookings.price_cents is
  'Preço do serviço no momento do agendamento. Preenchido pelo gatilho bookings_snapshot_service.';
comment on column bookings.buffer_min is
  'Tempo de preparo do serviço no momento do agendamento. Ver 0029.';

-- Gatilho, e não responsabilidade de cada INSERT da aplicação: são quatro
-- caminhos que criam agendamento (página pública, painel, conversa, agente de
-- IA) e um que troca o serviço (remarcar). Esquecer o preço em qualquer um
-- deles gravaria NULL — e o `not null` acima derrubaria o agendamento da
-- cliente por causa de um número de relatório.
create or replace function bookings_snapshot_service()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id then
    select
      -- No INSERT, um preço explícito vence (cobrança combinada na hora);
      -- na troca de serviço, vale o preço do serviço novo.
      case when tg_op = 'INSERT' then coalesce(new.price_cents, s.price_cents) else s.price_cents end,
      s.buffer_min
    into new.price_cents, new.buffer_min
    from services s
    where s.id = new.service_id;
  end if;
  return new;
end;
$$;

drop trigger if exists bookings_snapshot_service on bookings;
create trigger bookings_snapshot_service
  before insert or update of service_id on bookings
  for each row execute function bookings_snapshot_service();

-- =========================================================
-- 4. A cliente cancela ou remarca sozinha
-- =========================================================
-- O link que vai na tela de confirmação e no lembrete carrega este token, e
-- só ele: quem tem o link mexe naquele agendamento e em nenhum outro. A
-- cliente não tem login, então o token é a credencial — 122 bits aleatórios
-- do gen_random_uuid, que ninguém adivinha.
--
-- Não é o `id`: o id aparece no painel, em URL do /app e em log. O token só
-- sai na mensagem para a própria cliente.
alter table bookings
  add column if not exists manage_token uuid not null default gen_random_uuid();

create unique index if not exists bookings_manage_token_uniq on bookings (manage_token);

-- O que a cliente fez pelo link fica registrado na linha, para a atendente
-- ver no cartão do agendamento ("remarcado pela cliente"). Só o ÚLTIMO gesto:
-- histórico completo de alterações é outra conversa.
alter table bookings
  add column if not exists client_action text
    check (client_action in ('cancelou', 'remarcou')),
  add column if not exists client_action_at timestamptz;

comment on column bookings.manage_token is
  'Credencial do link de cancelar/remarcar enviado à cliente. Ver 0029.';
comment on column bookings.client_action is
  'Último gesto da cliente pelo link: cancelou ou remarcou. Nulo = nenhum.';
