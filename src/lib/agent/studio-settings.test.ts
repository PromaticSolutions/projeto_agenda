import { describe, expect, it } from "vitest";
import {
  AGENT_HANDOFF_OPTIONS,
  handoffOptionsFor,
  studioAgentSettingsSchema,
} from "@/lib/agent/studio-settings";

const valid = {
  assistantName: "  Bia  ",
  tone: "acolhedor",
  instructions: "  Aceitamos Pix.  ",
  canBook: true,
  handoffHours: 6,
};

describe("studioAgentSettingsSchema", () => {
  it("aceita a configuração do salão e apara os textos", () => {
    const parsed = studioAgentSettingsSchema.parse(valid);
    expect(parsed.assistantName).toBe("Bia");
    expect(parsed.instructions).toBe("Aceitamos Pix.");
  });

  it("nome e instruções vazios viram nulo (volta ao padrão)", () => {
    const parsed = studioAgentSettingsSchema.parse({ ...valid, assistantName: "   ", instructions: "" });
    expect(parsed.assistantName).toBeNull();
    expect(parsed.instructions).toBeNull();
  });

  it("recusa tom que não existe", () => {
    expect(studioAgentSettingsSchema.safeParse({ ...valid, tone: "grosso" }).success).toBe(false);
  });

  it("aceita a pausa na faixa do banco (1 a 168 horas)", () => {
    for (const hours of AGENT_HANDOFF_OPTIONS.map((o) => o.hours)) {
      expect(studioAgentSettingsSchema.safeParse({ ...valid, handoffHours: hours }).success).toBe(true);
    }
    expect(studioAgentSettingsSchema.safeParse({ ...valid, handoffHours: 3 }).success).toBe(true);
    expect(studioAgentSettingsSchema.safeParse({ ...valid, handoffHours: 0 }).success).toBe(false);
    expect(studioAgentSettingsSchema.safeParse({ ...valid, handoffHours: 169 }).success).toBe(false);
  });

  it("mostra na lista a pausa salva que não é uma das opções", () => {
    expect(handoffOptionsFor(6)).toHaveLength(AGENT_HANDOFF_OPTIONS.length);
    const options = handoffOptionsFor(3);
    expect(options.map((o) => o.hours)).toEqual([1, 2, 3, 4, 6, 12, 24, 48]);
  });

  it("não deixa o salão mexer no que é da Promatic", () => {
    const parsed = studioAgentSettingsSchema.parse({ ...valid, maxRepliesPerDay: 99999, model: "x" });
    expect(parsed).not.toHaveProperty("maxRepliesPerDay");
    expect(parsed).not.toHaveProperty("model");
  });

  it("limita o tamanho do nome e das instruções", () => {
    expect(studioAgentSettingsSchema.safeParse({ ...valid, assistantName: "a".repeat(61) }).success).toBe(false);
    expect(studioAgentSettingsSchema.safeParse({ ...valid, instructions: "a".repeat(4001) }).success).toBe(false);
  });
});
