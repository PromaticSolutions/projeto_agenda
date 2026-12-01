import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getMyStudio } from "@/lib/data/studios";
import { getMyClient } from "@/lib/data/clients";
import { listBookingsForClient } from "@/lib/data/bookings";
import { listMyServices } from "@/lib/data/services";
import { ClientNotesForm } from "@/components/app/client-notes-form";
import { BOOKING_STATUS_DOT, BOOKING_STATUS_LABELS } from "@/lib/booking-status";
import { summarizeClientBookings, emptyClientStats } from "@/lib/client-stats";
import { formatDateLocal, formatPhoneDisplay, formatTimeLocal } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ClientDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function ClientDetailPage({ params }: ClientDetailPageProps) {
  const { id } = await params;
  const studio = await getMyStudio();
  if (!studio) return null;

  const client = await getMyClient(studio.id, id);
  if (!client) notFound();

  const [bookings, services] = await Promise.all([
    listBookingsForClient(studio.id, client.id),
    listMyServices(studio.id),
  ]);
  const serviceById = new Map(services.map((s) => [s.id, s]));
  const stats = summarizeClientBookings(bookings, new Date()).get(client.id) ?? emptyClientStats();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <Link href="/app/clients" className="flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Voltar para clientes
      </Link>

      <header className="space-y-1 border-b border-border pb-5">
        <h1 className="text-xl font-semibold text-foreground">{client.name}</h1>
        <p className="text-sm text-muted-foreground">{formatPhoneDisplay(client.phone)}</p>
        {(stats.visitCount > 0 || stats.noShowCount > 0) && (
          <p className="text-sm text-muted-foreground">
            Veio {stats.visitCount} {stats.visitCount === 1 ? "vez" : "vezes"}
            {stats.noShowCount > 0 && (
              <span className="font-medium text-amber-700 dark:text-amber-400">
                {" "}
                · faltou {stats.noShowCount} {stats.noShowCount === 1 ? "vez" : "vezes"}
              </span>
            )}
          </p>
        )}
      </header>

      <section className="panel p-4">
        <p className="section-label mb-3 text-muted-foreground">Notas</p>
        <ClientNotesForm clientId={client.id} notes={client.notes} />
      </section>

      <section className="panel p-4">
        <p className="section-label mb-3 text-muted-foreground">
          Histórico de agendamentos ({bookings.length})
        </p>
        {bookings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum agendamento registrado ainda.</p>
        ) : (
          <div className="flex flex-col divide-y divide-border/70">
            {bookings.map((booking) => {
              const service = serviceById.get(booking.service_id);
              const start = new Date(booking.start_at);
              return (
                <div key={booking.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium text-plum-900 dark:text-foreground">{service?.name ?? "Serviço removido"}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatDateLocal(start)} · {formatTimeLocal(start)}
                      {booking.client_action &&
                        ` · ${booking.client_action === "cancelou" ? "cancelado" : "remarcado"} pela cliente`}
                    </p>
                  </div>
                  <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <span className={cn("size-2 rounded-full", BOOKING_STATUS_DOT[booking.status])} />
                    {BOOKING_STATUS_LABELS[booking.status]}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
