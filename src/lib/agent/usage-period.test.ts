import { describe, expect, it } from "vitest";
import { usagePeriod } from "@/lib/agent/usage-period";

describe("usagePeriod", () => {
  // 1º de dezembro às 01:00 em Brasília = 04:00 UTC.
  const now = new Date("2026-12-01T04:00:00Z");

  it("este mês começa à meia-noite do dia 1 em Brasília e vai até agora", () => {
    const p = usagePeriod("mes", now);
    expect(p.from).toBe("2026-12-01T03:00:00.000Z");
    expect(p.to).toBe(now.toISOString());
    expect(p.label).toBe("dezembro de 2026");
  });

  it("mês passado é o mês fechado anterior", () => {
    const p = usagePeriod("anterior", now);
    expect(p.from).toBe("2026-11-01T03:00:00.000Z");
    expect(p.to).toBe("2026-12-01T03:00:00.000Z");
    expect(p.label).toBe("novembro de 2026");
  });

  it("às 23h do dia 30 em Brasília (já dia 1 em UTC) ainda é o mês corrente local", () => {
    const late = new Date("2026-12-01T02:00:00Z"); // 30/11 23:00 em Brasília
    expect(usagePeriod("mes", late).label).toBe("novembro de 2026");
  });

  it("janeiro olha dezembro do ano anterior", () => {
    const p = usagePeriod("anterior", new Date("2027-01-15T15:00:00Z"));
    expect(p.label).toBe("dezembro de 2026");
    expect(p.from).toBe("2026-12-01T03:00:00.000Z");
  });

  it("valor desconhecido cai em este mês", () => {
    expect(usagePeriod("qualquer", now).key).toBe("mes");
  });
});
