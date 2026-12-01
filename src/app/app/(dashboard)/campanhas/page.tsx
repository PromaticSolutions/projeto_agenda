import Link from "next/link";
import { AlertCircle, ArrowRight, Clock, Megaphone, PenSquare, Send, Sparkles, UserRoundSearch } from "lucide-react";
import { getMyStudio } from "@/lib/data/studios";
import { listMyClientsWithStats } from "@/lib/data/clients";
import { getWhatsAppConnection } from "@/lib/data/whatsapp";
import { isCampaignSchemaReady, listCampaignsWithProgress } from "@/lib/data/campaigns";
import { CAMPAIGN_IDEAS } from "@/lib/campaigns";
import { LAPSED_PERIODS, daysSince, isLapsed, parseLapsedDays } from "@/lib/client-stats";
import { formatDateLocal, formatPhoneDisplay, getStudioPublicUrl } from "@/lib/format";
import { CampaignComposer } from "@/components/app/campaign-composer";
import { CampaignSentList } from "@/components/app/campaign-sent-list";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata = { title: "Campanhas — Timely" };

type Tab = "criar" | "chamar" | "enviadas";

interface PageProps {
  searchParams: Promise<{ aba?: string; ideia?: string; dias?: string }>;
}

const TABS: { key: Tab; label: string; icon: typeof PenSquare }[] = [
  { key: "criar", label: "Criar campanha", icon: PenSquare },
  { key: "chamar", label: "Chamar clientes", icon: UserRoundSearch },
  { key: "enviadas", label: "Enviadas", icon: Send },
];

function todayLabel(): string {
  return new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "short", timeZone: "America/Sao_Paulo" });
}

/**
 * Campanhas de WhatsApp do salão: avisos e convites para voltar, enviados aos
 * poucos pela fila (ver src/lib/campaigns.ts para o ritmo que protege o
 * número). As três abas vivem na URL (`?aba=`), então "usar esta ideia" é só
 * um link que já abre o compositor preenchido.
 */
