import { describe, expect, it } from "vitest";
import {
  bookingBusyIntervals,
  getAvailableSlots,
  localDateTimeToUtc,
  weekdayOfDate,
} from "@/lib/availability";

const wednesdayHours = [{ weekday: 3, start_time: "09:00", end_time: "12:00" }];

describe("weekdayOfDate", () => {
  it("2026-07-22 é uma quarta-feira", () => {
    expect(weekdayOfDate("2026-07-22")).toBe(3);
  });
});

describe("getAvailableSlots", () => {
  it("gera slots de 60min cobrindo o turno inteiro", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    expect(slots).toHaveLength(3);
    expect(slots[0].start).toEqual(localDateTimeToUtc("2026-07-22", "09:00"));
    expect(slots.at(-1)!.end).toEqual(localDateTimeToUtc("2026-07-22", "12:00"));
  });

  it("não gera slot quando o serviço não cabe no turno", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 200,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    expect(slots).toHaveLength(0);
  });

  it("remove slots que colidem com um booking ativo", () => {
    const booking = {
      start: localDateTimeToUtc("2026-07-22", "10:00"),
      end: localDateTimeToUtc("2026-07-22", "11:00"),
    };
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [booking],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    expect(slots.map((s) => s.start.getTime())).not.toContain(booking.start.getTime());
    expect(slots).toHaveLength(2);
  });

  it("remove slots que colidem com um bloqueio parcial (folga)", () => {
    const block = {
      start: localDateTimeToUtc("2026-07-22", "09:30"),
      end: localDateTimeToUtc("2026-07-22", "10:30"),
    };
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 30,
      workingHours: wednesdayHours,
      blocks: [block],
      bookings: [],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    const starts = slots.map((s) => s.start.getTime());
    expect(starts).not.toContain(localDateTimeToUtc("2026-07-22", "09:30").getTime());
    expect(starts).not.toContain(localDateTimeToUtc("2026-07-22", "10:00").getTime());
    expect(starts).toContain(localDateTimeToUtc("2026-07-22", "09:00").getTime());
    expect(starts).toContain(localDateTimeToUtc("2026-07-22", "10:30").getTime());
  });

  it("respeita a antecedência mínima e ignora horários que já passaram", () => {
    const now = localDateTimeToUtc("2026-07-22", "09:45");
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now,
      minLeadMin: 30,
    });
    // 09:00 e 10:00 caem antes de now+30min (10:15); só 11:00 sobra dentro do turno de 60min
    expect(slots).toHaveLength(1);
    expect(slots[0].start).toEqual(localDateTimeToUtc("2026-07-22", "11:00"));
  });

  it("não gera slots para um dia da semana sem turno cadastrado", () => {
    const slots = getAvailableSlots({
      date: "2026-07-23", // quinta-feira
      durationMin: 60,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    expect(slots).toHaveLength(0);
  });

  it("usa slotStepMin diferente da duração quando configurado", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      slotStepMin: 30,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: new Date("2026-01-01T00:00:00Z"),
    });
    expect(slots).toHaveLength(5); // 09:00,09:30,10:00,10:30,11:00 (todos cabem em até 12:00)
  });
});

describe("tempo de preparo", () => {
  const at = (time: string) => localDateTimeToUtc("2026-07-22", time);
  const longAgo = new Date("2026-01-01T00:00:00Z");
  const times = (slots: { start: Date }[]) =>
    slots.map((s) => s.start.toISOString().slice(11, 16));

  it("a grade anda de duração + preparo", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 45,
      bufferMin: 15,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: longAgo,
    });
    // 09:00, 10:00, 11:00 locais = 12:00, 13:00, 14:00 UTC
    expect(times(slots)).toEqual(["12:00", "13:00", "14:00"]);
  });

  it("o último horário do turno não precisa do preparo dentro do expediente", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      bufferMin: 30,
      slotStepMin: 60,
      workingHours: wednesdayHours,
      blocks: [],
      bookings: [],
      now: longAgo,
    });
    expect(slots.at(-1)!.end).toEqual(at("12:00"));
  });

  it("não oferece horário dentro do preparo de um agendamento existente", () => {
    const bookings = bookingBusyIntervals([
      {
        id: "a",
        start_at: at("09:00").toISOString(),
        end_at: at("10:00").toISOString(),
        status: "agendado",
        buffer_min: 15,
      },
    ]);
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 30,
      slotStepMin: 15,
      workingHours: wednesdayHours,
      blocks: [],
      bookings,
      now: longAgo,
    });
    expect(slots[0].start).toEqual(at("10:15"));
  });

  it("o candidato precisa do próprio preparo antes do próximo agendamento", () => {
    const bookings = bookingBusyIntervals([
      {
        id: "a",
        start_at: at("10:00").toISOString(),
        end_at: at("11:00").toISOString(),
        status: "agendado",
        buffer_min: 0,
      },
    ]);
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 45,
      bufferMin: 15,
      slotStepMin: 15,
      workingHours: wednesdayHours,
      blocks: [],
      bookings,
      now: longAgo,
    });
    // 09:00 + 45 + 15 = 10:00, encosta; 09:15 já invadiria.
    expect(slots.map((s) => s.start.getTime())).toContain(at("09:00").getTime());
    expect(slots.map((s) => s.start.getTime())).not.toContain(at("09:15").getTime());
  });

  it("o preparo não colide com bloqueio (almoço logo depois é a hora de arrumar)", () => {
    const slots = getAvailableSlots({
      date: "2026-07-22",
      durationMin: 60,
      bufferMin: 30,
      slotStepMin: 60,
      workingHours: wednesdayHours,
      blocks: [{ start: at("10:00"), end: at("11:00") }],
      bookings: [],
      now: longAgo,
    });
    expect(slots.map((s) => s.start.getTime())).toContain(at("09:00").getTime());
  });
});

describe("bookingBusyIntervals", () => {
  const row = (overrides: Partial<Parameters<typeof bookingBusyIntervals>[0][number]>) => ({
    id: "a",
    start_at: "2026-07-22T12:00:00.000Z",
    end_at: "2026-07-22T13:00:00.000Z",
    status: "agendado" as const,
    buffer_min: 10,
    ...overrides,
  });

  it("estica o fim pelo preparo", () => {
    expect(bookingBusyIntervals([row({})])[0].end.toISOString()).toBe("2026-07-22T13:10:00.000Z");
  });

  it("ignora cancelado, mas não falta: o horário que passou continua ocupado", () => {
    const busy = bookingBusyIntervals([
      row({ id: "c", status: "cancelado" }),
      row({ id: "f", status: "faltou" }),
    ]);
    expect(busy).toHaveLength(1);
  });

  it("tira da conta o agendamento que está sendo remarcado", () => {
    expect(bookingBusyIntervals([row({ id: "eu" }), row({ id: "outra" })], "eu")).toHaveLength(1);
  });

  it("linha sem preparo gravado vale como zero", () => {
    expect(bookingBusyIntervals([row({ buffer_min: null })])[0].end.toISOString()).toBe(
      "2026-07-22T13:00:00.000Z"
    );
  });
});
