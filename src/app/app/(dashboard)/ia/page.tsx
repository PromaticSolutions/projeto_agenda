import Link from "next/link";
import { AlertCircle, MessageCircle } from "lucide-react";
import { getMyStudio } from "@/lib/data/studios";
import { getWhatsAppConnection } from "@/lib/data/whatsapp";
import { getAgentConfig, isAgentSchemaReady, resolveLlmConfig } from "@/lib/agent/data";
import { AgentSettingsForm } from "@/components/app/agent-settings-form";
import { Button } from "@/components/ui/button";
import { formatPhoneDisplay } from "@/lib/format";

export const metadata = { title: "Configuração IA — Timely" };

export default async function AgentSettingsPage() {
  const studio = await getMyStudio();
  if (!studio) return null;

  const ready = await isAgentSchemaReady();
  const [agent, connection] = await Promise.all([
    ready ? getAgentConfig(studio.id) : null,
    getWhatsAppConnection(studio.id),
  ]);
  // Chave e modelo são da Promatic; aqui só importa SE já estão escolhidos.
  const aiReady = agent ? (await resolveLlmConfig(agent).catch(() => null)) !== null : false;

  return (
    <div className="flex flex-col gap-6">
      <header className="space-y-1 border-b border-border pb-5">
        <h1 className="text-xl font-semibold text-foreground">Configuração IA</h1>
        <p className="text-sm text-muted-foreground">
          Uma atendente que responde as clientes no WhatsApp do salão, olha a sua agenda e marca o
          horário.
        </p>
      </header>

      {!ready ? (
        <div className="panel flex items-start gap-3 border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p className="text-muted-foreground">
            O atendimento por IA ainda não está disponível neste ambiente.
          </p>
        </div>
      ) : (
        <>
          {/* Ela fala pelo número do salão: sem WhatsApp conectado, nada sai,
              e a dona precisa saber disso antes de ligar e ficar esperando. */}
          {connection.status === "conectado" ? (
            <div className="panel flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-start gap-3 text-sm">
                <MessageCircle className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                <p className="text-muted-foreground">
                  Ela atende pelo WhatsApp do salão
                  {connection.connected_phone
                    ? `, no número ${formatPhoneDisplay(connection.connected_phone)}`
                    : ""}
                  .
                </p>
              </div>
              <Button variant="outline" size="sm" render={<Link href="/app/whatsapp" />}>
                Ver conexão
              </Button>
            </div>
          ) : (
            <div className="panel flex flex-wrap items-center justify-between gap-3 border-amber-500/30 bg-amber-500/5 p-4">
              <div className="flex items-start gap-3 text-sm">
                <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
                <div className="space-y-0.5">
                  <p className="font-medium text-foreground">WhatsApp não conectado</p>
                  <p className="text-muted-foreground">
                    A configuração fica salva, mas ela só começa a responder depois que o WhatsApp
                    do salão estiver conectado.
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" render={<Link href="/app/whatsapp" />}>
                Conectar WhatsApp
              </Button>
            </div>
          )}

          <AgentSettingsForm
            enabled={agent?.enabled ?? false}
            aiReady={aiReady}
            assistantName={agent?.assistant_name ?? ""}
            tone={agent?.tone ?? "acolhedor"}
            instructions={agent?.instructions ?? ""}
            canBook={agent?.can_book ?? true}
            handoffHours={agent?.handoff_hours ?? 6}
          />
        </>
      )}
    </div>
  );
}
