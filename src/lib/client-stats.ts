import { countsAsVisit } from "@/lib/booking-status";
import type { BookingStatus } from "@/lib/types";

/**
 * Números de cada cliente a partir do histórico de agendamentos, em funções
 * puras — o `now` chega por parâmetro, como em src/lib/metrics.ts.
 *
 * Moram fora de src/lib/data/clients.ts para a regra de "sumida" ser testável
 * sem banco: é uma tela que manda mensagem para a cliente, e errar a lista é
 * mandar "estamos com saudade" para quem tem horário amanhã.
 */

export interface ClientStatsBooking {
  client_id: string | null;
  start_at: string;
  status: BookingStatus;
}

export interface ClientStats {
  /** Agendamentos não cancelados, passados e futuros — a coluna da lista. */
  totalBookings: number;
  /** Vezes que veio de fato: já passou, e não foi cancelado nem falta. */
  visitCount: number;
  /** A última vez que veio. Horário marcado para a semana que vem NÃO é visita. */
  lastVisitAt: string | null;
  /** O próximo horário marcado, se houver. */
  nextBookingAt: string | null;
  noShowCount: number;
}

export function emptyClientStats(): ClientStats {
  return { totalBookings: 0, visitCount: 0, lastVisitAt: null, nextBookingAt: null, noShowCount: 0 };
}

export function summarizeClientBookings(
  bookings: readonly ClientStatsBooking[],
  now: Date
): Map<string, ClientStats> {
  const nowIso = now.toISOString();
  const byClient = new Map<string, ClientStats>();

  for (const booking of bookings) {
    if (!booking.client_id || booking.status === "cancelado") continue;
    const stats = byClient.get(booking.client_id) ?? emptyClientStats();
    stats.totalBookings += 1;

    if (booking.status === "faltou") {
      stats.noShowCount += 1;
    } else if (booking.start_at > nowIso) {
      if (!stats.nextBookingAt || booking.start_at < stats.nextBookingAt) {
        stats.nextBookingAt = booking.start_at;
      }
    } else if (countsAsVisit(booking.status)) {
      stats.visitCount += 1;
      if (!stats.lastVisitAt || booking.start_at > stats.lastVisitAt) {
        stats.lastVisitAt = booking.start_at;
      }
    }

    byClient.set(booking.client_id, stats);
  }

  return byClient;
}

/** Os cortes que a tela oferece. */
export const LAPSED_PERIODS = [30, 45, 60, 90] as const;
export const DEFAULT_LAPSED_DAYS = 45;

export function parseLapsedDays(raw: string | undefined): number {
  const parsed = Number(raw);
  return (LAPSED_PERIODS as readonly number[]).includes(parsed) ? parsed : DEFAULT_LAPSED_DAYS;
}

/**
 * Sumida: já veio pelo menos uma vez, a última faz mais de `days` dias, e não
 * tem nada marcado daqui para frente.
 *
 * Quem nunca veio fica de fora — é cadastro novo, ou alguém que só faltou, e
 * "faz tempo que você não vem" não é a mensagem para nenhum dos dois. Quem
 * tem horário marcado também: ela já voltou.
 */
export function isLapsed(stats: ClientStats, days: number, now: Date): boolean {
  if (!stats.lastVisitAt || stats.nextBookingAt) return false;
  const cutoff = now.getTime() - days * 86_400_000;
  return new Date(stats.lastVisitAt).getTime() < cutoff;
}

/** Dias inteiros desde a última visita. */
export function daysSince(iso: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}
