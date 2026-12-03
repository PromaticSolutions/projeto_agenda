import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isMissingColumnError } from "@/lib/supabase/errors";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  mockCreateService,
  mockDeleteService,
  mockGetService,
  mockListServicePrices,
  mockListServices,
  mockUpdateService,
} from "@/lib/mock/store";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { removeAttachmentObjects, signAttachmentUrls } from "@/lib/data/storage";
import { planAttachmentSync } from "@/lib/service-attachments";
import type { ServiceAttachmentItem } from "@/lib/validation";
import type { Service, ServiceWithAttachments } from "@/lib/types";

export interface ServiceInput {
  studio_id: string;
  name: string;
  price_cents: number;
  duration_min: number;
  /** Minutos de preparo depois do atendimento — 0029. */
  buffer_min: number;
  color: string;
  active: boolean;
  /** Observações internas, opcional. Não aparece na página pública. */
  notes?: string | null;
}

/** Lista completa (ativos + inativos) para a tela de CRUD do dono. */
export async function listMyServices(studioId: string): Promise<Service[]> {
  if (!isSupabaseConfigured) return mockListServices(studioId);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("studio_id", studioId)
    .is("archived_at", null)
    .order("name");
  if (error) throw error;
  return data;
}

/**
 * A lista da tela de Serviços, com fotos e anexos. Separada de
 * `listMyServices` porque as outras telas (agenda, clientes, PDF) só precisam
 * do nome e da cor — não vale gerar URL assinada para elas.
 */
export async function listMyServicesWithAttachments(
  studioId: string
): Promise<ServiceWithAttachments[]> {
  const services = await listMyServices(studioId);
  if (!isSupabaseConfigured || services.length === 0) {
    return services.map((s) => ({ ...s, attachments: [] }));
  }

  const supabase = await createServerSupabaseClient();
  const columns = "id, service_id, storage_path, file_name, mime_type, size_bytes";
  let result = await supabase
    .from("service_attachments")
    .select(`${columns}, show_public`)
    .eq("studio_id", studioId)
    .order("created_at");
  // Antes da 0032 a coluna não existe: todo anexo é interno.
  if (result.error && isMissingColumnError(result.error)) {
    const legacy = await supabase.from("service_attachments").select(columns).eq("studio_id", studioId).order("created_at");
    result = { ...legacy, data: legacy.data?.map((a) => ({ ...a, show_public: false })) ?? null } as typeof result;
  }
  const { data, error } = result;
  if (error) throw error;
  const rows = data ?? [];

  const urls = await signAttachmentUrls(rows.map((a) => a.storage_path));
  const byService = new Map<string, ServiceWithAttachments["attachments"]>();
  rows.forEach(({ service_id, ...attachment }, i) => {
    const list = byService.get(service_id) ?? [];
    list.push({ ...attachment, show_public: Boolean(attachment.show_public), url: urls[i] });
    byService.set(service_id, list);
  });

  return services.map((s) => ({ ...s, attachments: byService.get(s.id) ?? [] }));
}

/**
 * Deixa os anexos do serviço iguais à lista que o formulário mandou no Salvar:
 * liga os arquivos recém-enviados e apaga os que o dono tirou.
 */
export async function syncServiceAttachments(
  studioId: string,
  serviceId: string,
  desired: ServiceAttachmentItem[]
): Promise<void> {
  if (!isSupabaseConfigured) return;

  const supabase = await createServerSupabaseClient();
  let hasPublicColumn = true;
  let existingResult = await supabase
    .from("service_attachments")
    .select("id, storage_path, mime_type, show_public")
    .eq("service_id", serviceId)
    .eq("studio_id", studioId);
  if (existingResult.error && isMissingColumnError(existingResult.error)) {
    // Antes da 0032: segue sem a marcação de foto pública.
    hasPublicColumn = false;
    existingResult = (await supabase
      .from("service_attachments")
      .select("id, storage_path, mime_type")
      .eq("service_id", serviceId)
      .eq("studio_id", studioId)) as typeof existingResult;
  }
  const { data: existing, error } = existingResult;
  if (error) throw error;

  const plan = planAttachmentSync(studioId, existing ?? [], desired);

  if (plan.toInsert.length > 0) {
    const { error: insertError } = await supabase.from("service_attachments").insert(
      plan.toInsert.map(({ show_public, ...a }) => ({
        ...a,
        ...(hasPublicColumn ? { show_public } : {}),
        studio_id: studioId,
        service_id: serviceId,
      }))
    );
    if (insertError) throw insertError;
  }

  if (hasPublicColumn) {
    for (const change of plan.toUpdate) {
      const { error: updateError } = await supabase
        .from("service_attachments")
        .update({ show_public: change.show_public })
        .eq("id", change.id)
        .eq("studio_id", studioId);
      if (updateError) throw updateError;
    }
  }

  if (plan.toDelete.length > 0) {
    const { error: deleteError } = await supabase
      .from("service_attachments")
      .delete()
      .in("id", plan.toDelete.map((a) => a.id));
    if (deleteError) throw deleteError;
    await removeAttachmentObjects(plan.toDelete.map((a) => a.storage_path));
  }
}

export async function createService(input: ServiceInput): Promise<Service> {
  if (!isSupabaseConfigured) return mockCreateService(input);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.from("services").insert(input).select("*").single();
  if (error) throw error;
  return data;
}

