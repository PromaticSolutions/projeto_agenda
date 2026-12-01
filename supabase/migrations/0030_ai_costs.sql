-- Timely — Promatic Solutions
-- Migração 0030: IA padrão do sistema e custo de cada resposta.
-- Rode depois de 0001..0029. Só ACRESCENTA: nada é apagado ou renomeado.
--
-- O que entra:
--   1. `platform_ai_settings` — linha única com a IA PADRÃO do sistema
--      (integração + modelo) e a cotação do dólar usada para mostrar o custo
--      em reais. Todo estúdio sem IA própria escolhida usa esta.
--   2. `agent_runs.model`, `.cost_usd`, `.cost_estimated` — qual modelo
--      respondeu e quanto custou. O custo vem do provedor quando ele informa
--      (OpenRouter informa); senão é estimado pelo preço do modelo, e
--      `cost_estimated` diz qual dos dois.
--
-- O preço de cada modelo não precisa de coluna: ele entra no JSON de
-- `ai_integrations.models` na próxima vez que os modelos forem atualizados.
--
-- Mesma regra das outras tabelas de IA: RLS ligada e SEM policy, só a
-- service_role lê e escreve.

create table if not exists platform_ai_settings (
  id boolean primary key default true check (id),
  integration_id uuid references ai_integrations(id) on delete set null,
  model text,
  usd_brl numeric(8, 4) not null default 5.50 check (usd_brl > 0),
  updated_at timestamptz not null default now()
);

alter table platform_ai_settings enable row level security;

insert into platform_ai_settings (id) values (true) on conflict (id) do nothing;

alter table agent_runs add column if not exists model text;
alter table agent_runs add column if not exists cost_usd numeric(12, 6);
alter table agent_runs add column if not exists cost_estimated boolean not null default false;

-- O relatório de custo lê por período, de todos os estúdios de uma vez.
create index if not exists agent_runs_created_idx on agent_runs (created_at desc);

comment on table platform_ai_settings is
  'IA padrão do sistema e cotação do dólar para o custo em reais (0030). Só service_role.';
comment on column agent_runs.cost_usd is
  'Custo da resposta em dólares (0030). Do provedor, ou estimado pelo preço do modelo quando cost_estimated.';
