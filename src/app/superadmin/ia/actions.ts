"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { checkPlatformAdmin } from "@/lib/data/platformAdmins";
import { getIntegration } from "@/lib/agent/integrations";
import { savePlatformAiSettings } from "@/lib/agent/data";

/**
 * Ações do módulo IA do superadmin (0030): a IA padrão do sistema e a cotação
 * do dólar. Server Action é endpoint público — cada uma confere de novo se
 * quem chama está em `platform_admins`.
 */

export type IaResult = { ok: true; message: string } | { ok: false; error: string };

const SEM_ACESSO = "Acesso restrito.";

async function isAdmin(): Promise<boolean> {
  return (await checkPlatformAdmin()).status === "ok";
}

function revalidate() {
  revalidatePath("/superadmin/ia", "layout");
  revalidatePath("/superadmin/agente", "layout");
}

const defaultSchema = z.object({
  integrationId: z.string().trim().regex(/^[0-9a-f-]{36}$/i, "Integração inválida"),
  model: z.string().trim().min(1, "Escolha o modelo").max(200),
});

export async function setDefaultModelAction(integrationId: string, model: string): Promise<IaResult> {
  if (!(await isAdmin())) return { ok: false, error: SEM_ACESSO };
  const parsed = defaultSchema.safeParse({ integrationId, model });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  try {
    const integration = await getIntegration(parsed.data.integrationId);
    if (!integration) return { ok: false, error: "Essa integração não existe mais." };
    const known = integration.models.find((m) => m.id === parsed.data.model && m.kind === "chat");
    if (!known) return { ok: false, error: "Esse modelo não está nesta integração. Atualize os modelos." };
    await savePlatformAiSettings({ integration_id: integration.id, model: known.id });
  } catch (cause) {
    console.error("[superadmin/ia]", cause);
    return { ok: false, error: "Não foi possível salvar. Rode a migração 0030 se ainda não rodou." };
  }
  revalidate();
  return { ok: true, message: `Padrão do sistema: ${parsed.data.model}` };
}

const rateSchema = z.number().min(0.5, "Cotação fora do normal").max(50, "Cotação fora do normal");

export async function saveUsdRateAction(rate: number): Promise<IaResult> {
  if (!(await isAdmin())) return { ok: false, error: SEM_ACESSO };
  const parsed = rateSchema.safeParse(rate);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Cotação inválida" };
  try {
    await savePlatformAiSettings({ usd_brl: Math.round(parsed.data * 10000) / 10000 });
  } catch (cause) {
    console.error("[superadmin/ia]", cause);
    return { ok: false, error: "Não foi possível salvar. Rode a migração 0030 se ainda não rodou." };
  }
  revalidate();
  return { ok: true, message: "Cotação salva." };
}
