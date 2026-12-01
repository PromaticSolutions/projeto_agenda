"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getMyStudio } from "@/lib/data/studios";
import { getWhatsAppConnection } from "@/lib/data/whatsapp";
import { uploadStudioImage } from "@/lib/data/storage";
import { cancelCampaign, createCampaign } from "@/lib/data/campaigns";

/**
 * Ações de Campanhas. O estúdio vem SEMPRE da sessão: Server Action é
 * endpoint público, e a fila é escrita pela service_role.
 */

const SEM_ESTUDIO = "Estúdio não encontrado. Entre de novo.";

export type CampaignImageResult = { ok: true; url: string } | { ok: false; error: string };

export async function uploadCampaignImageAction(formData: FormData): Promise<CampaignImageResult> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };
  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "Nenhuma foto recebida." };
  return uploadStudioImage(studio.id, "campanha", file);
}

const createSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome para a campanha").max(80, "Nome com até 80 caracteres"),
  message: z.string().trim().min(5, "Escreva a mensagem").max(1500, "Mensagem com até 1.500 caracteres"),
  imageUrl: z.string().url().nullable(),
  audience: z.enum(["todas", "selecionadas", "sumidas"]),
  audienceDays: z.number().int().min(1).max(3650).nullable(),
  clientIds: z.array(z.string().uuid()).min(1, "Escolha pelo menos uma cliente").max(5000),
});

export type CreateCampaignActionInput = z.input<typeof createSchema>;
export type CreateCampaignActionResult =
  | { ok: true; recipients: number; firstAt: string; lastAt: string }
  | { ok: false; error: string };

export async function createCampaignAction(input: CreateCampaignActionInput): Promise<CreateCampaignActionResult> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Dados inválidos" };

  // A foto tem de ser do bucket do próprio salão, não um link qualquer.
  if (parsed.data.imageUrl && !parsed.data.imageUrl.includes(`/studio-media/${studio.id}/`)) {
    return { ok: false, error: "Foto inválida. Envie a foto de novo." };
  }

  const connection = await getWhatsAppConnection(studio.id);
  if (connection.status !== "conectado") {
    return { ok: false, error: "Conecte o WhatsApp do salão antes de enviar uma campanha." };
  }

  try {
    const result = await createCampaign({ studio, ...parsed.data });
    if (!result.ok) return result;
    revalidatePath("/app/campanhas");
    return { ok: true, recipients: result.recipients, firstAt: result.firstAt, lastAt: result.lastAt };
  } catch (cause) {
    console.error("[campanhas] criar", cause);
    return { ok: false, error: "Não foi possível criar a campanha. Tente de novo." };
  }
}

export async function cancelCampaignAction(campaignId: string): Promise<{ ok: true; canceled: number } | { ok: false; error: string }> {
  const studio = await getMyStudio();
  if (!studio) return { ok: false, error: SEM_ESTUDIO };
  if (!z.string().uuid().safeParse(campaignId).success) return { ok: false, error: "Campanha inválida." };
  try {
    const canceled = await cancelCampaign(studio.id, campaignId);
    revalidatePath("/app/campanhas");
    return { ok: true, canceled };
  } catch (cause) {
    console.error("[campanhas] cancelar", cause);
    return { ok: false, error: "Não foi possível cancelar. Tente de novo." };
  }
}
