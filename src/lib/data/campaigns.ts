import "server-only";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";
import { isMissingTableError } from "@/lib/supabase/errors";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { getStudioPublicUrl } from "@/lib/format";
import {
  CAMPAIGN_RESULT_DAYS,
  countReturnedClients,
  planCampaignSchedule,
  renderCampaignMessage,
} from "@/lib/campaigns";
import type { CampaignAudience, Database, MessageOutboxStatus } from "@/lib/supabase/types";
import type { Studio } from "@/lib/types";

/**
 * Campanhas de WhatsApp (0031). Quem chama já conferiu o estúdio pela sessão
 * (`getMyStudio`): aqui tudo é pela service_role, sempre filtrado por
 * `studio_id`, porque a fila (`message_outbox`) não tem policy para a dona.
 */

export type Campaign = Database["public"]["Tables"]["campaigns"]["Row"];

/** Falso quando a 0031 ainda não rodou — a tela avisa em vez de quebrar. */
export async function isCampaignSchemaReady(): Promise<boolean> {
  const supabase = createServiceRoleSupabaseClient();
  const { error } = await supabase.from("campaigns").select("id").limit(1);
  if (error && isMissingTableError(error)) return false;
  if (error) throw error;
  return true;
}

export interface CreateCampaignInput {
  studio: Studio;
  name: string;
  message: string;
  imageUrl: string | null;
  audience: CampaignAudience;
  audienceDays: number | null;
  clientIds: string[];
}

export type CreateCampaignResult =
  | { ok: true; campaign: Campaign; recipients: number; firstAt: string; lastAt: string }
  | { ok: false; error: string };

export async function createCampaign(input: CreateCampaignInput): Promise<CreateCampaignResult> {
  const supabase = createServiceRoleSupabaseClient();

  // Só clientes DESTE estúdio, mesmo que a tela mande outro id. Lê o cadastro
  // e filtra aqui: centenas de ids num `in()` estourariam o tamanho da URL.
  const wanted = new Set(input.clientIds);
  const clients = (
    await fetchAllPages<{ id: string; name: string; phone: string }>((from, to) =>
      supabase
        .from("clients")
        .select("id, name, phone")
        .eq("studio_id", input.studio.id)
        .order("id")
        .range(from, to)
    )
  ).filter((c) => wanted.has(c.id));
  // Um envio por número: duas fichas com o mesmo celular recebem uma vez.
  const byPhone = new Map<string, { name: string; phone: string }>();
  for (const c of clients) if (!byPhone.has(c.phone)) byPhone.set(c.phone, c);
  const recipients = [...byPhone.values()];
  if (recipients.length === 0) return { ok: false, error: "Nenhuma cliente válida selecionada." };

  // Duas campanhas seguidas não podem dobrar o ritmo: a nova começa depois da
  // última mensagem de campanha ainda na fila deste salão.
  const { data: tail } = await supabase
    .from("message_outbox")
    .select("scheduled_for")
    .eq("studio_id", input.studio.id)
    .eq("kind", "campanha")
    .in("status", ["pendente", "enviando"])
    .order("scheduled_for", { ascending: false })
    .limit(1);
  const now = new Date();
  const queueEnd = tail?.[0] ? new Date(new Date(tail[0].scheduled_for).getTime() + 45_000) : now;
  const schedule = planCampaignSchedule(recipients.length, queueEnd > now ? queueEnd : now);

  const { data: campaign, error } = await supabase
    .from("campaigns")
    .insert({
      studio_id: input.studio.id,
      name: input.name,
      message: input.message,
      image_url: input.imageUrl,
      audience: input.audience,
      audience_days: input.audience === "sumidas" ? input.audienceDays : null,
      recipients: recipients.length,
    })
    .select("*")
    .single();
  if (error) throw error;

  const bookingUrl = getStudioPublicUrl(input.studio.slug);
  const rows = recipients.map((client, i) => ({
    studio_id: input.studio.id,
    campaign_id: campaign.id,
    kind: "campanha" as const,
    to_phone: client.phone,
    body: renderCampaignMessage(input.message, {
      clientName: client.name,
      studioName: input.studio.name,
      bookingUrl,
    }),
    scheduled_for: schedule[i].toISOString(),
  }));
  for (let i = 0; i < rows.length; i += 500) {
    const { error: queueError } = await supabase.from("message_outbox").insert(rows.slice(i, i + 500));
    if (queueError) {
      // Sem fila, a campanha não existe: apaga para não ficar "enviando" para sempre.
      await supabase.from("campaigns").delete().eq("id", campaign.id);
      throw queueError;
    }
  }

  return {
    ok: true,
    campaign,
    recipients: recipients.length,
    firstAt: schedule[0].toISOString(),
    lastAt: schedule[schedule.length - 1].toISOString(),
  };
}