export default async function CampaignsPage({ searchParams }: PageProps) {
  const studio = await getMyStudio();
  if (!studio) return null;

  const params = await searchParams;
  const tab: Tab = params.aba === "chamar" || params.aba === "enviadas" ? params.aba : "criar";
  const days = params.dias ? parseLapsedDays(params.dias) : null;
  const idea = CAMPAIGN_IDEAS.find((i) => i.id === params.ideia) ?? null;
  const now = new Date();

  const [ready, clients, connection] = await Promise.all([
    isCampaignSchemaReady(),
    listMyClientsWithStats(studio.id, now),
    getWhatsAppConnection(studio.id),
  ]);
  const campaigns = ready && tab === "enviadas" ? await listCampaignsWithProgress(studio.id) : [];
  const connected = connection.status === "conectado";
  const bookingUrl = getStudioPublicUrl(studio.slug);

  const lapsedDays = days ?? parseLapsedDays(undefined);
  const lapsed = clients
    .filter((c) => isLapsed(c, lapsedDays, now))
    .sort((a, b) => b.lastVisitAt!.localeCompare(a.lastVisitAt!));

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-foreground">
            <Megaphone className="size-5 text-primary" aria-hidden /> Campanhas
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Avisos e convites para as suas clientes, pelo WhatsApp do salão — enviados aos poucos para
            proteger o seu número.
          </p>
        </div>
        <nav
          aria-label="Campanhas"
          className="panel panel-soft flex gap-1 overflow-x-auto rounded-2xl p-1"
        >
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`/app/campanhas?aba=${t.key}`}
              aria-current={tab === t.key ? "page" : undefined}
              className={cn(
                "flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-sm transition-all",
                tab === t.key
                  ? "bg-primary font-medium text-primary-foreground shadow-[var(--shadow-panel)]"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <t.icon className="size-4" />
              {t.label}
            </Link>
          ))}
        </nav>
      </header>

      {!ready && (
        <div className="panel flex items-start gap-3 border-amber-500/30 bg-amber-500/5 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
          <p className="text-muted-foreground">
            Campanhas ainda não estão disponíveis: falta rodar a migração 0031 no banco.
          </p>
        </div>
      )}

      {ready && !connected && tab !== "enviadas" && (
        <div className="panel panel-soft flex flex-wrap items-center justify-between gap-3 border-amber-500/30 bg-amber-500/5 p-4">
          <p className="flex items-start gap-3 text-sm text-muted-foreground">
            <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600" />
            As campanhas saem pelo WhatsApp do salão, que não está conectado.
          </p>
          <Button variant="outline" size="sm" render={<Link href="/app/whatsapp" />}>
            Conectar WhatsApp
          </Button>
        </div>
      )}

      {ready && tab === "criar" && (
        <CampaignComposer
          // Ideia ou filtro novos trocam o estado inicial do compositor.
          key={`${idea?.id ?? ""}-${days ?? ""}`}
          clients={clients.map((c) => ({
            id: c.id,
            name: c.name,
            phone: c.phone,
            daysAway: c.lastVisitAt ? daysSince(c.lastVisitAt, now) : null,
          }))}
          studioName={studio.name}
          bookingUrl={bookingUrl}
          connected={connected}
          initial={{
            name: idea ? `${idea.title} · ${todayLabel()}` : "",
            message: idea?.message ?? "",
            audience: days ? "sumidas" : idea?.audience === "todas" ? "todas" : "selecionadas",
            audienceDays: days,
            selectedIds: days ? lapsed.map((c) => c.id) : [],
          }}
        />
      )}

      {ready && tab === "chamar" && (
        <div className="flex flex-col gap-6">
          <section className="panel panel-soft flex flex-col gap-4 p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-medium text-foreground">
                  <Clock className="size-4 text-primary" /> Último atendimento há mais de…
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Quem já veio, não volta há esse tempo e não tem nada marcado.
                </p>
              </div>
              <div className="flex gap-1 rounded-xl border border-border p-1">
                {LAPSED_PERIODS.map((option) => (
                  <Link
                    key={option}
                    href={`/app/campanhas?aba=chamar&dias=${option}`}
                    aria-current={option === lapsedDays ? "page" : undefined}
                    className={cn(
                      "rounded-lg px-3 py-1 text-sm transition-colors",
                      option === lapsedDays
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {option} dias
                  </Link>
                ))}
              </div>
            </div>

            {lapsed.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Ninguém sumido há mais de {lapsedDays} dias. Experimente um prazo menor.
              </p>
            ) : (
              <>
                <ul className="max-h-80 divide-y divide-border overflow-y-auto overscroll-contain rounded-xl border border-border">
                  {lapsed.map((c) => (
                    <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-foreground">{c.name}</span>
                        <span className="block text-xs text-muted-foreground">{formatPhoneDisplay(c.phone)}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted-foreground">
                        última visita {formatDateLocal(new Date(c.lastVisitAt!))}
                        <span className="block">há {daysSince(c.lastVisitAt!, now)} dias</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-muted-foreground">
                    <span className="font-semibold tabular-nums text-foreground">{lapsed.length}</span>{" "}
                    {lapsed.length === 1 ? "cliente sumida" : "clientes sumidas"}
                  </p>
                  <Button render={<Link href={`/app/campanhas?aba=criar&ideia=saudade&dias=${lapsedDays}`} />}>
                    Criar campanha para elas <ArrowRight className="size-4" />
                  </Button>
                </div>
              </>
            )}
          </section>

          <section className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Sparkles className="size-4 text-primary" /> Ideias de campanha
            </h2>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {CAMPAIGN_IDEAS.map((i) => (
                <Link
                  key={i.id}
                  href={
                    i.audience === "sumidas"
                      ? `/app/campanhas?aba=criar&ideia=${i.id}&dias=${lapsedDays}`
                      : `/app/campanhas?aba=criar&ideia=${i.id}`
                  }
                  className="panel panel-soft card-lift group flex flex-col gap-3 p-5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">{i.title}</p>
                      <p className="text-xs text-muted-foreground">{i.description}</p>
                    </div>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                      {i.audience === "sumidas" ? `sumidas · ${lapsedDays} dias` : "todas"}
                    </span>
                  </div>
                  <p className="line-clamp-4 rounded-xl bg-[#d9fdd3] px-3 py-2 text-[13px] leading-snug text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef]">
                    {i.message.replace(/\{nome\}/g, "Ana").replace(/\{salao\}/g, studio.name).replace(/\{link\}/g, "link")}
                  </p>
                  <span className="mt-auto flex items-center gap-1 text-sm font-medium text-primary">
                    Usar esta ideia <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}

      {ready && tab === "enviadas" && (
        <CampaignSentList
          campaigns={campaigns.map((p) => ({
            id: p.campaign.id,
            name: p.campaign.name,
            message: p.campaign.message,
            hasImage: Boolean(p.campaign.image_url),
            createdAt: p.campaign.created_at,
            recipients: p.campaign.recipients,
            queued: p.queued,
            sent: p.sent,
            failed: p.failed,
            canceled: p.canceled,
            returned: p.returned,
            finishAt: p.finishAt,
            status: p.status,
          }))}
        />
      )}
    </div>
  );
}
