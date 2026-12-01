import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * As abas do módulo IA do superadmin. As rotas antigas (/superadmin/agente e
 * /superadmin/integracoes) continuam onde estavam — links, revalidações e
 * favoritos seguem valendo — e só passam a aparecer como abas do mesmo módulo.
 */
const TABS = [
  { key: "geral", href: "/superadmin/ia", label: "Visão geral" },
  { key: "modelos", href: "/superadmin/ia/modelos", label: "Modelos" },
  { key: "saloes", href: "/superadmin/agente", label: "Salões" },
  { key: "chaves", href: "/superadmin/integracoes", label: "Chaves" },
] as const;

export type AiModuleTab = (typeof TABS)[number]["key"];

export function AiModuleTabs({ active }: { active: AiModuleTab }) {
  return (
    <nav aria-label="Módulo IA" className="flex gap-1 overflow-x-auto border-b border-border">
      {TABS.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={tab.key === active ? "page" : undefined}
          className={cn(
            "-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm transition-colors",
            tab.key === active
              ? "border-primary font-medium text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