export interface CampaignProgress {
  campaign: Campaign;
  queued: number;
  sent: number;
  failed: number;
  canceled: number;
  /** Quando sai (ou saiu) a última mensagem ainda na fila. */
  nextAt: string | null;
  finishAt: string | null;
  /** Marcaram horário em até 7 dias depois de receber. */
  returned: number;
  status: "enviando" | "concluida" | "cancelada";
}

export async function listCampaignsWithProgress(studioId: string, limit = 30): Promise<CampaignProgress[]> {
  const supabase = createServiceRoleSupabaseClient();
  const { data: campaigns, error } = await supabase
    .from("campaigns")
    .select("*")
    .eq("studio_id", studioId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  if (!campaigns || campaigns.length === 0) return [];

  const ids = campaigns.map((c) => c.id);
  const messages = await fetchAllPages<{
    campaign_id: string | null;
    to_phone: string;
    status: MessageOutboxStatus;
    scheduled_for: string;
    sent_at: string | null;
  }>((from, to) =>
    supabase
      .from("message_outbox")
      .select("campaign_id, to_phone, status, scheduled_for, sent_at")
      .in("campaign_id", ids)
      .order("id")
      .range(from, to)
  );

  // Agendamentos criados desde a primeira campanha da lista, para o resultado.
  const oldest = campaigns[campaigns.length - 1].created_at;
  const bookings = await fetchAllPages<{ client_phone: string; created_at: string }>((from, to) =>
    supabase
      .from("bookings")
      .select("client_phone, created_at")
      .eq("studio_id", studioId)
      .gte("created_at", oldest)
      .order("id")
      .range(from, to)
  );

  return campaigns.map((campaign) => {
    const own = messages.filter((m) => m.campaign_id === campaign.id);
    const count = (s: MessageOutboxStatus[]) => own.filter((m) => s.includes(m.status)).length;
    const pending = own.filter((m) => m.status === "pendente" || m.status === "enviando");
    const sentAt = new Map(own.filter((m) => m.sent_at).map((m) => [m.to_phone, m.sent_at!]));
    const queued = pending.length;
    return {
      campaign,
      queued,
      sent: count(["enviado"]),
      failed: count(["falhou"]),
      canceled: count(["cancelado"]),
      nextAt: pending.length ? pending.map((m) => m.scheduled_for).sort()[0] : null,
      finishAt: pending.length ? pending.map((m) => m.scheduled_for).sort().at(-1)! : null,
      returned: countReturnedClients(sentAt, bookings),
      status: campaign.canceled_at ? "cancelada" : queued > 0 ? "enviando" : "concluida",
    };
  });
}

export async function cancelCampaign(studioId: string, campaignId: string): Promise<number> {
  const supabase = createServiceRoleSupabaseClient();
  const { data: campaign, error } = await supabase
    .from("campaigns")
    .update({ canceled_at: new Date().toISOString() })
    .eq("id", campaignId)
    .eq("studio_id", studioId)
    .is("canceled_at", null)
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!campaign) return 0;
  const { data: canceled, error: queueError } = await supabase
    .from("message_outbox")
    .update({ status: "cancelado", last_error: "Campanha cancelada", updated_at: new Date().toISOString() })
    .eq("campaign_id", campaignId)
    .eq("status", "pendente")
    .select("id");
  if (queueError) throw queueError;
  return canceled?.length ?? 0;
}

/** As campanhas de um lote do disparador, com a foto, para enviar. */
export async function getCampaignsByIds(ids: string[]): Promise<Map<string, Campaign>> {
  if (ids.length === 0) return new Map();
  const supabase = createServiceRoleSupabaseClient();
  const { data, error } = await supabase.from("campaigns").select("*").in("id", ids);
  if (error) throw error;
  return new Map((data ?? []).map((c) => [c.id, c]));
}

export { CAMPAIGN_RESULT_DAYS };