export async function updateService(id: string, patch: Partial<ServiceInput>): Promise<Service> {
  if (!isSupabaseConfigured) return mockUpdateService(id, patch);

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/** Como o serviço saiu da lista: apagado de fato ou preservado como histórico. */
export type DeleteServiceMode = "deleted" | "archived";

/**
 * Exclusão em dois regimes.
 *
 * `bookings.service_id` é `on delete restrict` (0001_init.sql) de propósito:
 * apagar um serviço não pode apagar o histórico financeiro nem deixar
 * agendamento órfão. Então um DELETE direto estoura 23503 para qualquer
 * serviço que já tenha sido agendado — que era exatamente o bug da tela.
 *
 * - serviço sem nenhum booking -> DELETE real, a linha some;
 * - serviço com bookings       -> arquivamento, sai de todas as listas mas o
 *                                 histórico continua íntegro.
 */
export async function deleteService(id: string): Promise<DeleteServiceMode> {
  if (!isSupabaseConfigured) return mockDeleteService(id);

  const supabase = await createServerSupabaseClient();
  // Os caminhos precisam ser lidos ANTES: o delete leva as linhas de anexo
  // junto (on delete cascade) e o bucket não é alcançado pelo Postgres.
  const { data: attachments } = await supabase
    .from("service_attachments")
    .select("storage_path")
    .eq("service_id", id);

  const { error } = await supabase.from("services").delete().eq("id", id);
  if (!error) {
    await removeAttachmentObjects((attachments ?? []).map((a) => a.storage_path));
    return "deleted";
  }

  if ((error as { code?: string }).code !== "23503") throw error;

  const { error: archiveError } = await supabase
    .from("services")
    .update({ archived_at: new Date().toISOString(), active: false })
    .eq("id", id);
  if (archiveError) throw archiveError;
  return "archived";
}

/** Só serviços ativos — página pública /[slug]. */
export async function listPublicServices(studioId: string): Promise<Service[]> {
  if (!isSupabaseConfigured) return mockListServices(studioId, { activeOnly: true });

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("studio_id", studioId)
    .eq("active", true)
    .is("archived_at", null)
    .order("name");
  if (error) throw error;
  return data;
}

/** Usado na revalidação server-side do booking: precisa achar mesmo um serviço já desativado no meio-tempo. */
export async function getPublicService(studioId: string, serviceId: string): Promise<Service | null> {
  if (!isSupabaseConfigured) {
    const service = mockGetService(serviceId);
    return service && service.studio_id === studioId ? service : null;
  }

  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .select("*")
    .eq("id", serviceId)
    .eq("studio_id", studioId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Serviços de vários estúdios — o disparador precisa do NOME para a mensagem. */
export async function listServicesByStudioIds(studioIds: string[]): Promise<Service[]> {
  if (studioIds.length === 0) return [];
  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase.from("services").select("*").in("studio_id", studioIds);
  if (error) throw error;
  return data ?? [];
}

export interface ServiceCatalogEntry {
  name: string;
  priceCents: number;
}

/**
 * Catálogo para os indicadores do painel: `service_id` -> nome e preço.
 *
 * Inclui os ARQUIVADOS, ao contrário de `listMyServices`. A diferença é o
 * ponto da função: um serviço só é arquivado porque TINHA agendamento, e são
 * esses agendamentos que o painel soma. Usar a listagem normal faria o
 * faturamento do passado encolher — e o serviço sumir do ranking — toda vez
 * que alguém arrumasse o catálogo.
 *
 * Nome e preço juntos porque as duas telas precisam dos dois: o preço para o
 * valor, o nome para o rótulo do ranking. Duas consultas para a mesma tabela
 * seria só ida a mais ao banco.
 *
 * Aceita vários estúdios para servir às duas leituras com uma consulta só — a
 * atendente passa o próprio id, a gerente passa os do salão.
 */
export async function listServiceCatalog(
  studioIds: string[]
): Promise<Map<string, ServiceCatalogEntry>> {
  if (studioIds.length === 0) return new Map();

  if (!isSupabaseConfigured) {
    return new Map(
      mockListServicePrices(studioIds).map((s) => [s.id, { name: s.name, priceCents: s.price_cents }])
    );
  }

  const supabase = await createServerSupabaseClient();
  // Paginado: um salão grande (dezenas de atendentes, cada uma com seu
  // catálogo) passa do corte silencioso de 1000 linhas do PostgREST, e aqui a
  // linha que faltasse viraria serviço "sem preço" no painel.
  const rows = await fetchAllPages<{ id: string; name: string; price_cents: number }>((from, to) =>
    supabase
      .from("services")
      .select("id, name, price_cents")
      .in("studio_id", studioIds)
      .order("id")
      .range(from, to)
  );
  return new Map(rows.map((row) => [row.id, { name: row.name, priceCents: row.price_cents }]));
}

/**
 * As fotos que a dona marcou para a página de agendamento (0032), por
 * serviço, já com URL assinada. Só imagem, só marcada, no máximo 8 por
 * serviço. Antes da 0032 (ou sem foto marcada): mapa vazio.
 */
export async function listPublicServicePhotos(studioId: string): Promise<Record<string, string[]>> {
  if (!isSupabaseConfigured) return {};
  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase
    .from("service_attachments")
    .select("service_id, storage_path, mime_type")
    .eq("studio_id", studioId)
    .eq("show_public", true)
    .like("mime_type", "image/%")
    .order("created_at");
  if (error) {
    if (isMissingColumnError(error)) return {};
    throw error;
  }
  const rows = (data ?? []).filter((r, i, all) => all.slice(0, i).filter((x) => x.service_id === r.service_id).length < 8);
  const urls = await signAttachmentUrls(rows.map((r) => r.storage_path));
  const byService: Record<string, string[]> = {};
  rows.forEach((r, i) => {
    if (!urls[i]) return;
    (byService[r.service_id] ??= []).push(urls[i]!);
  });
  return byService;
}
