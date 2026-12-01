"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Loader2, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { setDefaultModelAction } from "@/app/superadmin/ia/actions";
import { refreshIntegrationModelsAction } from "@/app/superadmin/integracoes/actions";
import { AGENT_PROVIDERS } from "@/lib/agent/providers";
import { estimateReplyCostUsd, formatBrl, formatUsd, perMillion, TYPICAL_REPLY_TOKENS } from "@/lib/agent/cost";
import { cn } from "@/lib/utils";
import type { AgentProvider, IntegrationModel } from "@/lib/supabase/types";

export interface CatalogIntegration {
  id: string;
  name: string;
  provider: AgentProvider;
  updatedAt: string | null;
  models: IntegrationModel[];
}

type Sort = "preco" | "nome" | "contexto";

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function hasPrice(m: IntegrationModel): boolean {
  return m.promptUsd != null && m.completionUsd != null;
}

function formatContext(tokens: number | null | undefined): string {
  if (!tokens) return "—";
  return tokens >= 1_000_000 ? `${(tokens / 1_000_000).toLocaleString("pt-BR")}M` : `${Math.round(tokens / 1000)}k`;
}

/**
 * O catálogo de modelos de uma integração, com preço, para escolher a IA
 * padrão do sistema. A ordem padrão é do mais barato para o mais caro — a
 * pergunta que esta tela responde é "quanto vai custar".
 */
export function ModelsCatalog({
  integrations,
  initialIntegrationId,
  current,
  usdBrl,
}: {
  integrations: CatalogIntegration[];
  initialIntegrationId: string;
  current: { integrationId: string | null; model: string | null };
  usdBrl: number;
}) {
  const router = useRouter();
  const [integrationId, setIntegrationId] = useState(initialIntegrationId);
  const [query, setQuery] = useState("");
  const [onlyFree, setOnlyFree] = useState(false);
  const [sort, setSort] = useState<Sort>("preco");
  const [pendingModel, setPendingModel] = useState<string | null>(null);
  const [refreshing, startRefresh] = useTransition();
  const [, startSave] = useTransition();

  const integration = integrations.find((i) => i.id === integrationId) ?? integrations[0];
  const chat = useMemo(() => integration?.models.filter((m) => m.kind === "chat") ?? [], [integration]);
  const pricesLoaded = chat.some(hasPrice);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = chat.filter(
      (m) => (!onlyFree || m.free) && (!q || m.id.toLowerCase().includes(q) || m.name.toLowerCase().includes(q))
    );
    return list.sort((a, b) => {
      if (sort === "nome") return a.name.localeCompare(b.name);
      if (sort === "contexto") return (b.contextLength ?? 0) - (a.contextLength ?? 0);
      // Sem preço vai para o fim: não dá para dizer que é barato.
      const ca = estimateReplyCostUsd(a) ?? Number.POSITIVE_INFINITY;
      const cb = estimateReplyCostUsd(b) ?? Number.POSITIVE_INFINITY;
      return ca - cb || a.name.localeCompare(b.name);
    });
  }, [chat, query, onlyFree, sort]);

  function refresh() {
    if (!integration) return;
    startRefresh(async () => {
      const result = await refreshIntegrationModelsAction(integration.id);
      if (result.ok) {
        toast.success(`Modelos e preços atualizados — ${result.message}`);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  function makeDefault(model: string) {
    if (!integration) return;
    setPendingModel(model);
    startSave(async () => {
      const result = await setDefaultModelAction(integration.id, model);
      setPendingModel(null);
      if (result.ok) {
        toast.success(result.message);
        router.refresh();
      } else {
        toast.error(result.error);
      }
    });
  }

  if (!integration) {
    return (
      <p className="panel border-dashed p-8 text-center text-sm text-muted-foreground">
        Nenhuma chave cadastrada. Cadastre a da OpenRouter na aba Chaves para ver os modelos e preços.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        {integrations.length > 1 && (
          <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
            Chave
            <select value={integration.id} onChange={(e) => setIntegrationId(e.target.value)} className={SELECT_CLASS}>
              {integrations.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} — {AGENT_PROVIDERS[i.provider].label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar modelo (ex.: gemini, claude, llama)"
            aria-label="Buscar modelo"
            className="h-9 pl-8"
          />
        </div>
        <label className="flex flex-col gap-1.5 text-xs text-muted-foreground">
          Ordenar
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={SELECT_CLASS}>
            <option value="preco">Mais barato primeiro</option>
            <option value="nome">Nome</option>
            <option value="contexto">Maior contexto</option>
          </select>
        </label>
        <label className="flex h-9 items-center gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            checked={onlyFree}
            onChange={(e) => setOnlyFree(e.target.checked)}
            className="size-4 accent-[var(--primary)]"
          />
          Só grátis
        </label>
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={refresh} disabled={refreshing}>
          {refreshing ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Atualizar preços
        </Button>
      </div>

      {!pricesLoaded && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-4 py-3 text-sm text-foreground">
          Os preços desta chave ainda não foram carregados. Clique em <strong>Atualizar preços</strong>
          {integration.provider === "openrouter"
            ? " — a OpenRouter informa o preço de cada modelo."
            : `. ${AGENT_PROVIDERS[integration.provider].label} não informa preço pela API; o custo vai aparecer como "—".`}
        </p>
      )}

      <p className="text-xs text-muted-foreground">
        {visible.length} de {chat.length} modelos com ferramentas (o agente precisa delas para ver a agenda e marcar).
        “Por resposta” supõe ~{(TYPICAL_REPLY_TOKENS.input / 1000).toFixed(0)} mil tokens de entrada e{" "}
        {TYPICAL_REPLY_TOKENS.output} de saída — serve para comparar, não é o valor exato.
      </p>

      <div className="panel overflow-hidden">
        <div className="max-h-[36rem] overflow-auto">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="sticky top-0 bg-card">
              <tr className="border-b border-border text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Modelo</th>
                <th className="px-4 py-2.5 text-right font-medium">Entrada / 1M</th>
                <th className="px-4 py-2.5 text-right font-medium">Saída / 1M</th>
                <th className="px-4 py-2.5 text-right font-medium">Contexto</th>
                <th className="px-4 py-2.5 text-right font-medium">Por resposta</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((m) => {
                const isDefault = current.integrationId === integration.id && current.model === m.id;
                const reply = estimateReplyCostUsd(m);
                return (
                  <tr key={m.id} className={cn(isDefault && "bg-primary/5")}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-foreground">
                        {m.name}
                        {m.free && (
                          <span className="ml-2 rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700">
                            grátis
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-muted-foreground">{m.id}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                      {m.promptUsd != null ? formatUsd(perMillion(m.promptUsd)) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                      {m.completionUsd != null ? formatUsd(perMillion(m.completionUsd)) : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-muted-foreground">
                      {formatContext(m.contextLength)}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums">
                      {reply != null ? (
                        <>
                          <p className="text-foreground">{formatUsd(reply)}</p>
                          <p className="text-xs text-muted-foreground">{formatBrl(reply * usdBrl)}</p>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isDefault ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                          <Check className="size-3.5" /> Padrão
                        </span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => makeDefault(m.id)}
                          disabled={pendingModel !== null}
                        >
                          {pendingModel === m.id && <Loader2 className="size-3.5 animate-spin" />}
                          Usar como padrão
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
