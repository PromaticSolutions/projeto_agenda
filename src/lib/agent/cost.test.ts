import { describe, expect, it } from "vitest";
import {
  estimateCostUsd,
  estimateReplyCostUsd,
  formatUsd,
  parseUsdPerToken,
  perMillion,
  summarizeUsage,
  type UsageRun,
} from "@/lib/agent/cost";

describe("parseUsdPerToken", () => {
  it("lê o preço em texto do OpenRouter", () => {
    expect(parseUsdPerToken("0.0000015")).toBeCloseTo(0.0000015);
    expect(parseUsdPerToken("0")).toBe(0);
  });
  it("preço ausente, negativo ou estranho vira nulo", () => {
    expect(parseUsdPerToken(undefined)).toBeNull();
    expect(parseUsdPerToken("-1")).toBeNull();
    expect(parseUsdPerToken("abc")).toBeNull();
  });
});

describe("estimateCostUsd", () => {
  const pricing = { promptUsd: 0.000001, completionUsd: 0.000004 };
  it("multiplica tokens pelo preço de cada lado", () => {
    expect(estimateCostUsd(1000, 100, pricing)).toBeCloseTo(0.001 + 0.0004);
  });
  it("sem preço conhecido não inventa custo", () => {
    expect(estimateCostUsd(1000, 100, null)).toBeNull();
    expect(estimateCostUsd(1000, 100, { promptUsd: null, completionUsd: 0.000004 })).toBeNull();
  });
  it("modelo grátis custa zero", () => {
    expect(estimateCostUsd(1000, 100, { promptUsd: 0, completionUsd: 0 })).toBe(0);
  });
});

describe("perMillion e estimateReplyCostUsd", () => {
  it("converte para US$ por milhão de tokens", () => {
    expect(perMillion(0.0000015)).toBeCloseTo(1.5);
  });
  it("estima uma resposta típica do agente", () => {
    const cost = estimateReplyCostUsd({ promptUsd: 0.000001, completionUsd: 0.000004 });
    expect(cost).not.toBeNull();
    expect(cost!).toBeGreaterThan(0);
  });
});

describe("formatUsd", () => {
  it("mostra centavos de dólar com mais casas quando o valor é pequeno", () => {
    expect(formatUsd(0)).toBe("US$ 0,00");
    expect(formatUsd(12.5)).toBe("US$ 12,50");
    expect(formatUsd(0.0012)).toBe("US$ 0,0012");
  });
});

describe("summarizeUsage", () => {
  const run = (over: Partial<UsageRun>): UsageRun => ({
    studio_id: "a",
    status: "respondeu",
    tools_used: [],
    input_tokens: 100,
    output_tokens: 10,
    cost_usd: 0.001,
    cost_estimated: false,
    ...over,
  });

  it("soma por estúdio e no total", () => {
    const { total, byStudio } = summarizeUsage([
      run({}),
      run({ tools_used: ["ver_horarios", "marcar_horario"] }),
      run({ studio_id: "b", status: "humano", cost_usd: 0.002 }),
      run({ studio_id: "b", status: "erro", input_tokens: null, output_tokens: null, cost_usd: null }),
    ]);
    expect(byStudio.get("a")).toMatchObject({ replies: 2, bookings: 1, handoffs: 0, inputTokens: 200 });
    expect(byStudio.get("a")!.costUsd).toBeCloseTo(0.002);
    expect(byStudio.get("b")).toMatchObject({ replies: 0, handoffs: 1, errors: 1 });
    expect(total.costUsd).toBeCloseTo(0.004);
    expect(total.inputTokens).toBe(300);
  });

  it("teste no simulador gasta mas não conta como atendimento nem como horário marcado", () => {
    const { total } = summarizeUsage([
      run({ status: "simulacao", tools_used: ["marcar_horario"], cost_usd: 0.01 }),
    ]);
    expect(total.replies).toBe(0);
    expect(total.bookings).toBe(0);
    expect(total.simulations).toBe(1);
    expect(total.costUsd).toBeCloseTo(0.01);
  });

  it("marca quando parte do custo é estimada", () => {
    const { total } = summarizeUsage([run({}), run({ cost_estimated: true })]);
    expect(total.hasEstimate).toBe(true);
  });
});
