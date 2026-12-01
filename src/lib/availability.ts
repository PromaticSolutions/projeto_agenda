import { fromZonedTime } from "date-fns-tz";
import type { BookingStatus } from "@/lib/types";

export const STUDIO_TIMEZONE = "America/Sao_Paulo";

export interface Interval {
  start: Date;
  end: Date;
}

export interface WorkingHourShift {
  weekday: number;
  start_time: string;
  end_time: string;
}

export interface AvailabilityInput {
  /** Data local do estúdio, formato "YYYY-MM-DD". */
  date: string;
  durationMin: number;
  workingHours: WorkingHourShift[];
  blocks: Interval[];
  /**
   * Agendamentos que ocupam a agenda, JÁ com o tempo de preparo de cada um
   * somado ao fim — ver `bookingBusyIntervals`.
   */
  bookings: Interval[];
  /**
   * Tempo de preparo do serviço que está sendo marcado: o candidato precisa
   * desses minutos livres depois dele, antes do próximo agendamento.
   */
  bufferMin?: number;
  /** Passo entre slots candidatos, em minutos. Padrão: duração + preparo. */
  slotStepMin?: number;
  /** Antecedência mínima para agendar, em minutos. Padrão: 0. */
  minLeadMin?: number;
  now?: Date;
}

/** "YYYY-MM-DD" + "HH:MM[:SS]" (hora local do estúdio) -> instante UTC. */
export function localDateTimeToUtc(dateStr: string, timeStr: string): Date {
  return fromZonedTime(`${dateStr}T${timeStr}`, STUDIO_TIMEZONE);
}

/** Dia da semana (0=domingo..6=sábado) de uma data de calendário pura. */
export function weekdayOfDate(dateStr: string): number {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * Soma (ou subtrai) dias de calendário a uma data "YYYY-MM-DD".
 *
 * Passa por `Date.UTC` de propósito: a aritmética acontece em UTC puro, onde
 * todo dia tem 24h, então nenhum horário de verão do fuso do estúdio pode
 * fazer o resultado pular ou repetir um dia.
 */
export function addLocalDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Próxima data de calendário (string "YYYY-MM-DD"), sem depender de timezone. */
export function nextLocalDate(dateStr: string): string {
  return addLocalDays(dateStr, 1);
}

/** Data de calendário anterior (string "YYYY-MM-DD"), sem depender de timezone. */
export function prevLocalDate(dateStr: string): string {
  return addLocalDays(dateStr, -1);
}

/** Intervalo [00:00, 24:00) de uma data local do estúdio, em instantes UTC — usado para consultar bookings/blocks do dia. */
export function localDayRangeUtc(dateStr: string): Interval {
  return {
    start: localDateTimeToUtc(dateStr, "00:00:00"),
    end: localDateTimeToUtc(nextLocalDate(dateStr), "00:00:00"),
  };
}

/** Data de calendário local do estúdio para um instante UTC qualquer. */
export function utcToLocalDate(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && bStart < aEnd;
}

/** O mínimo de um agendamento para saber quanto da agenda ele ocupa. */
export interface BusyBooking {
  id: string;
  start_at: string;
  end_at: string;
  status: BookingStatus;
  /** Ausente em linha anterior à 0029 — vale como zero. */
  buffer_min?: number | null;
}

/**
 * Intervalos que os agendamentos existentes tiram da agenda: do início ao fim
 * do atendimento MAIS o tempo de preparo dele.
 *
 * O único lugar que traduz agendamento em intervalo ocupado. Antes, cada
 * caminho (página pública, painel, remarcar, agente) repetia o mesmo
 * `.filter(cancelado).map(...)`; com o preparo entrando na conta, uma cópia
 * esquecida voltaria a oferecer o horário colado no anterior.
 *
 * `excludeId` tira o próprio agendamento da conta ao remarcar — senão ele
 * colidiria consigo mesmo.
 */
export function bookingBusyIntervals(
  bookings: readonly BusyBooking[],
  excludeId?: string
): Interval[] {
  return bookings
    .filter((b) => b.status !== "cancelado" && b.id !== excludeId)
    .map((b) => ({
      start: new Date(b.start_at),
      end: new Date(new Date(b.end_at).getTime() + (b.buffer_min ?? 0) * 60_000),
    }));
}

/**
 * Gera os horários livres de um estúdio para um serviço/data, seguindo o
 * algoritmo da seção 8 do spec: turnos -> slots candidatos em passos de
 * `slotStepMin` -> descarta o que ultrapassa o turno, colide com booking
 * ativo, colide com bloqueio, ou já passou (respeitando antecedência mínima).
 *
 * O tempo de preparo vale só ENTRE clientes. O candidato precisa caber no
 * turno pelo atendimento em si — limpar a sala depois que a última cliente
 * saiu não exige o estúdio aberto — e o preparo não colide com bloqueio: o
 * almoço logo depois de um atendimento é justamente quando se arruma a sala.
 *
 * É a MESMA função usada no cliente (sugestão de UI) e no servidor
 * (revalidação ao criar o booking) — nunca reimplemente essa lógica em dois
 * lugares (ver RISKS.md, "validação server-side").
 */
export function getAvailableSlots(input: AvailabilityInput): Interval[] {
  const {
    date,
    durationMin,
    workingHours,
    blocks,
    bookings,
    bufferMin = 0,
    slotStepMin,
    minLeadMin = 0,
    now = new Date(),
  } = input;

  // O passo padrão já inclui o preparo: com 60 min de serviço e 15 de
  // preparo, a grade é 9:00, 10:15, 11:30 — e não 9:00, 10:00, 11:00, em que
  // metade dos horários cairia no preparo do anterior.
  const step = slotStepMin && slotStepMin > 0 ? slotStepMin : durationMin + bufferMin;
  const weekday = weekdayOfDate(date);
  const shifts = workingHours.filter((w) => w.weekday === weekday);
  const earliestStart = new Date(now.getTime() + minLeadMin * 60_000);

  const slots: Interval[] = [];

  for (const shift of shifts) {
    const shiftStart = localDateTimeToUtc(date, shift.start_time);
    const shiftEnd = localDateTimeToUtc(date, shift.end_time);

    let candidateStart = shiftStart;
    while (true) {
      const candidateEnd = new Date(candidateStart.getTime() + durationMin * 60_000);
      if (candidateEnd > shiftEnd) break;

      const candidateFreeUntil = new Date(candidateEnd.getTime() + bufferMin * 60_000);
      const hasConflict =
        blocks.some((b) => intervalsOverlap(candidateStart, candidateEnd, b.start, b.end)) ||
        bookings.some((b) => intervalsOverlap(candidateStart, candidateFreeUntil, b.start, b.end));

      if (!hasConflict && candidateStart >= earliestStart) {
        slots.push({ start: candidateStart, end: candidateEnd });
      }

      candidateStart = new Date(candidateStart.getTime() + step * 60_000);
    }
  }

  return slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

/** Verifica se um intervalo [start, end) específico ainda está livre — usado na revalidação server-side do POST de booking. */
export function isSlotStillAvailable(
  candidate: Interval,
  input: Omit<AvailabilityInput, "date"> & { date: string }
): boolean {
  return getAvailableSlots(input).some(
    (slot) =>
      slot.start.getTime() === candidate.start.getTime() &&
      slot.end.getTime() === candidate.end.getTime()
  );
}
