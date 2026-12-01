"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { AgentSimulator } from "@/components/superadmin/agent-simulator";
import {
  saveMyAgentSettingsAction,
  simulateMyAgentAction,
  toggleMyAgentAction,
} from "@/app/app/(dashboard)/ia/actions";
import { AGENT_TONES } from "@/lib/agent/providers";
import { AGENT_TONE_EXAMPLES, handoffOptionsFor } from "@/lib/agent/studio-settings";
import { cn } from "@/lib/utils";
import type { AgentTone } from "@/lib/supabase/types";

const MAX_INSTRUCTIONS = 4000;

const SELECT_CLASS =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** O nome interno de cada ferramenta, dito como a dona entende. */
const TOOL_LABELS: Record<string, string> = {
  ver_horarios: "consultou a agenda",
  marcar_horario: "marcaria o horário",
  meus_agendamentos: "viu os horários da cliente",
  cancelar_horario: "cancelaria o horário",
  remarcar_horario: "remarcaria o horário",
  chamar_humano: "chamou a equipe",
};

export interface AgentSettingsFormProps {
  enabled: boolean;
  /** A Promatic já escolheu a IA e o modelo deste salão. Sem isso não liga. */
  aiReady: boolean;
  assistantName: string;
  tone: AgentTone;
  instructions: string;
  canBook: boolean;
  handoffHours: number;
}

