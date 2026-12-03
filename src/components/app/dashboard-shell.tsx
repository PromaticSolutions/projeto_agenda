"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BellRing,
  Bot,
  Megaphone,
  CalendarDays,
  CalendarRange,
  CircleUserRound,
  Clock,
  LifeBuoy,
  CreditCard,
  MessageCircle,
  MessagesSquare,
  Scissors,
  ShieldCheck,
  Settings,
  Users,
} from "lucide-react";
import { SystemLogo } from "@/components/system-logo";
import { cn } from "@/lib/utils";
import { SignOutButton } from "@/components/app/sign-out-button";
import { CopyLinkButton } from "@/components/app/copy-link-button";
import { CommandPalette } from "@/components/app/command-palette";
import { ThemeToggle } from "@/components/app/theme-toggle";
import type { Studio } from "@/lib/types";

export interface BillingBanner {
  tone: "info" | "warning";
  text: string;
}

/**
 * Navegação agrupada por finalidade. Uma lista corrida de oito itens não
 * comunica que "Lembretes" e "WhatsApp" são o mesmo assunto, nem que
 * "Configurações" não faz parte da operação do dia.
 */
const NAV_GROUPS = [
  {
    label: "Operação",
    items: [
      { href: "/app", label: "Painel do dia", icon: CalendarDays },
      { href: "/app/bookings", label: "Agendamentos", icon: CalendarRange },
      { href: "/app/clients", label: "Clientes", icon: Users },
      { href: "/app/conversations", label: "Conversas", icon: MessagesSquare },
      { href: "/app/services", label: "Serviços", icon: Scissors },
      { href: "/app/hours", label: "Horários", icon: Clock },
    ],
  },
  {
    label: "Automação",
    items: [
      { href: "/app/reminders", label: "Lembretes", icon: BellRing },
      { href: "/app/ia", label: "Configuração IA", icon: Bot },
      { href: "/app/campanhas", label: "Campanhas", icon: Megaphone },
      { href: "/app/whatsapp", label: "WhatsApp", icon: MessageCircle },
    ],
  },
  {
    label: "Sistema",
    items: [
      { href: "/app/privacidade", label: "Privacidade", icon: ShieldCheck },
      { href: "/app/account", label: "Conta", icon: CircleUserRound },
      { href: "/app/assinatura", label: "Assinatura", icon: CreditCard },
      { href: "/app/settings", label: "Configurações", icon: Settings },
      { href: "/app/suporte", label: "Suporte", icon: LifeBuoy },
    ],
  },
] as const;

/** "Bella Studio" → "BS". Para o círculo do salão no pé do menu. */
function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "")).toUpperCase();
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/app" && pathname.startsWith(`${href}/`));
}

export function DashboardShell({
  studio,
  publicUrl,
  billingBanner = null,
  children,
}: {
  studio: Studio;
  publicUrl: string;
  billingBanner?: BillingBanner | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen w-full flex-col bg-background md:flex-row">
      {/* Menu lateral escuro, no plum da marca (tokens --sidebar*). Fica
          fixo enquanto a página rola: com a lista de telas sempre à vista, o
          painel se navega como um app, não como um site. */}
      <aside className="flex shrink-0 flex-col gap-5 bg-sidebar px-3 py-4 text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-64 md:overflow-y-auto md:px-3 md:py-5">
        <div className="flex items-center gap-2.5 px-2">
          {/* Marca do produto, igual para todo estúdio. A identidade de cada
              salão continua onde ela importa: na página pública. */}
          <SystemLogo className="size-9" size={80} />
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold text-white">Timely</p>
            <p className="truncate text-xs text-sidebar-foreground">Painel do salão</p>
          </div>
        </div>

        <nav className="flex flex-row gap-1 overflow-x-auto md:flex-col md:gap-4 md:overflow-visible">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-row gap-1 md:flex-col md:gap-0.5">
              {/* Rótulo do grupo só no layout vertical: na barra horizontal do
                  celular ele viraria ruído entre os ícones. */}
              <p className="hidden px-3 pb-1.5 text-xs font-medium text-white/45 md:block">{group.label}</p>

              {group.items.map((item) => {
                const active = isActive(pathname, item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/40",
                      active
                        ? "bg-sidebar-accent font-semibold text-white"
                        : "text-sidebar-foreground hover:bg-white/5 hover:text-white"
                    )}
                  >
                    {/* Barra de destaque do item atual, no magenta da marca. */}
                    {active && (
                      <span
                        aria-hidden
                        className="absolute top-1.5 bottom-1.5 left-0 w-[3px] rounded-full bg-sidebar-primary"
                      />
                    )}
                    <Icon className={cn("size-4 shrink-0", active ? "text-white" : "text-white/60")} />
                    {item.label}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="mt-auto hidden flex-col gap-3 md:flex">
          {/* Uma linha só: o endereço e o botão de copiar lado a lado, para o
              rodapé do menu caber inteiro mesmo em tela de notebook. */}
          <div className="flex items-center gap-2 rounded-xl bg-white/5 py-2 pr-2 pl-3">
            <div className="min-w-0 flex-1">
              <p className="text-[0.6875rem] font-medium text-white/50">Seu link de agendamento</p>
              <p className="truncate text-xs text-white/85" title={publicUrl}>
                {publicUrl.replace(/^https?:\/\//, "")}
              </p>
            </div>
            <CopyLinkButton
              url={publicUrl}
              compact
              className="border-white/15 bg-white/10 text-white shadow-none hover:bg-white/15 hover:text-white"
            />
          </div>

          <div className="flex items-center gap-2.5 border-t border-sidebar-border px-1 pt-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-white">
              {initials(studio.name)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{studio.name}</p>
              <p className="truncate text-xs text-white/50">/{studio.slug}</p>
            </div>
            <SignOutButton className="h-8 border border-white/15 bg-white/5 px-2.5 text-white/85 hover:bg-white/10 hover:text-white" />
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 md:px-8">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <CommandPalette />
          </div>
          <div className="flex items-center gap-1">
            <div className="md:hidden">
              <CopyLinkButton url={publicUrl} />
            </div>
            <ThemeToggle />
            <SignOutButton className="md:hidden" />
          </div>
        </header>

        {/* Faixa fina, não modal: o dono precisa saber do prazo sem ser
            interrompido no meio do atendimento. Some na própria tela de
            assinatura, onde a mesma informação já é o conteúdo principal. */}
        {billingBanner && !isActive(pathname, "/app/assinatura") && (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-4 py-2 text-sm md:px-8",
              billingBanner.tone === "warning"
                ? "border-amber-500/30 bg-amber-500/10 text-foreground"
                : "border-border bg-muted/40 text-muted-foreground"
            )}
          >
            <span>{billingBanner.text}</span>
            <Link href="/app/assinatura" className="font-medium text-foreground underline-offset-4 hover:underline">
              Ver assinatura
            </Link>
          </div>
        )}

        <main className="flex-1 px-4 py-6 md:px-10 md:py-9">{children}</main>
      </div>
    </div>
  );
}
