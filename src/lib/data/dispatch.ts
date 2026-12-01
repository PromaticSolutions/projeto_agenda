import "server-only";
import { listEnabledReminderSettings } from "@/lib/data/reminders";
import { listStudiosByIds } from "@/lib/data/studios";
import {
  savePlatformWhatsApp,
  type PlatformWhatsApp,
} from "@/lib/data/platform-whatsapp";
import { listServicesByStudioIds } from "@/lib/data/services";
import { listBookingsForStudiosInRange } from "@/lib/data/bookings";
import { saveWhatsAppConnection } from "@/lib/data/whatsapp";
import {
  STALE_AFTER_MINUTES,
  cancelMessage,
  cancelRemindersForCanceledBookings,
  claimDueMessages,
  claimMessage,
  deferMessage,
  enqueueReminders,
  listPendingPlatformMessageIds,
  markMessageAttemptFailed,
  markMessageSent,
  releaseMessage,
  requeueStuckMessages,
} from "@/lib/data/outbox";
import { getCampaignsByIds, type Campaign } from "@/lib/data/campaigns";
import { CAMPAIGN_GAP_SECONDS, nextSendWindowStart } from "@/lib/campaigns";
import {
  REMINDER_PLAN_HORIZON_MINUTES,
  planReminders,
  type PlannedMessage,
} from "@/lib/reminders";
import {
  WhatsAppProviderError,
  getWhatsAppProvider,
  instanceNameForPlatform,
  instanceNameForStudio,
  type WhatsAppProvider,
} from "@/lib/whatsapp/provider";
import type { WhatsAppConnection } from "@/lib/types";

/**
 * O disparador: duas etapas independentes, na mesma execução.
 *
 * 1. PLANEJAR — olha os agendamentos que se aproximam e coloca na fila o que
 *    ainda não está lá. Idempotente por índice único no banco.
 * 2. ENVIAR — reivindica o lote vencido e entrega pelo gateway.
 *
 * Separar as duas é o que permite ligar o gateway depois: sem Evolution
 * configurada, a etapa 1 continua rodando e dá para ver a fila encher, o que
 * torna o planejamento verificável antes de existir VPS.
 *
 * Nenhuma das etapas confia em ter rodado antes. Se o cron ficar quatro horas
 * sem executar, a próxima execução planeja tudo que venceu no intervalo — não
 * há estado "última execução" para se perder ou para dessincronizar.
 */

/** Teto de mensagens por execução: protege o orçamento de tempo da rota. */
export const SEND_BATCH_LIMIT = 25;

export interface DispatchReport {
  planejadas: number;
  enfileiradas: number;
  canceladasPorCancelamento: number;
  reivindicadas: number;
  /** Voltaram de "enviando" para a fila por abandono. Ver `requeueStuckMessages`. */
  reenfileiradas: number;
  enviadas: number;
  falhas: number;
  adiadas: number;
  expiradas: number;
  gateway: string | null;
  /** Preenchido quando o envio não pôde nem ser tentado. */
  aviso?: string;
}

// ---------------------------------------------------------------------------
// Etapa 1 — planejar
// ---------------------------------------------------------------------------

export async function planReminderQueue(now = new Date()): Promise<{
  planejadas: number;
  enfileiradas: number;
  canceladasPorCancelamento: number;
}> {
  const settings = await listEnabledReminderSettings();
  if (settings.length === 0) {
    return { planejadas: 0, enfileiradas: 0, canceladasPorCancelamento: 0 };
  }

  const studioIds = settings.map((s) => s.studio_id);

  // Janela = a maior antecedência configurada entre todos os estúdios, mais o
  // horizonte de enfileiramento. Buscar por estúdio seria uma consulta por
  // inquilino; buscar a janela mais larga é uma consulta só, e o recorte de
  // cada estúdio acontece em memória logo abaixo.
  const maxLeadMinutes = Math.max(...settings.map((s) => s.lead_time_minutes));
  const from = now.toISOString();
  const to = new Date(
    now.getTime() + (maxLeadMinutes + REMINDER_PLAN_HORIZON_MINUTES) * 60_000
  ).toISOString();

  const [studios, services, bookings] = await Promise.all([
    listStudiosByIds(studioIds),
    listServicesByStudioIds(studioIds),
    listBookingsForStudiosInRange(studioIds, from, to),
  ]);

  const studioById = new Map(studios.map((s) => [s.id, s]));
  const serviceNameById = new Map(services.map((s) => [s.id, s.name]));

  const bookingsByStudio = new Map<string, typeof bookings>();
  for (const booking of bookings) {
    const list = bookingsByStudio.get(booking.studio_id);
    if (list) list.push(booking);
    else bookingsByStudio.set(booking.studio_id, [booking]);
  }

  const planned: PlannedMessage[] = [];
  for (const setting of settings) {
    const studio = studioById.get(setting.studio_id);
    // Estúdio apagado com a configuração órfã: sem nome, a mensagem sairia
    // assinada em branco. Melhor pular.
    if (!studio) continue;

    planned.push(
      ...planReminders({
        now,
        studioName: studio.name,
        studioSlug: studio.slug,
        settings: setting,
        bookings: bookingsByStudio.get(setting.studio_id) ?? [],
        serviceNameById,
      })
    );
  }

  const enfileiradas = await enqueueReminders(planned);
  const canceladasPorCancelamento = await cancelRemindersForCanceledBookings(
    studioIds,
    from,
    to
  );

  return { planejadas: planned.length, enfileiradas, canceladasPorCancelamento };
}

