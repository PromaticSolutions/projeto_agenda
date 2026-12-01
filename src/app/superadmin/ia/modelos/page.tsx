import { Sparkles } from "lucide-react";
import { getPlatformAiSettings } from "@/lib/agent/data";
import { isIntegrationsSchemaReady, listIntegrations } from "@/lib/agent/integrations";
import { AiModuleTabs } from "@/components/superadmin/ai-module-tabs";
import { ModelsCatalog } from "@/components/superadmin/models-catalog";
import { MigrationNotice } from "@/components/superadmin/migration-notice";

export const metadata = { title: "Modelos de IA — Timely Admin" };

/** Os modelos de cada chave, com preço, e qual é o padrão do sistema. */
export default async function SuperAdminModelsPage() {
  const ready = await isIntegrationsSchemaReady();
  const [integrations, settings] = ready ? await Promise.all([listIntegrations(), getPlatformAiSettings()]) : [[], null];

  const initial =
    (settings?.integration_id && integrations.find((i) => i.id === settings.integration_id)?.id) ||
    integrations.find((i) => i.provider === "openrouter")?.id ||
    integrations[0]?.id ||
    "";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <Sparkles className="size-5 text-primary" aria-hidden /> IA
        </h1>
        <p className="text-sm text-muted-foreground">
          Compare preço e capacidade e escolha a IA padrão do sistema. Todo salão sem IA própria usa
          a padrão; para dar outra a um salão, vá em Salões.
        </p>
      </header>
      <AiModuleTabs active="modelos" />

      {!ready ? (
        <MigrationNotice migration="0027_ai_integrations.sql" feature="As integrações de IA" />
      ) : (
        <>
          {!settings && <MigrationNotice migration="0030_ai_costs.sql" feature="A IA padrão do sistema" />}
          <ModelsCatalog
            integrations={integrations.map((i) => ({
              id: i.id,
              name: i.name,
              provider: i.provider,
              updatedAt: i.models_updated_at,
              models: i.models,
            }))}
            initialIntegrationId={initial}
            current={{ integrationId: settings?.integration_id ?? null, model: settings?.model ?? null }}
            usdBrl={Number(settings?.usd_brl ?? 5.5)}
          />
        </>
      )}
    </div>
  );
}
