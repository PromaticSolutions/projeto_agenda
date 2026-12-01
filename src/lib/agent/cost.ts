import type { AgentRunStatus } from "@/lib/supabase/types";

/**
 * Contas de custo da IA (0030). Funções puras: a tela do superadmin e o
 * registro de cada resposta usam as mesmas, e regra de dinheiro tem teste.
 *
 * Tudo em DÓLAR, que é como os provedores cobram. Reais só na exibição, pela
 * cotação que o superadmin define (`platform_ai_settings.usd_brl`).
 */

export interface ModelPricing {
  /** US$ por token. Nulo = o provedor não informa. */
  promptUsd?: number | null;
  completionUsd?: number | null;
}

/** O preço como o OpenRouter manda ("0.0000015"), em número. */
export function parseUsdPerToken(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export function estimateCostUsd(
  inputTokens: number,
  outputTokens: number,
  pricing: ModelPricing | null | undefined
): number | null {
  if (!pricing || pricing.promptUsd == null || pricing.completionUsd == null) return null;
  return inputTokens * pricing.promptUsd + outputTokens * pricing.completionUsd;
}

export function perMillion(usdPerToken: number): number {
  return usdPerToken * 1_000_000;
}

/**
 * Uma resposta típica do agente: as instruções, os serviços, o histórico e as
 * ferramentas vão inteiros a cada volta, e marcar costuma levar duas voltas.
 * É uma ordem de grandeza para comparar modelos, não uma promessa.
 */
export const TYPICAL_REPLY_TOKENS = { input: 8_000, output: 300 } as const;

export function estimateReplyCostUsd(pricing: ModelPricing | null | undefined): number | null {
  return estimateCostUsd(TYPICAL_REPLY_TOKENS.input, TYPICAL_REPLY_TOKENS.output, pricing);
}

function money(prefix: string, value: number): string {
  // Abaixo de um centavo, duas casas mostrariam "0,00" para algo que custa.
  const digits = value > 0 && value < 0.01 ? 4 : 2;
  return `${prefix} ${value.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatUsd(value: number): string {
  return money("US$", value);
}

export function formatBrl(value: number): string {
  return money("R$", value);
}

// --- Relatório de uso --------------------------------------------------------

export interface UsageRun {
  studio_id: string;
  status: AgentRunStatus;
  tools_used: string[];
  input_tokens: number | null;
  output_tokens: number | null;
  cost_usd: number | null;
  cost_estimated: boolean;
}

export interface UsageSummary {
  /** Clientes respondidas de fato pelo WhatsApp. */
  replies: number;
  /** Horários marcados pela IA (só atendimento real, não teste). */
  bookings: number;
  handoffs: number;
  errors: number;
  simulations: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  /** Parte do custo saiu do preço do modelo, não do provedor. */
  hasEstimate: boolean;
}

export function emptyUsage(): UsageSummary {
  return {
    replies: 0,
    bookings: 0,
    handoffs: 0,
    errors: 0,
    simulations: 0,
    inputTokens: 0,
    outputTokens: 0,
    costUsd: 0,
    hasEstimate: false,
  };
}

function add(summary: UsageSummary, run: UsageRun): void {
  const real = run.status !== "simulacao";
  if (run.status === "respondeu") summary.replies++;
  if (run.status === "humano") summary.handoffs++;
  if (run.status === "erro") summary.errors++;
  if (run.status === "simulacao") summary.simulations++;
  if (real) summary.bookings += run.tools_used.filter((t) => t === "marcar_horario").length;
  summary.inputTokens += run.input_tokens ?? 0;
  summary.outputTokens += run.output_tokens ?? 0;
  // Teste também gasta: entra no custo, mesmo fora dos atendimentos.
  summary.costUsd += Number(run.cost_usd ?? 0);
  if (run.cost_usd != null && run.cost_estimated) summary.hasEstimate = true;
}

export function summarizeUsage(runs: UsageRun[]): { total: UsageSummary; byStudio: Map<string, UsageSummary> } {
  const total = emptyUsage();
  const byStudio = new Map<string, UsageSummary>();
  for (const run of runs) {
    add(total, run);
    let studio = byStudio.get(run.studio_id);
    if (!studio) {
      studio = emptyUsage();
      byStudio.set(run.studio_id, studio);
    }
    add(studio, run);
  }
  return { total, byStudio };
}
