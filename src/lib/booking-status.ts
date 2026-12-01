import type { BookingStatus } from "@/lib/types";

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  agendado: "Agendado",
  em_atendimento: "Em atendimento",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
  faltou: "Faltou",
};

export const BOOKING_STATUS_ORDER: BookingStatus[] = [
  "agendado",
  "em_atendimento",
  "finalizado",
  "faltou",
  "cancelado",
];

export const BOOKING_STATUS_DOT: Record<BookingStatus, string> = {
  agendado: "bg-violet-500",
  em_atendimento: "bg-magenta",
  finalizado: "bg-wa",
  cancelado: "bg-muted-foreground",
  faltou: "bg-amber-500",
};

/**
 * Fundo SÓLIDO do status, para pílula com texto branco (o seletor rápido do
 * card). Não reaproveita `BOOKING_STATUS_DOT`: os tons do ponto são claros
 * de propósito — são marcadores de 6px — e com texto branco em cima ficavam
 * abaixo de 4,5:1 (medido). Aqui cada tom é um passo mais escuro.
 */
export const BOOKING_STATUS_SOLID: Record<BookingStatus, string> = {
  agendado: "bg-violet-600",
  em_atendimento: "bg-magenta",
  finalizado: "bg-[#0b6b37]",
  cancelado: "bg-muted-foreground",
  faltou: "bg-amber-700",
};

/**
 * Status em que a cliente NÃO foi atendida: ficam fora do faturamento, da
 * "última visita" e de "quantas vezes veio".
 *
 * `faltou` está aqui e não só `cancelado` porque a falta sem aviso era
 * exatamente o buraco do painel — o horário passava, ninguém cancelava, e o
 * atendimento que não houve entrava na conta como se tivesse acontecido.
 */
const NOT_ATTENDED: readonly BookingStatus[] = ["cancelado", "faltou"];

export function countsAsVisit(status: BookingStatus): boolean {
  return !NOT_ATTENDED.includes(status);
}
