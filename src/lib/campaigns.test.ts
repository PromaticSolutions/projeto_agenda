import { describe, expect, it } from "vitest";
import {
  CAMPAIGN_DAILY_LIMIT,
  CAMPAIGN_IDEAS,
  countReturnedClients,
  nextSendWindowStart,
  planCampaignSchedule,
  renderCampaignMessage,
} from "@/lib/campaigns";

/** Hora local de Brasília (UTC-3) em UTC. */
const br = (iso: string) => new Date(`${iso}-03:00`);
const localHour = (d: Date) =>
  Number(new Intl.DateTimeFormat("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" }).format(d));

describe("renderCampaignMessage", () => {
  it("troca as etiquetas pelo primeiro nome, link e nome do salão", () => {
    const text = renderCampaignMessage("Oi, {nome}! Saudade aqui no {salao}. Marque: {link}", {
      clientName: "  Ana Paula Souza ",
      studioName: "Extense Studio",
      bookingUrl: "https://timely.app/extense",
    });
    expect(text).toBe("Oi, Ana! Saudade aqui no Extense Studio. Marque: https://timely.app/extense");
  });

  it("aceita etiqueta em maiúsculas e repetida", () => {
    expect(
      renderCampaignMessage("{NOME}, {nome}", { clientName: "bia", studioName: "S", bookingUrl: "u" })
    ).toBe("Bia, Bia");
  });
});

describe("planCampaignSchedule", () => {
  const fixed = () => 0.5; // 40 s entre mensagens

  it("espaça entre 20 e 60 segundos dentro da janela", () => {
    const start = br("2026-12-01T10:00:00");
    const plan = planCampaignSchedule(5, start, Math.random);
    expect(plan).toHaveLength(5);
    expect(plan[0].getTime()).toBe(start.getTime());
    for (let i = 1; i < plan.length; i++) {
      const gap = (plan[i].getTime() - plan[i - 1].getTime()) / 1000;
      expect(gap).toBeGreaterThanOrEqual(20);
      expect(gap).toBeLessThanOrEqual(60);
    }
  });

  it("fora do horário começa às 9h do próximo dia útil de janela", () => {
    const plan = planCampaignSchedule(2, br("2026-12-01T22:30:00"), fixed);
    expect(plan[0].toISOString()).toBe(br("2026-12-02T09:00:00").toISOString());
  });

  it("antes das 9h começa às 9h do mesmo dia", () => {
    const plan = planCampaignSchedule(1, br("2026-12-01T06:10:00"), fixed);
    expect(plan[0].toISOString()).toBe(br("2026-12-01T09:00:00").toISOString());
  });

  it("o que passaria das 20h vai para as 9h do dia seguinte", () => {
    const plan = planCampaignSchedule(10, br("2026-12-01T19:58:00"), fixed);
    for (const at of plan) {
      const h = localHour(at);
      expect(h).toBeGreaterThanOrEqual(9);
      expect(h).toBeLessThan(20);
    }
    expect(plan.at(-1)!.toISOString().slice(0, 10)).toBe("2026-12-02");
  });

  it(`não passa de ${CAMPAIGN_DAILY_LIMIT} por dia`, () => {
    const plan = planCampaignSchedule(CAMPAIGN_DAILY_LIMIT + 3, br("2026-12-01T09:00:00"), () => 0);
    const days = new Map<string, number>();
    for (const at of plan) {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(at);
      days.set(day, (days.get(day) ?? 0) + 1);
    }
    expect(Math.max(...days.values())).toBeLessThanOrEqual(CAMPAIGN_DAILY_LIMIT);
    expect(days.get("2026-12-02")).toBe(3);
  });
});

describe("nextSendWindowStart", () => {
  it("dentro da janela não adia", () => {
    expect(nextSendWindowStart(br("2026-12-01T15:00:00"))).toBeNull();
  });
  it("às 20h em ponto já é fora", () => {
    expect(nextSendWindowStart(br("2026-12-01T20:00:00"))?.toISOString()).toBe(
      br("2026-12-02T09:00:00").toISOString()
    );
  });
});

describe("countReturnedClients", () => {
  const sent = new Map([
    ["5511999990001", "2026-12-01T12:00:00Z"],
    ["5511999990002", "2026-12-01T12:00:00Z"],
    ["551199990003", "2026-12-01T12:00:00Z"], // sem o 9 na frente
  ]);

  it("conta quem marcou em até 7 dias depois de receber, uma vez por cliente", () => {
    const n = countReturnedClients(sent, [
      { client_phone: "5511999990001", created_at: "2026-12-03T10:00:00Z" },
      { client_phone: "5511999990001", created_at: "2026-12-04T10:00:00Z" },
      { client_phone: "5511999990002", created_at: "2026-12-09T12:00:01Z" }, // passou de 7 dias
      { client_phone: "5511999990003", created_at: "2026-12-02T10:00:00Z" }, // com o 9: mesmo número
    ]);
    expect(n).toBe(2);
  });

  it("agendamento de antes da mensagem não conta", () => {
    expect(countReturnedClients(sent, [{ client_phone: "5511999990001", created_at: "2026-11-30T10:00:00Z" }])).toBe(0);
  });
});

describe("CAMPAIGN_IDEAS", () => {
  it("toda ideia usa etiquetas que existem", () => {
    for (const idea of CAMPAIGN_IDEAS) {
      const leftover = renderCampaignMessage(idea.message, { clientName: "Ana", studioName: "S", bookingUrl: "u" });
      expect(leftover).not.toMatch(/\{[a-z]+\}/i);
    }
  });
});
