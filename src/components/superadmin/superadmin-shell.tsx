"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bot,
  Building2,
  LayoutDashboard,
  LifeBuoy,
  MessageCircle,
  Receipt,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { SystemLogo } from "@/components/system-logo";
import { SignOutButton } from "@/components/app/sign-out-button";
import { ThemeToggle } from "@/components/app/theme-toggle";
import { cn } from "@/lib/utils";

/**
 * Casca do painel da plataforma.
 *
 * Passou de header único para navegação lateral porque o superadmin deixou de
 * ser uma tela: são três assuntos diferentes — o resumo da plataforma, a ficha
 * de cada cliente e o dinheiro. Empilhar os três numa página só obrigaria a
 * rolar para trocar de pergunta.
 *
 * A estrutura repete a do painel do estúdio (`DashboardShell`) de propósito:
 * quem administra a plataforma também usa o /app, e duas gramáticas de
 * navegação no mesmo produto custam mais do que a economia de um componente
 * compartilhado. O que muda é a faixa de identificação — este painel vê dado
 * de TODOS os estúdios, e isso tem que estar visível na tela.
 */
const NAV_ITEMS = [
  { href: "/superadmin", label: "Visão geral", icon: LayoutDashboard },
  { href: "/superadmin/studios", label: "Clientes", icon: Building2 },
  { href: "/superadmin/billing", label: "Faturamento", icon: Receipt },
  { href: "/superadmin/leads", label: "Leads", icon: UserPlus },
  { href: "/superadmin/chamados", label: "Chamados", icon: LifeBuoy },
  { href: "/superadmin/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/superadmin/ia", label: "IA", icon: Bot },
] as const;

/** As rotas antigas de agente e chaves viraram abas do módulo IA. */
const AI_MODULE_PATHS = ["/superadmin/ia", "/superadmin/agente", "/superadmin/integracoes"];

function isActive(pathname: string, href: string): boolean {
  if (href === "/superadmin/ia") {
    return AI_MODULE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  }
  return pathname === href || (href !== "/superadmin" && pathname.startsWith(`${href}/`));
}

export function SuperAdminShell({
  adminEmail,
  children,
}: {
  adminEmail: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen w-full flex-col bg-background md:flex-row">
      <aside className="flex shrink-0 flex-col gap-5 bg-sidebar px-3 py-4 text-sidebar-foreground md:sticky md:top-0 md:h-screen md:w-60 md:gap-6 md:overflow-y-auto md:py-5">
        <div className="flex items-center gap-2.5 px-2">
          <SystemLogo className="size-9" size={80} />
          <div className="min-w-0">
            <p className="truncate text-[0.9375rem] font-semibold text-white">Timely Admin</p>
            <p className="truncate text-xs text-sidebar-foreground">Painel da plataforma</p>
          </div>
        </div>

        <nav className="flex flex-row gap-1 overflow-x-auto md:flex-col md:gap-0.5 md:overflow-visible">
          {NAV_ITEMS.map((item) => {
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
                    ? "bg-sidebar-accent font-semibold text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-sidebar-primary"
                    : "text-sidebar-foreground hover:bg-white/5 hover:text-white"
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-white" : "text-white/60")} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Lembrete permanente de escopo: quem está aqui lê dado de cliente. */}
        <div className="mt-auto hidden flex-col gap-1.5 rounded-xl bg-white/5 p-3 md:flex">
          <p className="flex items-center gap-1.5 text-xs font-medium text-white">
            <ShieldCheck className="size-3.5 text-white/70" />
            Acesso de plataforma
          </p>
          <p className="text-xs leading-snug text-white/55">
            Estes números atravessam todos os estúdios. Trate como dado de cliente.
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-2.5 md:px-8">
          <p className="truncate text-sm text-muted-foreground">
            {adminEmail ?? "Administrador da plataforma"}
          </p>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <SignOutButton />
          </div>
        </header>

        <main className="flex-1 px-4 py-6 md:px-10 md:py-9">{children}</main>
      </div>
    </div>
  );
}