export function AgentSettingsForm(props: AgentSettingsFormProps) {
  const [enabled, setEnabled] = useState(props.enabled);
  const [toggling, startToggle] = useTransition();

  const [assistantName, setAssistantName] = useState(props.assistantName);
  const [tone, setTone] = useState<AgentTone>(props.tone);
  const [instructions, setInstructions] = useState(props.instructions);
  const [canBook, setCanBook] = useState(props.canBook);
  const [handoffHours, setHandoffHours] = useState(props.handoffHours);
  const [saving, startSave] = useTransition();

  const handoffOptions = handoffOptionsFor(props.handoffHours);
  const displayName = assistantName.trim() || "a assistente virtual";

  function toggle(next: boolean) {
    // Otimista: volta atrás se o servidor recusar.
    setEnabled(next);
    startToggle(async () => {
      const result = await toggleMyAgentAction(next);
      if (result.ok) {
        toast.success(result.message);
      } else {
        setEnabled(!next);
        toast.error(result.error);
      }
    });
  }

  function save() {
    startSave(async () => {
      const result = await saveMyAgentSettingsAction({
        assistantName,
        tone,
        instructions,
        canBook,
        handoffHours,
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {/* --- Ligar --- */}
      <section className="panel flex items-start justify-between gap-4 p-5">
        <div className="space-y-1">
          <Label htmlFor="agent-enabled" className="text-base font-medium text-foreground">
            Atendimento automático
          </Label>
          <p className="text-sm text-muted-foreground">
            {enabled
              ? `Ligado: ${displayName} responde as clientes no WhatsApp do salão.`
              : "Desligado: ninguém responde automaticamente. As mensagens chegam normalmente em Conversas."}
          </p>
          {!props.aiReady && (
            <p className="text-sm text-amber-700">
              A IA ainda não foi liberada para o seu salão. Você já pode deixar tudo configurado; para
              ligar, fale com o suporte.
            </p>
          )}
        </div>
        <Switch
          id="agent-enabled"
          checked={enabled}
          onCheckedChange={toggle}
          disabled={toggling || (!props.aiReady && !enabled)}
        />
      </section>

      {/* --- Quem ela é --- */}
      <section className="panel flex flex-col gap-5 p-5">
        <div>
          <h2 className="font-medium text-foreground">Quem atende</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            O nome com que ela se apresenta e o jeito de falar com as clientes.
          </p>
        </div>

        <div className="flex max-w-sm flex-col gap-2">
          <Label htmlFor="assistant_name">Nome</Label>
          <Input
            id="assistant_name"
            value={assistantName}
            onChange={(e) => setAssistantName(e.target.value)}
            placeholder="Ex.: Bia"
            maxLength={60}
            className="h-9"
          />
          <p className="text-xs text-muted-foreground">
            Em branco, ela se apresenta como “a assistente virtual”.
          </p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium text-foreground">Jeito de falar</legend>
          <div className="grid gap-3 md:grid-cols-3">
            {(Object.keys(AGENT_TONES) as AgentTone[]).map((t) => (
              <label
                key={t}
                className={cn(
                  "flex cursor-pointer flex-col gap-2 rounded-lg border p-3 text-sm transition-colors",
                  tone === t ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"
                )}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="tone"
                    value={t}
                    checked={tone === t}
                    onChange={() => setTone(t)}
                    className="size-4 accent-[var(--primary)]"
                  />
                  <span className="font-medium text-foreground">{AGENT_TONES[t].label}</span>
                </span>
                <span className="text-muted-foreground">“{AGENT_TONE_EXAMPLES[t]}”</span>
              </label>
            ))}
          </div>
        </fieldset>
      </section>

      {/* --- O que ela pode fazer --- */}
      <section className="panel flex flex-col gap-5 p-5">
        <div>
          <h2 className="font-medium text-foreground">O que ela pode fazer</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Serviços, preços e horários livres ela lê direto do seu cadastro — não precisa repetir.
            Quem marca por ela entra sozinha em Clientes.
          </p>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-lg border border-border p-3">
          <div className="space-y-0.5 text-sm">
            <Label htmlFor="can_book" className="font-medium text-foreground">
              Marcar, remarcar e cancelar sozinha
            </Label>
            <p className="text-muted-foreground">
              {canBook
                ? "Ela confirma serviço, dia, horário e nome com a cliente e já deixa na agenda."
                : "Ela só tira dúvidas e manda o link para a cliente agendar sozinha."}
            </p>
          </div>
          <Switch id="can_book" checked={canBook} onCheckedChange={setCanBook} />
        </div>

        <div className="flex max-w-sm flex-col gap-2">
          <Label htmlFor="handoff_hours">Quando alguém da equipe responde</Label>
          <select
            id="handoff_hours"
            value={handoffHours}
            onChange={(e) => setHandoffHours(Number(e.target.value))}
            className={SELECT_CLASS}
          >
            {handoffOptions.map((o) => (
              <option key={o.hours} value={o.hours}>
                Ela fica quieta naquela conversa por {o.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            Assim as duas não respondem ao mesmo tempo. Vale para resposta pelo celular ou por Conversas.
          </p>
        </div>
      </section>

      {/* --- O que ela precisa saber --- */}
      <section className="panel flex flex-col gap-3 p-5">
        <div>
          <h2 className="font-medium text-foreground">O que ela precisa saber</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Tudo o que não está no cadastro. Ela nunca inventa: o que não souber, passa para a equipe.
          </p>
        </div>
        <Textarea
          id="instructions"
          aria-label="Instruções para a atendente"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          maxLength={MAX_INSTRUCTIONS}
          rows={7}
          placeholder={
            "Ex.:\n- Endereço: Rua das Flores, 123 — Centro.\n- Aceitamos Pix e cartão.\n- Não fazemos desconto.\n- Para alongamento, vir sem esmalte."
          }
        />
        <p className="self-end text-xs text-muted-foreground">
          {instructions.length}/{MAX_INSTRUCTIONS}
        </p>
      </section>

      <div>
        <Button type="button" onClick={save} disabled={saving}>
          {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Salvar configuração
        </Button>
      </div>

      {props.aiReady && (
        <AgentSimulator
          simulate={simulateMyAgentAction}
          title="Testar a conversa"
          description="Escreva como se fosse uma cliente. Usa a configuração salva e a sua agenda de verdade; nada sai pelo WhatsApp e nenhum horário é marcado. Salve antes de testar uma mudança."
          formatTool={(name) => TOOL_LABELS[name] ?? name}
        />
      )}
    </div>
  );
}
