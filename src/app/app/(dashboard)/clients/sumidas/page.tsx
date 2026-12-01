import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getMyStudio } from "@/lib/data/studios";
import { listMyClientsWithStats } from "@/lib/data/clients";
import { getWhatsAppConnection } from "@/lib/data/whatsapp";
import { ComeBackDialog } from "@/components/app/come-back-dialog";
import { LAPSED_PERIODS, daysSince, isLapsed, parseLapsedDays } from "@/lib/client-stats";
import { formatDateLocal, formatPhoneDisplay, getStudioPublicUrl } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Clientes sumidas — Timely" };

interface LapsedPageProps {
  searchParams: Promise<{ dias?: string }>;
}

/** Primeiro nome, para a mensagem soar como a atendente escreveria. */
function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * Quem já veio e parou de vir — com o botão para chamar de volta.
 *
 * Para quem trabalha sozinha, a cliente que volta é o faturamento mais barato
 * que existe: ela já conhece o trabalho, só precisa de um empurrão. A lista
 * sai do histórico que o sistema já tem; a regra de quem entra está em
 * `isLapsed` (src/lib/client-stats.ts).
 */
export default async function LapsedClientsPage({ searchParams }: LapsedPageProps) {
  const studio = await getMyStudio();
  if (!studio) return null;

  const { dias } = await searchParams;
  const days = parseLapsedDays(dias);
  const now = new Date();

  const [clients, connection] = await Promise.all([
    listMyClientsWithStats(studio.id, now),
    getWhatsAppConnection(studio.id),
  ]);

  // Quem sumiu há MENOS tempo primeiro: é quem tem mais chance de voltar.
  const lapsed = clients
    .filter((client) => isLapsed(client, days, now))
    .sort((a, b) => b.lastVisitAt!.localeCompare(a.lastVisitAt!));

  const canSend = connection.status === "conectado";
  const bookingUrl = getStudioPublicUrl(studio.slug);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/app/clients"
        className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" /> Voltar para clientes
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-foreground">Clientes sumidas</h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            Já vieram, não voltam há mais de {days} dias e não têm nada marcado. Uma mensagem
            com o seu link costuma bastar.
          </p>
        </div>
        <nav
          aria-label="Sem vir há"
          className="flex items-center gap-1 rounded-lg border border-border p-0.5"
        >
          {LAPSED_PERIODS.map((option) => {
            const active = option === days;
            return (
              <Link
                key={option}
                href={`/app/clients/sumidas?dias=${option}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {option} dias
              </Link>
            );
          })}
        </nav>
      </header>

      {lapsed.length === 0 ? (
        <div className="panel flex flex-col items-center gap-1 border-dashed p-10 text-center">
          <p className="font-medium text-foreground">Ninguém sumido há mais de {days} dias</p>
          <p className="text-sm text-muted-foreground">
            Toda cliente que já veio voltou ou tem horário marcado. Experimente um prazo menor.
          </p>
        </div>
      ) : (
        <div className="panel overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left">
                  <th className="section-label px-4 py-2.5 text-muted-foreground">Cliente</th>
                  <th className="section-label px-4 py-2.5 text-muted-foreground">Última visita</th>
                  <th className="section-label px-4 py-2.5 text-right text-muted-foreground">
                    Veio
                  </th>
                  <th className="section-label px-4 py-2.5 text-right text-muted-foreground">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody>
                {lapsed.map((client) => {
                  const lastVisit = new Date(client.lastVisitAt!);
                  return (
                    <tr key={client.id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/app/clients/${client.id}`}
                          className="font-medium text-foreground underline-offset-4 hover:underline"
                        >
                          {client.name}
                        </Link>
                        <span className="block text-xs text-muted-foreground">
                          {formatPhoneDisplay(client.phone)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-foreground">{formatDateLocal(lastVisit)}</span>
                        <span className="block text-xs text-muted-foreground">
                          há {daysSince(client.lastVisitAt!, now)} dias
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {client.visitCount} {client.visitCount === 1 ? "vez" : "vezes"}
                        {client.noShowCount > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {client.noShowCount} {client.noShowCount === 1 ? "falta" : "faltas"}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end">
                          <ComeBackDialog
                            clientId={client.id}
                            clientName={client.name}
                            phone={client.phone}
                            canSend={canSend}
                            defaultMessage={`Oi, ${firstName(client.name)}! Tudo bem? Faz um tempinho que você não aparece aqui no ${studio.name} e lembrei de você. Quando quiser voltar, é só escolher o horário por aqui: ${bookingUrl}`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
