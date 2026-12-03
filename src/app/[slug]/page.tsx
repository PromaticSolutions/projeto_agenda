import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { getBookablePublicStudioBySlug } from "@/lib/data/studios";
import { listPublicServicePhotos, listPublicServices } from "@/lib/data/services";
import { nextSlotByService } from "@/lib/data/publicAvailability";
import { BookingFlow } from "@/components/public/booking-flow";
import { StudioHero } from "@/components/public/studio-hero";
import { GlassKnotGhost } from "@/components/auth/glass-knot";
import { SystemLogo } from "@/components/system-logo";
import { utcToLocalDate } from "@/lib/availability";
import { brandForeground } from "@/lib/public-booking";

interface StudioPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata(props: StudioPageProps): Promise<Metadata> {
  const { slug } = await props.params;
  const studio = await getBookablePublicStudioBySlug(slug);
  if (!studio) return {};
  return {
    title: `Agendar horário — ${studio.name}`,
    description: `Escolha o serviço, o dia e o horário e marque em ${studio.name} em menos de um minuto.`,
  };
}

/**
 * A página que o estúdio manda para as clientes marcarem horário.
 *
 * É a vitrine do estúdio, não do Timely: a cor e a capa são as do dono, e a
 * marca da plataforma fica só no rodapé. Visual sóbrio de propósito — fios
 * finos em vez de cartões flutuando, nada de selos e brilhos — porque quem
 * abre o link quer resolver uma coisa só: achar um horário e marcar.
 */
export default async function PublicStudioPage(props: StudioPageProps) {
  const { slug } = await props.params;
  const studio = await getBookablePublicStudioBySlug(slug);
  if (!studio) notFound();

  const services = await listPublicServices(studio.id);
  const [nextSlots, servicePhotos] = await Promise.all([
    nextSlotByService(studio.id, services, utcToLocalDate(new Date())),
    listPublicServicePhotos(studio.id),
  ]);

  const brandStyle = {
    "--brand": studio.brand_color,
    "--brand-fg": brandForeground(studio.brand_color),
  } as CSSProperties;

  return (
    <div className="relative flex flex-1 flex-col overflow-x-clip bg-background" style={brandStyle}>
      {/* O nó de vidro do Timely girando devagar na lateral, atrás de tudo —
          marca d'água viva, sem disputar com o conteúdo. Só em tela larga:
          no celular não há margem para ele e o WebGL pesaria na bateria. O
          componente já pausa fora da tela e respeita "reduzir movimento".
          `overflow-x-clip` (e não hidden) para o resumo continuar grudado ao
          rolar. */}
      <div aria-hidden className="pointer-events-none absolute top-80 right-[-16rem] z-0 hidden xl:block">
        <GlassKnotGhost className="size-[46rem] opacity-[0.14]" />
      </div>
      <div className="relative z-10">
      <StudioHero
        name={studio.name}
        logoUrl={studio.logo_url}
        bannerUrl={studio.banner_url}
        brandColor={studio.brand_color}
        whatsapp={studio.whatsapp}
        serviceCount={services.length}
      />
      </div>

      <main className="relative z-10 flex-1 pt-6 sm:pt-8" id="agendar">
        {services.length === 0 ? (
          <div className="mx-auto max-w-5xl px-4">
            <p className="panel panel-soft p-8 text-center text-muted-foreground">
              {studio.name} ainda não abriu horários para agendamento online. Fale pelo WhatsApp.
            </p>
          </div>
        ) : (
          <BookingFlow studio={studio} services={services} nextSlots={nextSlots} servicePhotos={servicePhotos} />
        )}
      </main>

      <footer className="relative z-10 mt-12 border-t border-border bg-card/60">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-4 py-6 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-2">
            <SystemLogo className="size-5" size={40} />
            Agendamento online por <span className="font-semibold text-foreground">Timely</span>
          </span>
          {/* O canal do art. 18 da LGPD precisa ser ALCANÇÁVEL, não só existir
              escrito na política. Aqui é o único lugar do produto por onde uma
              cliente do estúdio passa — ela não tem login nem painel. */}
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <Link href={`/${slug}/meus-dados`} className="underline underline-offset-4 hover:text-foreground">
              Meus dados
            </Link>
            <Link href="/politica-de-privacidade" className="underline underline-offset-4 hover:text-foreground">
              Privacidade
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