// ---------------------------------------------------------------------------
// Etapa 2 — enviar
// ---------------------------------------------------------------------------

/**
 * Consulta o gateway e grava o estado real da conexão.
 *
 * Chamada uma vez por estúdio a cada execução, antes de tentar enviar. Custa
 * uma requisição e evita o pior cenário do disparador: o banco dizendo
 * "conectado" enquanto a sessão caiu, com todas as mensagens do estúdio
 * gastando as quatro tentativas até serem dadas como falhas.
 */
/**
 * A gêmea da função abaixo, para a instância da plataforma.
 *
 * Duplicação deliberada e curta: as duas consultam o mesmo gateway e gravam o
 * mesmo formato, mas em tabelas diferentes e com chaves diferentes (uma tem
 * `studio_id`, a outra é linha única). Generalizar renderia uma função com um
 * parâmetro "onde salvar" e dois caminhos por dentro — mais difícil de ler que
 * as duas lado a lado.
 */
export async function syncPlatformWhatsApp(
  provider: WhatsAppProvider
): Promise<PlatformWhatsApp> {
  const instanceName = instanceNameForPlatform();
  try {
    const status = await provider.status(instanceName);
    return await savePlatformWhatsApp({
      status: status.state,
      instance_name: instanceName,
      connected_phone: status.phone,
      last_error: status.state === "erro" ? status.error : null,
      ...(status.state === "conectado" ? { last_connected_at: new Date().toISOString() } : {}),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Falha ao consultar o gateway";
    return savePlatformWhatsApp({
      status: "erro",
      instance_name: instanceName,
      last_error: message,
    });
  }
}

export async function syncWhatsAppConnection(
  studioId: string,
  provider: WhatsAppProvider
): Promise<WhatsAppConnection> {
  const instanceName = instanceNameForStudio(studioId);
  try {
    const status = await provider.status(instanceName);
    return await saveWhatsAppConnection(studioId, {
      status: status.state,
      instance_name: instanceName,
      connected_phone: status.phone,
      last_error: status.state === "erro" ? status.error : null,
      ...(status.state === "conectado" ? { last_connected_at: new Date().toISOString() } : {}),
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Falha ao consultar o gateway";
    return saveWhatsAppConnection(studioId, {
      status: "erro",
      instance_name: instanceName,
      last_error: message,
    });
  }
}

export async function sendDueMessages(options?: {
  provider?: WhatsAppProvider | null;
  limit?: number;
  now?: Date;
}): Promise<Omit<DispatchReport, "planejadas" | "enfileiradas" | "canceladasPorCancelamento">> {
  const provider = options?.provider !== undefined ? options.provider : await getWhatsAppProvider();
  const now = options?.now ?? new Date();
  const limit = options?.limit ?? SEND_BATCH_LIMIT;

  const vazio = {
    reivindicadas: 0,
    reenfileiradas: 0,
    enviadas: 0,
    falhas: 0,
    adiadas: 0,
    expiradas: 0,
  };

  if (!provider) {
    return {
      ...vazio,
      gateway: null,
      aviso:
        "Nenhum gateway configurado (EVOLUTION_API_URL/EVOLUTION_API_KEY). A fila continua sendo planejada, mas nada é enviado.",
    };
  }

  /* Antes de reivindicar: o que ficou preso em "enviando" numa execução que
     não terminou volta para a fila. Precisa vir ANTES do claim para que a
     mensagem resgatada possa sair nesta mesma rodada, e não só na seguinte. */
  const reenfileiradas = await requeueStuckMessages(now);

  const claimed = await claimDueMessages(limit);
  if (claimed.length === 0) {
    return { ...vazio, reenfileiradas, gateway: provider.name };
  }

  // Um sync por estúdio, não por mensagem: dez lembretes do mesmo salão
  // compartilham a mesma sessão.
  const studioIds = [
    ...new Set(claimed.map((m) => m.studio_id).filter((id): id is string => id !== null)),
  ];
  const connections = new Map<string, WhatsAppConnection>();
  for (const studioId of studioIds) {
    connections.set(studioId, await syncWhatsAppConnection(studioId, provider));
  }

  /* Mensagem SEM estúdio é da plataforma (migração 0017) e sai pela instância
     de plataforma — não pela de um inquilino. Sincronizada uma vez, e só se
     existir alguma mensagem assim no lote: quem nunca configurou o aviso de
     lead não deve pagar uma ida ao gateway por rodada do cron. */
  const temMensagemDaPlataforma = claimed.some((m) => m.studio_id === null);
  const plataforma = temMensagemDaPlataforma
    ? await syncPlatformWhatsApp(provider)
    : null;

  /* Campanhas (0031): no máximo UMA por salão por rodada. O espaçamento já
     foi decidido ao enfileirar, mas se o cron rodar de 5 em 5 minutos as
     mensagens vencidas no intervalo sairiam em rajada — o que o WhatsApp
     pune. As demais são adiadas, uma atrás da outra. */
  const campaignIds = [
    ...new Set(claimed.map((m) => m.campaign_id).filter((id): id is string => Boolean(id))),
  ];
  const campaigns: Map<string, Campaign> =
    campaignIds.length > 0 ? await getCampaignsByIds(campaignIds) : new Map();
  const campaignSentThisRun = new Map<string, number>();
  const campaignImages = new Map<string, { base64: string; mimeType: string } | null>();
  const sendWindowOpensAt = nextSendWindowStart(now);

  const staleBefore = new Date(now.getTime() - STALE_AFTER_MINUTES * 60_000);
  let enviadas = 0;
  let falhas = 0;
  let adiadas = 0;
  let expiradas = 0;

  for (const message of claimed) {
    // Mensagem velha demais não sai. Ver STALE_AFTER_MINUTES: o cenário é o
    // estúdio que passou dias desconectado e reconectou.
    // Aviso de lead não vence: o lead continua sendo um lead dias depois, e
    // é justamente quando a sessão caiu que o aviso não pode sumir.
    // Campanha também não vence: ela é adiada (fora do horário, ritmo), e
    // passar de duas horas na fila é o normal dela, não um atraso.
    if (message.kind !== "lead" && message.kind !== "campanha" && new Date(message.scheduled_for) < staleBefore) {
      await cancelMessage(message.id, "Passou da hora — não faz mais sentido enviar");
      expiradas++;
      continue;
    }

    /* Duas origens, uma máquina de estados: a instância do estúdio quando a
       mensagem é de um inquilino, a da plataforma quando não é. O resto do
       laço — expiração, tentativa, erro — não sabe a diferença. */
    const remetente =
      message.studio_id === null
        ? { instancia: plataforma?.instance_name ?? null, ok: plataforma?.status === "conectado" }
        : {
            instancia: connections.get(message.studio_id)?.instance_name ?? null,
            ok: connections.get(message.studio_id)?.status === "conectado",
          };

    if (!remetente.ok || !remetente.instancia) {
      await releaseMessage(
        message,
        message.studio_id === null
          ? "WhatsApp da plataforma não está conectado"
          : "WhatsApp do estúdio não está conectado"
      );
      adiadas++;
      continue;
    }

    let campaignImage: { base64: string; mimeType: string } | null = null;
    if (message.kind === "campanha") {
      const campaign = message.campaign_id ? campaigns.get(message.campaign_id) : undefined;
      if (!campaign || campaign.canceled_at) {
        await cancelMessage(message.id, "Campanha cancelada");
        expiradas++;
        continue;
      }
      if (sendWindowOpensAt) {
        await deferMessage(message, sendWindowOpensAt, "Fora do horário de envio (9h às 20h)");
        adiadas++;
        continue;
      }
      const studioKey = message.studio_id ?? "";
      const already = campaignSentThisRun.get(studioKey) ?? 0;
      if (already >= 1) {
        const gap = CAMPAIGN_GAP_SECONDS.min + Math.random() * (CAMPAIGN_GAP_SECONDS.max - CAMPAIGN_GAP_SECONDS.min);
        await deferMessage(message, new Date(now.getTime() + already * gap * 1000), "Ritmo da campanha");
        campaignSentThisRun.set(studioKey, already + 1);
        adiadas++;
        continue;
      }
      campaignSentThisRun.set(studioKey, 1);
      if (campaign.image_url) {
        if (!campaignImages.has(campaign.id)) {
          campaignImages.set(campaign.id, await downloadCampaignImage(campaign.image_url));
        }
        campaignImage = campaignImages.get(campaign.id) ?? null;
      }
    }

    try {
      const { providerMessageId } = campaignImage
        ? await provider.sendMedia({
            instanceName: remetente.instancia,
            toPhone: message.to_phone,
            mediaType: "image",
            mimeType: campaignImage.mimeType,
            fileName: "campanha.jpg",
            base64: campaignImage.base64,
            caption: message.body,
          })
        : await provider.sendText({
            instanceName: remetente.instancia,
            toPhone: message.to_phone,
            body: message.body,
          });
      await markMessageSent(message.id, providerMessageId);
      enviadas++;
    } catch (cause) {
      const retryable = cause instanceof WhatsAppProviderError ? cause.retryable : true;
      const text = cause instanceof Error ? cause.message : "Falha desconhecida no envio";
      const outcome = await markMessageAttemptFailed(message, text, { retryable });
      if (outcome === "falhou") falhas++;
      else adiadas++;
    }
  }

  return {
    reivindicadas: claimed.length,
    reenfileiradas,
    enviadas,
    falhas,
    adiadas,
    expiradas,
    gateway: provider.name,
  };
}

/**
 * A foto da campanha, uma vez por rodada. Falhou o download? A mensagem sai
 * só com o texto — a cliente recebe o aviso, que é o que importa.
 */
async function downloadCampaignImage(url: string): Promise<{ base64: string; mimeType: string } | null> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) return null;
    const bytes = Buffer.from(await res.arrayBuffer());
    return { base64: bytes.toString("base64"), mimeType: res.headers.get("content-type") ?? "image/jpeg" };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Execução completa (o que a rota de cron chama)
// ---------------------------------------------------------------------------

export async function runReminderDispatch(now = new Date()): Promise<DispatchReport> {
  const plan = await planReminderQueue(now);
  const send = await sendDueMessages({ now });
  return { ...plan, ...send };
}

// ---------------------------------------------------------------------------
// Envio imediato das mensagens da plataforma
// ---------------------------------------------------------------------------

export type PlatformSendOutcome =
  | { status: "enviado" }
  /** `disconnected`: a sessão da plataforma está caída — não adianta insistir. */
  | { status: "adiado"; reason: string; disconnected: boolean }
  | { status: "falhou"; reason: string }
  /** Outro envio (o cron, ou um clique duplo) já tinha pegado a mensagem. */
  | { status: "ocupado" };

/**
 * Envia AGORA uma mensagem da plataforma que já está na fila.
 *
 * Existe porque o aviso de lead não pode depender só do cron: ele roda numa
 * VPS fora deste repositório e, se parar, ninguém percebe. O formulário da
 * landing chama isto logo depois de enfileirar; o cron continua de rede de
 * segurança para o que não sair aqui. Como a mensagem é reivindicada antes
 * (`claimMessage`), os dois caminhos nunca mandam a mesma coisa duas vezes.
 */
export async function sendPlatformMessageNow(
  messageId: string,
  provider?: WhatsAppProvider | null
): Promise<PlatformSendOutcome> {
  const gateway = provider === undefined ? await getWhatsAppProvider() : provider;
  if (!gateway) return { status: "adiado", reason: "Nenhum gateway configurado", disconnected: true };

  const message = await claimMessage(messageId);
  if (!message) return { status: "ocupado" };

  const plataforma = await syncPlatformWhatsApp(gateway);
  if (plataforma.status !== "conectado" || !plataforma.instance_name) {
    const reason = "WhatsApp da plataforma não está conectado";
    await releaseMessage(message, reason);
    return { status: "adiado", reason, disconnected: true };
  }

  try {
    const { providerMessageId } = await gateway.sendText({
      instanceName: plataforma.instance_name,
      toPhone: message.to_phone,
      body: message.body,
    });
    await markMessageSent(message.id, providerMessageId);
    return { status: "enviado" };
  } catch (cause) {
    const retryable = cause instanceof WhatsAppProviderError ? cause.retryable : true;
    const reason = cause instanceof Error ? cause.message : "Falha desconhecida no envio";
    const outcome = await markMessageAttemptFailed(message, reason, { retryable });
    return outcome === "falhou"
      ? { status: "falhou", reason }
      : { status: "adiado", reason, disconnected: false };
  }
}

/**
 * Manda tudo o que a plataforma tem parado na fila — chamado quando a sessão
 * volta a ficar de pé. Para no primeiro "adiado" por desconexão: se a sessão
 * caiu de novo no meio, insistir só gastaria idas ao gateway.
 */
export async function flushPlatformQueue(): Promise<{ enviadas: number; pendentes: number }> {
  const provider = await getWhatsAppProvider();
  if (!provider) return { enviadas: 0, pendentes: 0 };

  const ids = await listPendingPlatformMessageIds();
  let enviadas = 0;
  for (const [index, id] of ids.entries()) {
    const outcome = await sendPlatformMessageNow(id, provider);
    if (outcome.status === "enviado") enviadas++;
    if (outcome.status === "adiado" && outcome.disconnected) {
      return { enviadas, pendentes: ids.length - index };
    }
  }
  return { enviadas, pendentes: 0 };
}
