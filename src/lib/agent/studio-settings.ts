import { z } from "zod";
import type { AgentTone } from "@/lib/supabase/types";

/**
 * O que a DONA DO SALÃO configura no agente de IA (tela /app/ia).
 *
 * A divisão é deliberada: comportamento é do salão (ligar, nome, tom,
 * instruções, se marca, pausa); a parte técnica é da Promatic e fica no
 * superadmin (qual IA, modelo, chave, teto de respostas por dia). O schema só
 * conhece os campos do salão — qualquer outro que chegue numa chamada direta à
 * Server Action é descartado, não gravado.
 */

/** As pausas oferecidas na tela, em horas. O banco aceita 1..168. */
export const AGENT_HANDOFF_OPTIONS = [
  { hours: 1, label: "1 hora" },
  { hours: 2, label: "2 horas" },
  { hours: 4, label: "4 horas" },
  { hours: 6, label: "6 horas" },
  { hours: 12, label: "12 horas" },
  { hours: 24, label: "1 dia" },
  { hours: 48, label: "2 dias" },
] as const;

const HANDOFF_HOURS = AGENT_HANDOFF_OPTIONS.map((o) => o.hours) as number[];

/** Uma frase de exemplo por tom, para a dona ouvir a diferença antes de escolher. */
export const AGENT_TONE_EXAMPLES: Record<AgentTone, string> = {
  acolhedor: "Oi, Ana! Que bom falar com você 😊 Tenho amanhã às 14h ou às 16h, qual fica melhor?",
  profissional: "Olá, Ana. Para amanhã temos horários às 14h e às 16h. Qual prefere?",
  descontraido: "Oiii Ana! Bora marcar? 💅 Amanhã tenho 14h ou 16h, me fala qual!",
};

const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .transform((v) => v || null);

export const studioAgentSettingsSchema = z.object({
  assistantName: optionalText(60, "O nome pode ter até 60 caracteres"),
  tone: z.enum(["acolhedor", "profissional", "descontraido"], { message: "Escolha o jeito de falar" }),
  instructions: optionalText(4000, "As instruções podem ter até 4.000 caracteres"),
  canBook: z.boolean(),
  /* A faixa do banco, não só a lista da tela: o superadmin grava qualquer
     valor de 1 a 168, e a dona tem de conseguir salvar o resto da tela sem
     ser obrigada a trocar uma pausa de 3 horas que ela nem escolheu. */
  handoffHours: z.number().int().min(1, "Escolha o tempo de pausa").max(168, "A pausa vai até 7 dias"),
});

/** As opções da tela, mais o valor salvo quando ele não está na lista. */
export function handoffOptionsFor(current: number): { hours: number; label: string }[] {
  if (HANDOFF_HOURS.includes(current)) return [...AGENT_HANDOFF_OPTIONS];
  return [...AGENT_HANDOFF_OPTIONS, { hours: current, label: `${current} horas` }].sort(
    (a, b) => a.hours - b.hours
  );
}

export type StudioAgentSettingsInput = z.input<typeof studioAgentSettingsSchema>;
export type StudioAgentSettings = z.output<typeof studioAgentSettingsSchema>;
