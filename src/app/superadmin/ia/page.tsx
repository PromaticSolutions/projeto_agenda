import Link from "next/link";
import { ChevronRight, Sparkles } from "lucide-react";
import { createServiceRoleSupabaseClient } from "@/lib/supabase/service";
import {
  agentAiSource,
  getPlatformAiSettings,
  isAgentSchemaReady,
  listAgentConfigs,
  listUsageRuns,
} from "@/lib/agent/data";
import {
  getProviderAccount,
  isIntegrationsSchemaReady,
  listIntegrations,
  type ProviderAccount,
} from "@/lib/agent/integrations";
import { emptyUsage, estimateReplyCostUsd, formatBrl, formatUsd, perMillion, summarizeUsage } from "@/lib/agent/cost";
import { usagePeriod } from "@/lib/agent/usage-period";
import { AiModuleTabs } from "@/components/superadmin/ai-module-tabs";
import { UsdRateForm } from "@/components/superadmin/usd-rate-form";
import { MigrationNotice } from "@/components/superadmin/migration-notice";
import { cn } from "@/lib/utils";

export const metadata = { title: "IA — Timely Admin" };

interface PageProps {
  searchParams: Promise<{ periodo?: string }>;
}

function tokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}M`;
  if (n >= 1000) return `${(n / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
  return String(n);
}

/**
 * Visão geral da IA: quanto a plataforma está gastando, com quem, e o que a
 * IA fez por esse dinheiro (respostas, horários marcados, conversas passadas
 * para a equipe). O custo é o que o provedor cobrou; quando ele não informa,
 * sai do preço do modelo e a tela diz que é estimativa.
 */
export default async function SuperAdminAiOverviewPage({ searchParams }: PageProps) {
  const { periodo } = await searchParams;
  const period = usagePeriod(periodo);

  const [agentReady, integrationsReady] = await Promise.all([isAgentSchemaReady(), isIntegrationsSchemaReady()]);
  const ready = agentReady && integrationsReady;

  const supabase = createServiceRoleSupabaseClient();
  const [studiosResult, settings, integrations, configs, runs] = await Promise.all([
    supabase.from("studios").select("id, name, slug").order("name"),
    ready ? getPlatformAiSettings() : null,
    ready ? listIntegrations() : [],
    ready ? listAgentConfigs() : new Map(),
    ready ? listUsageRuns(period.from, period.to) : [],
  ]);
  if (studiosResult.error) throw studiosResult.error;
  const studios = studiosResult.data ?? [];

  const usdBrl = Number(settings?.usd_brl ?? 5.5);
  const integrationById = new Map(integrations.map((i) => [i.id, i]));
  const defaultIntegration = settings?.integration_id ? integrationById.get(settings.integration_id) : undefined;
  const defaultModel = defaultIntegration?.models.find((m) => m.id === settings?.model);

  // Saldo das contas que informam (OpenRouter). Uma conta fora do ar não
  // derruba a página: aparece como "não respondeu".
  const accounts: { name: string; account: ProviderAccount | null }[] = await Promise.all(
    integrations
      .filter((i) => i.provider === "openrouter")
      .map(async (i) => ({ name: i.name, account: await getProviderAccount(i).catch(() => null) }))
  );

  const { total, byStudio } = summarizeUsage(runs);
  const rows = studios
    .map((studio) => {
      const config = configs.get(studio.id) ?? null;
      return { studio, config, usage: byStudio.get(studio.id) ?? emptyUsage() };
    })
    // Só quem tem IA configurada ou gastou algo: os demais são ruído aqui.
    .filter((r) => r.config || r.usage.costUsd > 0 || r.usage.replies > 0 || r.usage.simulations > 0)
    .sort((a, b) => b.usage.costUsd - a.usage.costUsd || a.studio.name.localeCompare(b.studio.name));
  const enabledCount = [...configs.values()].filter((c) => c.enabled).length;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
          <Sparkles className="size-5 text-primary" aria-hidden /> IA
        </h1>
        <p className="text-sm text-muted-foreground">
          Quanto a IA custa, com quais salões, e o que ela fez por esse valor.
        </p>
      </header>
      <AiModuleTabs active="geral" />

      {!agentReady && <MigrationNotice migration="0026_ai_agent.sql" feature="O agente de IA" />}
      {agentReady && !integrationsReady && (
        <MigrationNotice migration="0027_ai_integrations.sql" feature="As integrações de IA" />
      )}
      {ready && !settings && <MigrationNotice migration="0030_ai_costs.sql" feature="O custo da IA" />}

      {ready && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-1 rounded-lg border border-border p-0.5 text-sm">
              {(["mes", "anterior"] as const).map((key) => (
                <Link
                  key={key}
                  href={key === "mes" ? "/superadmin/ia" : "/superadmin/ia?periodo=anterior"}
                  className={cn(
                    "rounded-md px-3 py-1",
                    period.key === key ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {key === "mes" ? "Este mês" : "Mês passado"}
                </Link>
              ))}
            </div>
            <UsdRateForm rate={usdBrl} />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <section className="panel flex flex-col gap-1 p-4">
              <p className="text-xs text-muted-foreground">Gasto em {period.label}</p>
              <p className="text-2xl font-semibold tabular-nums text-foreground">{formatUsd(total.costUsd)}</p>
              <p className="text-sm tabular-nums text-muted-foreground">{formatBrl(total.costUsd * usdBrl)}</p>
              {total.hasEstimate && (
                <p className="text-xs text-muted-foreground">Parte estimada pelo preço do modelo.</p>
              )}
            </section>

            <section className="panel flex flex-col gap-1 p-4">
              <p className="text-xs text-muted-foreground">O que a IA fez</p>
              <p className="text-2xl font-semibold tabular-nums text-foreground">{total.replies}</p>
              <p className="text-sm text-muted-foreground">
                respostas · {total.bookings} {total.bookings === 1 ? "horário marcado" : "horários marcados"} ·{" "}
                {total.handoffs} para a equipe
              </p>
              {total.replies > 0 && (
                <p className="text-xs text-muted-foreground">
                  {formatUsd(total.costUsd / Math.max(1, total.replies + total.handoffs))} por atendimento
                </p>
              )}
            </section>

            <section className="panel flex flex-col gap-1 p-4">
              <p className="text-xs text-muted-foreground">IA padrão do sistema</p>
              {settings?.model && defaultIntegration ? (
                <>
                  <p className="truncate font-medium text-foreground" title={settings.model}>
                    {defaultModel?.name ?? settings.model}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {defaultModel?.free
                      ? "grátis"
                      : defaultModel?.promptUsd != null && defaultModel.completionUsd != null
                        ? `${formatUsd(perMillion(defaultModel.promptUsd))} / ${formatUsd(perMillion(defaultModel.completionUsd))} por 1M`
                        : "preço não informado"}
                  </p>
                  {estimateReplyCostUsd(defaultModel ?? null) != null && !defaultModel?.free && (
                    <p className="text-xs text-muted-foreground">
                      ~{formatUsd(estimateReplyCostUsd(defaultModel ?? null)!)} por resposta
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-amber-700">Não definida — salões sem IA própria ficam sem atendimento.</p>
              )}
              <Link href="/superadmin/ia/modelos" className="mt-auto pt-1 text-xs font-medium text-primary hover:underline">
                Ver modelos e trocar
              </Link>
            </section>

            <section className="panel flex flex-col gap-1 p-4">
              <p className="text-xs text-muted-foreground">Conta OpenRouter</p>
              {accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma chave da OpenRouter cadastrada.</p>
              ) : (
                accounts.map(({ name, account }) => (
                  <div key={name} className="text-sm">
                    {accounts.length > 1 && <p className="text-xs font-medium text-foreground">{name}</p>}
                    {account ? (
                      <>
                        <p className="text-2xl font-semibold tabular-nums text-foreground">
                          {account.creditsUsd != null && account.usedUsd != null
                            ? formatUsd(Math.max(0, account.creditsUsd - account.usedUsd))
                            : "—"}
                        </p>
                        <p className="text-muted-foreground">
                          de saldo · {formatUsd(account.usedThisMonthUsd ?? 0)} gastos no mês
                        </p>
                        {account.freeTier && (
                          <p className="text-xs text-amber-700">
                            Plano grátis: só modelos “:free”, com limite diário de pedidos.
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-muted-foreground">Não respondeu agora.</p>
                    )}
                  </div>
                ))
              )}
            </section>
          </div>

          <section className="flex flex-col gap-3">
            <div>
              <h2 className="text-sm font-medium text-foreground">Por salão — {period.label}</h2>
              <p className="text-xs text-muted-foreground">
                {enabledCount} de {studios.length} salões com a IA ligada. Testes no simulador entram no custo,
                não nos atendimentos.
              </p>
            </div>
            {rows.length === 0 ? (
              <p className="panel border-dashed p-8 text-center text-sm text-muted-foreground">
                Nenhum salão usou a IA neste período.
              </p>
            ) : (
              <div className="panel overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[60rem] text-left text-sm">
                    <thead>
                      <tr className="border-b border-border text-xs text-muted-foreground">
                        <th className="px-4 py-2.5 font-medium">Salão</th>
                        <th className="px-4 py-2.5 font-medium">IA</th>
                        <th className="px-4 py-2.5 text-right font-medium">Respostas</th>
                        <th className="px-4 py-2.5 text-right font-medium">Marcou</th>
                        <th className="px-4 py-2.5 text-right font-medium">Equipe</th>
                        <th className="px-4 py-2.5 text-right font-medium">Erros</th>
                        <th className="px-4 py-2.5 text-right font-medium">Tokens</th>
                        <th className="px-4 py-2.5 text-right font-medium">Custo</th>
                        <th className="px-4 py-2.5" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {rows.map(({ studio, config, usage }) => {
                        const source = agentAiSource(config);
                        const href = `/superadmin/agente/${studio.id}`;
                        return (
                          <tr key={studio.id} className="transition-colors hover:bg-muted/50">
                            <td className="px-4 py-2.5">
                              <Link href={href} className="block">
                                <p className="font-medium text-foreground">{studio.name}</p>
                                <p className="text-xs text-muted-foreground">
                                  {config?.enabled ? "IA ligada" : "IA desligada"}
                                </p>
                              </Link>
                            </td>
                            <td className="px-4 py-2.5">
                              {source === "padrao" ? (
                                <span className="text-muted-foreground">Padrão</span>
                              ) : (
                                <>
                                  <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                                    Personalizada
                                  </span>
                                  <p className="mt-0.5 text-xs text-muted-foreground">{config?.model ?? "—"}</p>
                                </>
                              )}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{usage.replies}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{usage.bookings}</td>
                            <td className="px-4 py-2.5 text-right tabular-nums">{usage.handoffs}</td>
                            <td className={cn("px-4 py-2.5 text-right tabular-nums", usage.errors > 0 && "text-destructive")}>
                              {usage.errors}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                              {tokens(usage.inputTokens + usage.outputTokens)}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              <p className="text-foreground">{formatUsd(usage.costUsd)}</p>
                              <p className="text-xs text-muted-foreground">{formatBrl(usage.costUsd * usdBrl)}</p>
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              <Link
                                href={href}
                                title="Ver detalhes"
                                className="inline-flex rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                              >
                                <ChevronRight className="size-4" />
                                <span className="sr-only">Ver a IA de {studio.name}</span>
                              </Link>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
