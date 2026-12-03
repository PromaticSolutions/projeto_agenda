import type { CSSProperties } from "react";
import { BadgeCheck, CalendarCheck, MessageCircle, Wallet } from "lucide-react";
import { SystemLogo } from "@/components/system-logo";
import { brandForeground } from "@/lib/public-booking";
import { cn } from "@/lib/utils";

/**
 * O topo da página de agendamento — a primeira coisa que a cliente vê ao abrir
 * o link do salão.
 *
 * Um componente só para a página pública E para a prévia em Conta: a prévia
 * existe para a dona ver exatamente o que a cliente vai ver, e duas cópias do
 * mesmo desenho acabariam divergindo na primeira mudança.
 *
 * As cores vêm do salão (`brandColor`); o resto é o tema do Timely.
 */
export function StudioHero({
  name,
  logoUrl,
  bannerUrl,
  brandColor,
  whatsapp,
  serviceCount,
  preview = false,
}: {
  name: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  brandColor: string;
  whatsapp: string | null;
  serviceCount?: number;
  /** Versão reduzida e sem links, para a prévia dentro do painel. */
  preview?: boolean;
}) {
  const style = {
    "--brand": brandColor,
    "--brand-fg": brandForeground(brandColor),
  } as CSSProperties;

  const chips = [
    { icon: BadgeCheck, text: "Confirmação na hora" },
    { icon: Wallet, text: "Pagamento no salão" },
    ...(serviceCount ? [{ icon: CalendarCheck, text: `${serviceCount} ${serviceCount === 1 ? "serviço" : "serviços"}` }] : []),
  ];

  return (
    <header style={style} className={cn(preview && "pointer-events-none select-none")}>
      {/* Capa: o banner do salão ou, sem ele, um degradê na cor da marca com
          uma textura discreta de pontos — nunca uma faixa chapada. */}
      <div className={cn("relative overflow-hidden", preview ? "h-24" : "h-40 sm:h-56")}>
        {bannerUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- imagem do próprio salão, domínio imprevisível.
          <img src={bannerUrl} alt="" className="size-full object-cover" />
        ) : (
          <div
            aria-hidden
            className="size-full"
            style={{
              backgroundColor: "var(--brand)",
              backgroundImage:
                "radial-gradient(rgb(255 255 255 / 0.14) 1px, transparent 1px), linear-gradient(135deg, var(--brand), color-mix(in srgb, var(--brand) 55%, black))",
              backgroundSize: "18px 18px, 100% 100%",
            }}
          />
        )}
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/25 to-transparent" />
      </div>

      <div className={cn("mx-auto w-full max-w-5xl", preview ? "px-3" : "px-4")}>
        {/* Cartão flutuante sobre a capa: identidade do salão + o que a cliente
            precisa saber antes de começar. */}
        <div
          className={cn(
            "panel panel-soft relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
            preview ? "-mt-10 p-3" : "-mt-16 p-5 sm:p-6"
          )}
        >
          <div className="flex min-w-0 items-center gap-4">
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- idem.
              <img
                src={logoUrl}
                alt={name}
                className={cn(
                  "shrink-0 rounded-2xl object-cover shadow-[var(--shadow-panel)] ring-1 ring-border",
                  preview ? "size-12" : "size-16 sm:size-20"
                )}
              />
            ) : (
              <span
                className={cn(
                  "flex shrink-0 items-center justify-center rounded-2xl bg-white shadow-[var(--shadow-panel)] ring-1 ring-border",
                  preview ? "size-12" : "size-16 sm:size-20"
                )}
              >
                <SystemLogo className={preview ? "size-7" : "size-10 sm:size-12"} size={96} />
              </span>
            )}
            <div className="min-w-0">
              <h1
                className={cn(
                  "truncate font-bold tracking-[-0.02em] text-foreground",
                  preview ? "text-base" : "text-2xl sm:text-[2rem] sm:leading-tight"
                )}
              >
                {name || "Seu salão"}
              </h1>
              <ul className={cn("mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground", preview ? "text-[10px]" : "text-sm")}>
                {chips.map((chip) => (
                  <li key={chip.text} className="inline-flex items-center gap-1">
                    <chip.icon className={cn("shrink-0 text-[var(--brand)]", preview ? "size-3" : "size-4")} aria-hidden />
                    {chip.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {whatsapp && (
            <a
              href={preview ? undefined : `https://wa.me/${whatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              tabIndex={preview ? -1 : undefined}
              className={cn(
                "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-card font-medium text-foreground shadow-[0_1px_1px_rgb(74_44_60/0.04)] transition-colors hover:bg-muted",
                preview ? "h-7 px-2.5 text-[10px]" : "h-10 px-4 text-sm"
              )}
            >
              <MessageCircle className={cn("text-wa", preview ? "size-3" : "size-4")} aria-hidden />
              Falar no WhatsApp
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
