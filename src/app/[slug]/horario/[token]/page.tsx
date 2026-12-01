import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { ArrowLeft } from "lucide-react";
import { getPublicStudioBySlug } from "@/lib/data/studios";
import { getPublicService } from "@/lib/data/services";
import { clientChangeBlockedBy, getBookingByManageToken } from "@/lib/data/bookings";
import { ManageBooking } from "@/components/public/manage-booking";
import { SystemLogo } from "@/components/system-logo";
import { brandForeground } from "@/lib/public-booking";

/**
 * O horário da cliente, pelo link que ela recebeu: ver, remarcar, cancelar.
 *
 * Mora sob `/[slug]` como `/meus-dados`: quem decide sobre o agendamento é o
 * estúdio, e o endereço mostra de quem é. O token na URL é a credencial (0029)
 * — por isso a página fica fora do índice de busca, e um token de OUTRO
 * estúdio dá 404 mesmo existindo.
 */

interface ManageBookingPageProps {
  params: Promise<{ slug: string; token: string }>;
}

export async function generateMetadata(props: ManageBookingPageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const studio = await getPublicStudioBySlug(slug);
  if (!studio) return {};
  return {
    title: `Seu horário — ${studio.name}`,
    robots: { index: false, follow: false },
  };
}

export default async function ManageBookingPage(props: ManageBookingPageProps) {
  const { slug, token } = await props.params;
  const [studio, booking] = await Promise.all([
    getPublicStudioBySlug(slug),
    getBookingByManageToken(token),
  ]);
  if (!studio || !booking || booking.studio_id !== studio.id) notFound();

  const service = await getPublicService(studio.id, booking.service_id);

  const brandStyle = {
    "--brand": studio.brand_color,
    "--brand-fg": brandForeground(studio.brand_color),
  } as CSSProperties;

  return (
    <div className="flex flex-1 flex-col bg-background" style={brandStyle}>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex w-full max-w-lg items-center justify-between gap-4 px-4 py-4">
          <span className="flex min-w-0 items-center gap-2.5">
            {studio.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- logo hospedado externamente pelo dono
              <img src={studio.logo_url} alt="" className="size-8 rounded-full object-cover" />
            ) : (
              <SystemLogo className="size-8" size={64} />
            )}
            <span className="truncate font-semibold tracking-tight">{studio.name}</span>
          </span>
          {!studio.deactivated_at && (
            <Link
              href={`/${slug}`}
              className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Agendar
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8">
        <ManageBooking
          token={token}
          studio={{ slug: studio.slug, name: studio.name, whatsapp: studio.whatsapp }}
          service={
            service
              ? { id: service.id, name: service.name, durationMin: service.duration_min }
              : null
          }
          booking={{
            status: booking.status,
            start: booking.start_at,
            end: booking.end_at,
            clientName: booking.client_name,
          }}
          blockedBy={clientChangeBlockedBy(booking)}
          canReschedule={!studio.deactivated_at && Boolean(service?.active)}
        />
      </main>
    </div>
  );
}
