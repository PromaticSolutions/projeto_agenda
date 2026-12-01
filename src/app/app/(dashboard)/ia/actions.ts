"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyStudio } from "@/lib/data/studios";
import { getAgentConfig, resolveLlmConfig, saveAgentConfig } from "@/lib/agent/data";
import { simulateAgent } from "@/lib/agent/agent";
import { LlmError } from "@/lib/agent/llm";
import {
  studioAgentSettingsSchema,
  type StudioAgentSettingsInput,
} from "@/lib/agent/studio-settings";

/**
 * Ações da tela "Configuração IA" do salão.
 *
 * O estúdio vem SEMPRE da sessão (`getMyStudio`), nunca de um parâmetro: Server
 * Action é endpoint público, e aceitar um `studioId` de fora deixaria uma dona
 * mexer no agente de outro salão. As tabelas do agente não têm policy de RLS,
 * então a escrita é pela service_role — esta conferência é a única porta.
 */

export type AgentActionResult = { ok: true; message: string } | { ok: false; error: string };

const SEM_ESTUDIO = "Estúdio não encontrado. Entre de novo.";

function friendly(cause: unknown): string {
  if (cause instanceof LlmError) return cause.message;
  console.error("[app/ia]", cause);
  return "Não foi possível concluir. Tente de novo.";
}

export async function saveMyAgentSettingsAction(input: StudioAgentSettingsInput): Promise<AgentActionResult> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };

  const parsed = studioAgentSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };
  const v = parsed.data;

  try {
    // Só os campos do salão: integração, modelo e teto diário ficam como estão.
    await saveAgentConfig(studio.id, {
      assistant_name: v.assistantName,
      tone: v.tone,
      instructions: v.instructions,
      can_book: v.canBook,
      handoff_hours: v.handoffHours,
    });
  } catch (cause) {
    return { ok: false, error: friendly(cause) };
  }
  revalidatePath("/app/ia");
  return { ok: true, message: "Configuração salva." };
}

export async function toggleMyAgentAction(enabled: boolean): Promise<AgentActionResult> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };

  try {
    if (enabled) {
      // Ligar sem a IA liberada pela Promatic faria o salão achar que está
      // atendendo enquanto as mensagens ficam sem resposta.
      const current = await getAgentConfig(studio.id);
      if (!current || !(await resolveLlmConfig(current))) {
        return {
          ok: false,
          error: "A IA ainda não foi liberada para o seu salão. Fale com o suporte para ativar.",
        };
      }
    }
    await saveAgentConfig(studio.id, { enabled });
  } catch (cause) {
    return { ok: false, error: friendly(cause) };
  }
  revalidatePath("/app/ia");
  return { ok: true, message: enabled ? "Atendente ligada." : "Atendente desligada." };
}

const historySchema = z
  .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().trim().min(1).max(2000) }))
  .min(1)
  .max(30);

export type MySimulationResult =
  | { ok: true; reply: string; toolsUsed: string[]; handoff: string | null; seconds: number }
  | { ok: false; error: string };

/** Conversa de teste com a configuração SALVA. Nada sai pelo WhatsApp, nada é marcado. */
export async function simulateMyAgentAction(
  history: { role: "user" | "assistant"; content: string }[]
): Promise<MySimulationResult> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };

  const parsed = historySchema.safeParse(history);
  if (!parsed.success) return { ok: false, error: "Conversa inválida" };

  try {
    const current = await getAgentConfig(studio.id);
    if (!current || !(await resolveLlmConfig(current))) {
      return { ok: false, error: "A IA ainda não foi liberada para o seu salão. Fale com o suporte para ativar." };
    }
    const result = await simulateAgent(studio.id, parsed.data);
    return {
      ok: true,
      reply: result.refused ? "(a IA não quis responder)" : result.text || "(a IA não gerou resposta)",
      toolsUsed: result.toolsUsed,
      handoff: result.handoff?.reason ?? null,
      seconds: Math.round(result.durationMs / 100) / 10,
    };
  } catch (cause) {
    return { ok: false, error: friendly(cause) };
  }
}
