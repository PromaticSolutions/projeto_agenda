import { localDayRangeUtc, utcToLocalDate } from "@/lib/availability";

/**
 * O período do relatório de custo da IA, no fuso do estúdio (Brasília): "este
 * mês" vai do dia 1 até agora; "mês passado" é o mês fechado anterior. É o
 * recorte em que a fatura dos provedores também fecha.
 */

export type UsagePeriodKey = "mes" | "anterior";

export interface UsagePeriod {
  key: UsagePeriodKey;
  from: string;
  to: string;
  label: string;
}

const MONTHS = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function firstOfMonth(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}-01`;
}

export function usagePeriod(raw: string | undefined | null, now: Date = new Date()): UsagePeriod {
  const key: UsagePeriodKey = raw === "anterior" ? "anterior" : "mes";
  const [year, month] = utcToLocalDate(now).split("-").map(Number);
  const currentStart = localDayRangeUtc(firstOfMonth(year, month)).start;

  if (key === "mes") {
    return { key, from: currentStart.toISOString(), to: now.toISOString(), label: `${MONTHS[month - 1]} de ${year}` };
  }
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return {
    key,
    from: localDayRangeUtc(firstOfMonth(prevYear, prevMonth)).start.toISOString(),
    to: currentStart.toISOString(),
    label: `${MONTHS[prevMonth - 1]} de ${prevYear}`,
  };
}
