import { describe, expect, it } from "vitest";
import {
  DEFAULT_LAPSED_DAYS,
  daysSince,
  isLapsed,
  parseLapsedDays,
  summarizeClientBookings,
  type ClientStatsBooking,
} from "@/lib/client-stats";

const now = new Date("2026-10-29T15:00:00.000Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const daysAhead = (n: number) => new Date(now.getTime() + n * 86_400_000).toISOString();

function row(start_at: string, status: ClientStatsBooking["status"] = "finalizado", client_id = "ana") {
  return { client_id, start_at, status };
}

describe("summarizeClientBookings", () => {
  it("última visita é a última que JÁ aconteceu, não o horário da semana que vem", () => {
    const stats = summarizeClientBookings(
      [row(daysAgo(10)), row(daysAhead(5), "agendado")],
      now
    ).get("ana")!;
    expect(stats.lastVisitAt).toBe(daysAgo(10));
    expect(stats.nextBookingAt).toBe(daysAhead(5));
    expect(stats.visitCount).toBe(1);
    expect(stats.totalBookings).toBe(2);
  });

  it("falta não é visita, e é contada à parte", () => {
    const stats = summarizeClientBookings(
      [row(daysAgo(30)), row(daysAgo(3), "faltou")],
      now
    ).get("ana")!;
    expect(stats.lastVisitAt).toBe(daysAgo(30));
    expect(stats.noShowCount).toBe(1);
    expect(stats.visitCount).toBe(1);
  });

  it("cancelado não conta em nada", () => {
    const stats = summarizeClientBookings([row(daysAgo(2), "cancelado")], now);
    expect(stats.has("ana")).toBe(false);
  });

  it("agendamento sem cliente vinculada fica de fora", () => {
    expect(summarizeClientBookings([{ ...row(daysAgo(2)), client_id: null }], now).size).toBe(0);
  });
});

describe("isLapsed", () => {
  const statsOf = (bookings: ClientStatsBooking[]) =>
    summarizeClientBookings(bookings, now).get("ana")!;

  it("sumida: veio, faz mais tempo que o corte, nada marcado", () => {
    expect(isLapsed(statsOf([row(daysAgo(50))]), 45, now)).toBe(true);
  });

  it("veio dentro do prazo não é sumida", () => {
    expect(isLapsed(statsOf([row(daysAgo(20))]), 45, now)).toBe(false);
  });

  it("quem já tem horário marcado não recebe 'estamos com saudade'", () => {
    expect(isLapsed(statsOf([row(daysAgo(90)), row(daysAhead(2), "agendado")]), 45, now)).toBe(
      false
    );
  });

  it("quem só faltou e nunca veio fica de fora", () => {
    expect(isLapsed(statsOf([row(daysAgo(90), "faltou")]), 45, now)).toBe(false);
  });
});

describe("parseLapsedDays", () => {
  it("aceita só os cortes da tela", () => {
    expect(parseLapsedDays("60")).toBe(60);
    expect(parseLapsedDays("7")).toBe(DEFAULT_LAPSED_DAYS);
    expect(parseLapsedDays(undefined)).toBe(DEFAULT_LAPSED_DAYS);
  });
});

describe("daysSince", () => {
  it("conta dias inteiros", () => {
    expect(daysSince(daysAgo(45), now)).toBe(45);
  });
});
