-- Timely — Promatic Solutions
-- Migração 0032: fotos do procedimento na página de agendamento.
-- Rode depois de 0001..0031. Só ACRESCENTA.
--
-- Os anexos de serviço (0020) nasceram internos: foto de antes/depois de
-- cliente, ficha de anamnese, termo de consentimento. Continuam assim por
-- padrão. Esta coluna é o "sim" EXPLÍCITO da dona, foto por foto, para aquela
-- imagem aparecer para quem agenda. Sem marcar, nada é exposto.
--
-- O bucket continua privado: a página pública mostra a foto por URL
-- assinada, gerada no servidor só para as marcadas.

alter table service_attachments
  add column if not exists show_public boolean not null default false;

create index if not exists service_attachments_public_idx
  on service_attachments (studio_id, service_id)
  where show_public;

comment on column service_attachments.show_public is
  'A dona marcou esta foto para aparecer na página pública de agendamento (0032). Padrão: não.';
