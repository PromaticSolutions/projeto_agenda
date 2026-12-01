import { addLocalDays, localDateTimeToUtc, utcToLocalDate, STUDIO_TIMEZONE } from "@/lib/availability";
import { phoneVariants } from "@/lib/whatsapp/inbound";

/**
 * Regras das campanhas de WhatsApp (0031), em funções puras.
 *
 * O cuidado central é o número do salão: mandar a mesma mensagem para muita
 * gente de uma vez é o caminho mais curto para o WhatsApp banir o chip. Por
 * isso o horário de cada envio é decidido AO ENFILEIRAR — espaçado, só em
 * horário comercial e com teto diário — e o disparador só obedece.
 */

/** Intervalo entre duas mensagens da mesma campanha, em segundos. */
export const CAMPAIGN_GAP_SECONDS = { min: 20, max: 60 } as const;
/** Mensagens de campanha por salão por dia. */
export const CAMPAIGN_DAILY_LIMIT = 200;
/** Horário de envio, em Brasília: das 9h até antes das 20h. */
export const CAMPAIGN_WINDOW = { startHour: 9, endHour: 20 } as const;
/** Quem marca horário até esta janela depois de receber conta como retorno. */
export const CAMPAIGN_RESULT_DAYS = 7;

// --- Mensagem ----------------------------------------------------------------

export const CAMPAIGN_TOKENS = [
  { marker: "{nome}", label: "Primeiro nome" },
  { marker: "{salao}", label: "Nome do salão" },
  { marker: "{link}", label: "Link para agendar" },
] as const;

function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0] ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1).toLowerCase() : "";
}

export function renderCampaignMessage(
  template: string,
  data: { clientName: string; studioName: string; bookingUrl: string }
): string {
  return template
    .replace(/\{nome\}/gi, firstName(data.clientName))
    .replace(/\{salao\}/gi, data.studioName)
    .replace(/\{link\}/gi, data.bookingUrl);
}

// --- Horários de envio -------------------------------------------------------

function localHourMinute(date: Date): { hour: number; minute: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: STUDIO_TIMEZONE,
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: get("hour"), minute: get("minute") };
}

function windowStartOn(localDate: string): Date {
  return localDateTimeToUtc(localDate, `${String(CAMPAIGN_WINDOW.startHour).padStart(2, "0")}:00:00`);
}

/** Nulo = dá para enviar agora. Senão, quando abre a próxima janela. */
export function nextSendWindowStart(now: Date): Date | null {
  const { hour } = localHourMinute(now);
  const today = utcToLocalDate(now);
  if (hour < CAMPAIGN_WINDOW.startHour) return windowStartOn(today);
  if (hour >= CAMPAIGN_WINDOW.endHour) return windowStartOn(addLocalDays(today, 1));
  return null;
}

/**
 * O horário de cada uma das `count` mensagens: a primeira em `start` (ou na
 * abertura da janela), as seguintes 20–60 s depois da anterior, nunca fora do
 * horário e nunca mais de CAMPAIGN_DAILY_LIMIT no mesmo dia.
 */
export function planCampaignSchedule(count: number, start: Date, random: () => number = Math.random): Date[] {
  const plan: Date[] = [];
  let at = nextSendWindowStart(start) ?? start;
  let day = utcToLocalDate(at);
  let sentToday = 0;

  for (let i = 0; i < count; i++) {
    if (i > 0) {
      const gap = CAMPAIGN_GAP_SECONDS.min + random() * (CAMPAIGN_GAP_SECONDS.max - CAMPAIGN_GAP_SECONDS.min);
      at = new Date(at.getTime() + Math.round(gap * 1000));
    }
    const reopen = nextSendWindowStart(at);
    if (reopen) at = reopen;
    if (utcToLocalDate(at) !== day) {
      day = utcToLocalDate(at);
      sentToday = 0;
    }
    if (sentToday >= CAMPAIGN_DAILY_LIMIT) {
      day = addLocalDays(day, 1);
      at = windowStartOn(day);
      sentToday = 0;
    }
    plan.push(at);
    sentToday++;
  }
  return plan;
}

// --- Resultado ---------------------------------------------------------------

/**
 * Quantas clientes marcaram horário em até 7 dias depois de receber a
 * campanha. O telefone é comparado nas duas formas (com e sem o 9), como no
 * resto do app.
 */
export function countReturnedClients(
  sentAtByPhone: Map<string, string>,
  bookings: { client_phone: string; created_at: string }[]
): number {
  const sentByVariant = new Map<string, { phone: string; sentAt: number }>();
  for (const [phone, sentAt] of sentAtByPhone) {
    for (const v of phoneVariants(phone)) sentByVariant.set(v, { phone, sentAt: new Date(sentAt).getTime() });
  }
  const limit = CAMPAIGN_RESULT_DAYS * 86_400_000;
  const returned = new Set<string>();
  for (const booking of bookings) {
    const sent = phoneVariants(booking.client_phone)
      .map((v) => sentByVariant.get(v))
      .find(Boolean);
    if (!sent) continue;
    const delta = new Date(booking.created_at).getTime() - sent.sentAt;
    if (delta >= 0 && delta <= limit) returned.add(sent.phone);
  }
  return returned.size;
}

// --- Ideias prontas ----------------------------------------------------------

export interface CampaignIdea {
  id: string;
  title: string;
  description: string;
  message: string;
  /** Para quem a ideia faz sentido: sumidas usa o filtro de dias. */
  audience: "sumidas" | "todas";
}

export const CAMPAIGN_IDEAS: CampaignIdea[] = [
  {
    id: "saudade",
    title: "Sentimos sua falta",
    description: "Para quem não volta há um tempo.",
    audience: "sumidas",
    message:
      "Oi, {nome}! Tudo bem? Faz um tempinho que você não aparece aqui no {salao} e a gente sentiu sua falta 💜 Quando quiser voltar, é só escolher o horário por aqui: {link}",
  },
  {
    id: "desconto",
    title: "Desconto para voltar",
    description: "Um empurrão a mais para quem sumiu.",
    audience: "sumidas",
    message:
      "Olá, {nome}! Faz um tempo que você não marca um horário e sentimos sua falta. Separei um desconto de 10% para você na próxima visita. Que tal agendar? {link}",
  },
  {
    id: "horarios",
    title: "Horários livres na semana",
    description: "Preencher a agenda dos próximos dias.",
    audience: "todas",
    message:
      "Oi, {nome}! Abriram alguns horários aqui no {salao} nesta semana. Se quiser garantir o seu, é só escolher por aqui: {link}",
  },
  {
    id: "novidade",
    title: "Novidade no salão",
    description: "Serviço novo, produto novo, reforma.",
    audience: "todas",
    message:
      "Oi, {nome}! Temos novidade aqui no {salao} e queria que você fosse uma das primeiras a saber ✨ Vem conhecer: {link}",
  },
  {
    id: "aviso",
    title: "Aviso importante",
    description: "Feriado, férias, mudança de horário.",
    audience: "todas",
    message:
      "Oi, {nome}! Passando para avisar: [escreva o aviso aqui]. Qualquer dúvida é só responder esta mensagem. Equipe {salao}",
  },
];
